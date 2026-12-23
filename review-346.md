**Verdict: please change a few things first, then merge.**

Nice work. The idea is right and most of it works well. Keeping all domains in `api_base.rs`, storing the issuing domain with the token, and never taking beta updates from a dev server are good decisions and should stay. Old configs and tokens still load, and all ten languages are translated.

What needs fixing is mostly about what happens *while switching* servers. Each fix is a small commit you can cherry-pick from [`cloud/review-346`](https://github.com/copyandexecute/noriskclient-launcher-fork/commits/cloud/review-346). That branch is your PR with `dev/0.6.33` merged in. Line numbers below refer to `7c1b31a3`.

## Please fix before merging

**1. Linking Discord and GitHub still goes to the old staging host**
`src-tauri/src/commands/nrc_commands.rs:41` and `:208`
The host is put together from `"-staging"`, so a search for `api-staging` does not find it. With a dev server active, the dev server's token is sent to `api-staging.norisk.gg`.
*See it:* turn on experimental mode, set a dev server, open Social Accounts and click Link next to Discord (picture 3).
*Fix:* build the address with `api_url`, like all other requests. [4d8f32f2](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/4d8f32f2ae38557fa9b3589d972df6d42628da58)

**2. The previous server's token is sent to the new server**
`src-tauri/src/minecraft/auth/minecraft_auth.rs:122`, `friends_command.rs:24`, `referral_utils.rs:125`, `launcher.rs:427`
The refresh notices that the domain differs. If signing in to the new server then fails, the old token is used anyway. This affects staging and dev server tokens only, not the production token.
*See it:* switch from staging to a dev server whose sign-in answers 503, then open Social Accounts (GIF 1).
*Fix:* one `current_token()` that only returns a token issued by the selected server. [ff61fecd](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/ff61fecd1143ca0120b44aa760fc75d89edb7956), together with [b7ab8ce1](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/b7ab8ce1a5fe85137d12e16908be3d123ee57b6e), so that staging tokens saved before the move are not lost when signing in fails

**3. Half-typed addresses are saved and contacted**
`src/components/tabs/settings/GeneralTab.tsx:290`
The settings save 500 ms after the last key. A short pause at `….noriskclient.de` already sends a request to that `.de` host.
The window and Rust also disagree. `localhost:99999` only shows "unusual" and "auto-saved", but the launcher uses staging. IP addresses are accepted, although `api.127.0.0.1` cannot work.
*See it:* GIF 1 and picture 4.
*Fix:* save on Enter or when leaving the field, never save an invalid address, and test both sides against one shared list of examples. [d830c694](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/d830c69462d870a7ea185f92f90654f3941192f9)

**4. The live connection stays on the old server**
`src-tauri/src/commands/config_commands.rs:44`
It only reconnects when experimental mode is switched, not when the dev server changes. Chat and friend events keep coming from the previous server until the connection drops, the account changes or the launcher restarts.
*See it:* change the dev server while connected; no new live connection is opened.
*Fix:* compare the server before and after saving, and close the old connection even if the new sign-in fails. [ab68bc26](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/ab68bc266afef245a34745586101d211184f798e)

## Smaller

**5. A leftover `NORISK_DOMAIN` reaches the game**
`src-tauri/src/minecraft/launch/launcher.rs:457`
This was already so before your PR. The variable is never removed. If the launcher itself was started with it, a production launch passes it on and the client prefers it. This mostly affects developers. I checked the normal launch, not the sandboxed one.
*Fix:* remove it unless a dev server is active. [09275f75](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/09275f758db9afc5fe839691b315cef749ec41cc)

**6. Pictures from staging are blocked**
`src-tauri/tauri.conf.json:255`, `:264`, `:309` and `tauri.linux.conf.json:16`, `:26`
The old hosts were covered by `*.norisk.gg`. The new domain was only added for frames. The one place I found where this can be visible is news thumbnails.
*Fix:* [2307f549](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/2307f549cea009fa7c7358b42e88c5638afbc7e3)

**7. The field squeezes its description on the phone**
`src/components/tabs/settings/GeneralTab.tsx:288`
The description breaks after every word (picture 5).
*Fix:* give the field its own line there. [a8dd79fc](https://github.com/copyandexecute/noriskclient-launcher-fork/commit/a8dd79fcae140a3b5faa386242cfd778c2db9fd9)

## One decision for you

**Should release builds accept any host?** (`src-tauri/src/utils/api_base.rs:27`)
You chose this on purpose in 82c244a2, so I left it alone. The field is only visible with the experimental permission or when experimental mode is already on. Still, someone could be talked into entering a stranger's address. That server would learn their username and hardware id, and it would supply the packs and mods the launcher downloads and runs. A yellow hint is little protection against that.
My suggestion: only `*.noriskclient.dev` in release builds, any host in debug builds.

## Please check or keep in mind

- **Beta updates:** betas that are already installed only know `api-staging.norisk.gg`. That host has to keep answering, or they will not get another update. When I tried, `api.noriskclient.dev` answered but `api-staging.norisk.gg` could not be reached from my test machine. Please check it.
- **`build.yml:653`:** `curl` runs without `--fail`, so the step stays green even if the address is wrong. Please check that `/launcher/releases/update` still exists on the backend; the launcher itself reads `releases-v2`.
- **Packs after a switch:** staging and all dev servers share `norisk_modpacks_exp.json` (`norisk_packs_state.rs:20`). Packs are not reloaded on a switch, and if an update fails the launcher carries on with the cached ones (`installer.rs:115`, `:138`). One file per server would solve it. Until then a hint to restart would help.
- **Active server:** nothing outside the settings shows which server is in use.
- **Referral link:** `SocialsModal.tsx:104` always points to staging, also with a dev server.
- **`http://`** is silently turned into `https://`, so a plain local server does not work.
- **Ports:** please check that the game accepts a `host:port` value too, since it builds its own addresses from it.

## Conflicts with `dev/0.6.33`

Only the generated files `THIRD_PARTY_ICONS.md` and `src/lib/icon-bundle.ts` conflict. Take the version from dev and run `generate-icon-bundle.mjs` again. Everything else merges by itself, and types and tests pass afterwards.

## Pictures

All of them use a made-up account and a local stand-in server. The right side shows which host each request goes to and which server issued the token.

**1. Before:** the `.de` host is contacted while typing, then the staging token goes to the dev server
![switch-before](https://github.com/copyandexecute/noriskclient-launcher-fork/blob/f1a76a248607b9b1e01de450184818f4d6e87ee8/01-switch-before.gif?raw=true)

**2. After:** one switch on Enter, and no old token is sent
![switch-after](https://github.com/copyandexecute/noriskclient-launcher-fork/blob/f1a76a248607b9b1e01de450184818f4d6e87ee8/02-switch-after.gif?raw=true)

**3. Linking Discord**
![link-discord](https://github.com/copyandexecute/noriskclient-launcher-fork/blob/f1a76a248607b9b1e01de450184818f4d6e87ee8/03-link-discord.png?raw=true)

**4. Address check**
![validation](https://github.com/copyandexecute/noriskclient-launcher-fork/blob/f1a76a248607b9b1e01de450184818f4d6e87ee8/04-validation.png?raw=true)

**5. Phone layout**
![phone](https://github.com/copyandexecute/noriskclient-launcher-fork/blob/f1a76a248607b9b1e01de450184818f4d6e87ee8/05-phone.png?raw=true)

**6. Smallest window**
![small-window](https://github.com/copyandexecute/noriskclient-launcher-fork/blob/f1a76a248607b9b1e01de450184818f4d6e87ee8/06-small-window.png?raw=true)

**7. Experimental mode off:** the field is hidden (permission not granted)
![experimental-off](https://github.com/copyandexecute/noriskclient-launcher-fork/blob/f1a76a248607b9b1e01de450184818f4d6e87ee8/07-experimental-off.png?raw=true)

## Tested

- Started the launcher on Linux with your PR and with the fixes: experimental mode on and off; field empty, valid, invalid, unusual, with port, `localhost`, IPv4, IPv6, `http://`, upper case and spaces; smallest window; phone layout at 390x844.
- With the fixes: 1170 Rust tests and 265 UI tests pass, `tsc` and `vite build` are clean. The repo has no lint script.
- Fixes 1 to 6 come with tests. The Rust tests fail when the old behaviour is put back.
- Not tested: a real account, the real staging and dev servers, a real phone, Windows, macOS, and an actual game start. The live connection could not be completed against the stand-in server, so point 4 rests on the code, the connection attempts and tests.
