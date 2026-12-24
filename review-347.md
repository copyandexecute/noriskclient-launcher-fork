Thank you for this PR, @JOOHHN69! Using the system's WebKitGTK when there is one is the right idea, and the tooltip work fixes a real placement bug on top of being cheaper.

**Verdict: please change first, then merge.** The approach stays. The new `AppRun` drops one of the generated hooks, and that crashes the web view as soon as a clip plays. One unit test also stops CI before any build starts.

All fixes are ready as small commits on [`cloud/review-347`](https://github.com/copyandexecute/noriskclient-launcher-fork/commits/cloud/review-347) (your commits, `dev/0.6.33` merged in, then one commit per finding). Feel free to take them as they are.

## Must fix

**1. The new AppRun loses the GStreamer hook** – `packaging/appimage/AppRun:34`
- **What happens:** linuxdeploy's own `AppRun` runs a GStreamer hook and a GTK hook. The replacement only runs the GTK one, so WebKitGTK cannot load its media plugins and the web process dies at the first clip or sound. This hits the bundled path, including `NORISK_BUNDLED_WEBKIT=1`.
- **How to see it:** on a system without WebKitGTK 4.1, set a video as launcher background. The window goes empty and stays empty on every later start (pictures below).
- **Suggestion:** keep the generated `AppRun` and add the WebKitGTK check as one more hook, so no other hook can get lost.
- **Fix:** [52e0c083](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/52e0c08327b16cfb9c5192821a5d130269ef69b6)

**2. The inline test fails CI** – `src-tauri/src/lib.rs:256`
- **What happens:** `src-tauri/tests/no_inline_tests.rs` refuses `#[test]` inside `src/`. The `test` job fails, and the builds wait for it.
- **How to see it:** `cargo test --test no_inline_tests` fails on this branch and passes on `dev/0.6.33`.
- **Suggestion:** move the test to `src-tauri/tests/utils/webkit_gpu_linux.rs` and the check to `utils/webkit_gpu_linux.rs`, next to the other NVIDIA rules.
- **Fix:** [c43965ef](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/c43965efe5d9ed4ebbbf974433b9c662fab9f240)

**3. No way back when the system's WebKitGTK is not usable** – `packaging/appimage/AppRun:18-30`
- **What happens:** finding the library is enough to choose it.
  - Without the GStreamer "good" plugins (optional on Arch), the web process crashes at the first clip. The bundled version played it.
  - A damaged or missing dependency ends the launcher without a window (exit 127).
  - With `set -e`, a broken `awk` also stops the start (exit 126).
- **How to see it:** Arch with `webkit2gtk-4.1` but without `gst-plugins-good`, or replace `libhyphen.so.0` with an empty file.
- **Suggestion:** check the plugins and do a dry load first (about 25–55 ms), otherwise use the bundled version and say why on stderr. A crash later at runtime still needs `NORISK_BUNDLED_WEBKIT=1`, so the changelog now names it.
- **Fix:** [f6275bc2](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/f6275bc2cfccfd3d8d481f0b7613948dde5ad85f), changelog in [f3ce67fd](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/f3ce67fdd6e0b58dc50d530f570abd163a59c519)

**4. Crash after the built-in update** – `src-tauri/src/utils/updater_utils.rs:477` together with the new `AppRun`
- **What happens:** the updater restarts with the old environment. Its GStreamer paths point into the old AppImage, which is no longer mounted, so the system's WebKitGTK finds no plugins. A normal start afterwards is fine.
- **How to see it:** start the AppImage on Ubuntu 24.04 or 26.04 with the environment of an older, already closed one and play a clip.
- **Suggestion:** drop paths of an old AppImage before choosing the library.
- **Fix:** [60ed1a42](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/60ed1a422cf3cfee80592ae3e1869444ec8ef253)

## Smaller

**5. The library path reaches the game** – `packaging/appimage/AppRun:27`
- **What happens:** the game inherits `LD_LIBRARY_PATH` with the system directory in front, so it wins over a path the player set, for example for a custom Mesa.
- **How to see it:** start with your own `LD_LIBRARY_PATH` and compare it in `/proc/<pid>/environ` of a started program.
- **Suggestion:** remove the added part again in `utils/appimage_env.rs`.
- **Fix:** [d102d215](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/d102d21599566bc4c38fd0cd48baa97f2f2af933)

**6. New comments** – `src/components/ui/Tooltip.tsx:120` and `:151`. New code here goes without comments. Removed in [f3ce67fd](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/f3ce67fdd6e0b58dc50d530f570abd163a59c519).

## Worth knowing (not changed)

- **Ubuntu may not get faster.** The system WebKitGTK of Ubuntu 22.04, 24.04 and 26.04 contains the same Debian/Ubuntu switch (`WEBKIT_FORCE_DMABUF_RENDERER`) as the bundled one; Arch's 2.54.5 does not. NVIDIA users on Ubuntu-based systems may see no gain. This is a conclusion from the library, not a measurement.
- **H.264 without `gst-libav`.** On the system path those clips do not play (no crash), while the bundled version plays them. Requiring the package would send many players back to the slow path, so this is a maintainer decision.
- **Versions are not compared.** An older system WebKitGTK also wins over the bundled one.

## Please keep

- System first, bundled as the way back, and the `NORISK_BUNDLED_WEBKIT` switch.
- The NVIDIA switch only with a loaded driver, and never over the user's own value.
- The tooltip: measured once, moved once per frame. It now stays inside the window on first show.
- The welcome animation follows the setting and stops when the processor paints.
- The AppImage is still signed after the last change to it.

## Pictures

Tooltips at the window edges, left `dev/0.6.33`, right this PR:

![Tooltips before and after](https://github.com/copyandexecute/noriskclient-launcher-fork/blob/e367af4e857027efdcdf32852818cb9af4960ccc/03-tooltip-before-after.gif?raw=true)

Video background, same data. First this PR, then with the fix:

![This PR](https://github.com/copyandexecute/noriskclient-launcher-fork/blob/e367af4e857027efdcdf32852818cb9af4960ccc/04-video-background-pr.png?raw=true)
![With the fix](https://github.com/copyandexecute/noriskclient-launcher-fork/blob/e367af4e857027efdcdf32852818cb9af4960ccc/05-video-background-fixed.png?raw=true)

Arch with the system's WebKitGTK 2.54.5, then with the bundled 2.50.4. They look the same:

![System WebKitGTK](https://github.com/copyandexecute/noriskclient-launcher-fork/blob/e367af4e857027efdcdf32852818cb9af4960ccc/01-welcome-system-webkit.png?raw=true)
![Bundled WebKitGTK](https://github.com/copyandexecute/noriskclient-launcher-fork/blob/e367af4e857027efdcdf32852818cb9af4960ccc/02-welcome-bundled-webkit.png?raw=true)
![Play page with the system WebKitGTK](https://github.com/copyandexecute/noriskclient-launcher-fork/blob/e367af4e857027efdcdf32852818cb9af4960ccc/06-play-system-webkit.png?raw=true)

## Measurements

Four processor cores, no graphics card, WebKitGTK 2.52.6 on Ubuntu 26.04. Processor time of the web process within 8 seconds:

| | Before | This PR |
|---|---|---|
| Pointer over 48 tooltips (4 runs each, alternating) | 6.31 / 5.60 / 5.79 / 6.07 s | 5.54 / 5.26 / 5.56 / 5.47 s |
| Welcome page, animation setting off (2 runs each) | 21.2 / 20.4 s \* | 0 / 0 s |

\* Measured with the animation running. Before this PR it always ran, whatever the setting.

- Tooltips take about 8 % less processor time. The placement fix is the bigger win.
- Whole launcher, idle on the play page: about 333 % of one core bundled, 328 % with the system version. Without a graphics card the drawing fills the cores either way, so the 100 % to 5 % from the PR text is **neither confirmed nor refuted**.

## Tested

- Which WebKitGTK is really loaded, read from the running process: the system one on Arch and Ubuntu 22.04, 24.04 and 26.04 with this PR. With the fixes, Arch without the plugins and `NORISK_BUNDLED_WEBKIT=1` use the bundled one.
- Playing a clip on Arch, Fedora 45 and Ubuntu, with and without the fixes.
- Damaged and missing libraries, and the restart after an update.
- Signing with a throwaway key after repacking: valid, and a changed file is refused.
- Tooltips at all edges at 100 % and 150 % scaling, changing text, and 300 fast moves: none left hanging.
- On the fix branch: type check, full app build, 272 UI and packaging tests and 1564 Rust tests pass. Clippy stops at `src/integrations/norisk_packs.rs:726`, which is older than this PR.

The AppImages were built and repacked locally, not by the release workflow.

**Not tested:** NVIDIA, any real graphics card, Wayland, a real game start or login, and Arch with `gst-plugins-good`. NixOS, openSUSE and SteamOS were only checked by reading. The Fedora test system had no WebKitGTK of its own.

## Checklist for someone with NVIDIA

Best on Arch or Fedora **and** on Ubuntu, each with Wayland and X11:

- [ ] Start normally and with `NORISK_BUNDLED_WEBKIT=1`. Compare the processor use of `WebKitWebProcess` after one minute on the play page.
- [ ] `grep libwebkit2gtk /proc/$(pgrep -f noriskclient-launcher-v3 | head -1)/maps` shows the system path in the first case.
- [ ] No white or empty window, no flicker, also after resizing and minimizing.
- [ ] Play a clip and set a video background.
- [ ] Hybrid laptop (Intel or AMD plus NVIDIA): same checks.
- [ ] Update with the built-in updater, then play a clip right after the restart.
- [ ] Start the game once and open a link in the browser.
