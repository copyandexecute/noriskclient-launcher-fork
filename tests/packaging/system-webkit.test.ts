import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const installer = resolve("packaging/appimage/install-system-webkit.sh");
const linuxOnly = { skip: process.platform !== "linux" };

const GENERATED_APPRUN = `#! /usr/bin/env bash
set -e
this_dir="$(readlink -f "$(dirname "$0")")"

source "$this_dir"/apprun-hooks/"linuxdeploy-plugin-gstreamer.sh"
source "$this_dir"/apprun-hooks/"linuxdeploy-plugin-gtk.sh"

exec "$this_dir"/AppRun.wrapped "$@"
`;

function script(path: string, body: string) {
  writeFileSync(path, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(path, 0o755);
}

function fakeAppImage(t: { after: (fn: () => void) => void }) {
  const root = mkdtempSync(join(tmpdir(), "nrc-appimage-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const appdir = join(root, "app");
  const system = join(root, "lib");
  const tools = join(root, "bin");
  for (const dir of [join(appdir, "apprun-hooks"), join(appdir, "usr/bin"), system, tools]) {
    mkdirSync(dir, { recursive: true });
  }
  const report = 'echo "libs=$LD_LIBRARY_PATH gst=$GST_HOOK gtk=$GTK_HOOK args=$*${GST_PLUGIN_PATH_1_0:+ plugins=$GST_PLUGIN_PATH_1_0}${XDG_DATA_DIRS:+ data=$XDG_DATA_DIRS}"';
  writeFileSync(join(appdir, "AppRun"), GENERATED_APPRUN);
  chmodSync(join(appdir, "AppRun"), 0o755);
  writeFileSync(join(appdir, "apprun-hooks/linuxdeploy-plugin-gstreamer.sh"), "export GST_HOOK=1\n");
  writeFileSync(join(appdir, "apprun-hooks/linuxdeploy-plugin-gtk.sh"), "export GTK_HOOK=1\n");
  script(join(appdir, "AppRun.wrapped"), `echo -n "bundled "; ${report}`);
  script(join(appdir, "usr/bin/noriskclient-launcher-v3"), `echo -n "system "; ${report}`);
  const installed = spawnSync("bash", [installer, appdir], { encoding: "utf8" });
  assert.equal(installed.status, 0, installed.stderr);

  const library = join(system, "libwebkit2gtk-4.1.so.0");
  const systemHas = (line = `libwebkit2gtk-4.1.so.0 (libc6,x86-64) => ${library}`) => {
    writeFileSync(library, "");
    script(join(tools, "ldconfig"), `printf '%s\\n' '1 libs found' '\t${line}'`);
  };
  script(join(tools, "ldconfig"), "exit 127");

  const plugins = join(system, "gstreamer-1.0");
  mkdirSync(plugins);
  for (const name of ["app", "playback", "autodetect", "isomp4"]) {
    writeFileSync(join(plugins, `libgst${name}.so`), "");
  }

  const start = (env: Record<string, string> = {}) => {
    const run = spawnSync(join(appdir, "AppRun"), ["norisk://a b"], {
      encoding: "utf8",
      env: { PATH: `${tools}:${process.env.PATH}`, ...env },
    });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout.trim();
  };
  return { appdir, system, plugins, library, systemHas, start };
}

const BUNDLED = "bundled libs= gst=1 gtk=1 args=norisk://a b";

test("without a system WebKit every hook of the AppImage still runs", linuxOnly, (t) => {
  assert.equal(fakeAppImage(t).start(), BUNDLED);
});

test("a system WebKit is put first and the hooks for the bundled one stay out", linuxOnly, (t) => {
  const app = fakeAppImage(t);
  app.systemHas();
  assert.equal(app.start({ LD_LIBRARY_PATH: "/own" }), `system libs=${app.system}:/own gst= gtk= args=norisk://a b`);
});

test("NORISK_BUNDLED_WEBKIT keeps the bundled one", linuxOnly, (t) => {
  const app = fakeAppImage(t);
  app.systemHas();
  assert.equal(app.start({ NORISK_BUNDLED_WEBKIT: "1" }), BUNDLED);
});

test("a 32-bit or optimized-only WebKit is not used", linuxOnly, (t) => {
  const app = fakeAppImage(t);
  app.systemHas(`libwebkit2gtk-4.1.so.0 (libc6) => ${app.library}`);
  assert.equal(app.start(), BUNDLED);
  app.systemHas(`libwebkit2gtk-4.1.so.0 (libc6,x86-64, hwcap: "x86-64-v3") => ${app.library}`);
  assert.equal(app.start(), BUNDLED);
});

test("a system without the GStreamer plugins WebKit needs keeps the bundled one", linuxOnly, (t) => {
  const app = fakeAppImage(t);
  app.systemHas();
  rmSync(join(app.plugins, "libgstautodetect.so"));
  assert.equal(app.start(), BUNDLED);
});

test("a system WebKit the launcher cannot load falls back to the bundled one", linuxOnly, (t) => {
  const app = fakeAppImage(t);
  app.systemHas();
  writeFileSync(join(app.system, "libc.so.6"), "damaged");
  assert.equal(app.start(), BUNDLED);
});

test("a restart from inside the launcher does not add the system libraries twice", linuxOnly, (t) => {
  const app = fakeAppImage(t);
  app.systemHas();
  const inherited = { LD_LIBRARY_PATH: `${app.system}:/own`, NORISK_SYSTEM_LIBRARIES: app.system };
  assert.equal(app.start(inherited), `system libs=${app.system}:/own gst= gtk= args=norisk://a b`);
});

test("a restart after an update forgets the paths of the AppImage that is gone", linuxOnly, (t) => {
  const app = fakeAppImage(t);
  app.systemHas();
  const inherited = {
    LD_LIBRARY_PATH: "/tmp/.mount_oldAbc/usr/lib/:/tmp/.mount_oldAbc/usr/lib64/:/own",
    GST_PLUGIN_PATH_1_0: "/tmp/.mount_oldAbc/usr/lib/gstreamer-1.0",
    XDG_DATA_DIRS: "/tmp/.mount_oldAbc/usr/share:/usr/share",
  };
  assert.equal(app.start(inherited), `system libs=${app.system}:/own gst= gtk= args=norisk://a b data=/usr/share`);
});

test("a restart that switches to the bundled WebKit drops the system libraries", linuxOnly, (t) => {
  const app = fakeAppImage(t);
  const inherited = { LD_LIBRARY_PATH: app.system, NORISK_SYSTEM_LIBRARIES: app.system };
  assert.equal(app.start(inherited), BUNDLED);
});
