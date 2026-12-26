set -uo pipefail
R=/tmp/result; mkdir -p $R; D=$HOME/nrcdata; mkdir -p $D
SRC="$PWD/src-tauri/target/universal-apple-darwin/debug/bundle/macos/NoRisk Launcher.app"
echo "127.0.0.1 api.minecraftservices.com api.norisk.gg ws.norisk.gg api-staging.norisk.gg" | sudo tee -a /etc/hosts >/dev/null
python3 - "$D" <<'P'
import base64,json,sys,time
b=lambda d:base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
u="8379a057-2419-4163-96f9-0612ef13ea32"
t={"value":b({"alg":"HS256","typ":"JWT"})+"."+b({"uuid":u,"username":"Tester","iss":"test","iat":int(time.time()),"exp":int(time.time())+9**7})+".x"}
json.dump({"accounts":[{"id":u,"username":"Tester","access_token":"x","refresh_token":"x","expires":"2099-01-01T00:00:00Z","mc_access_token_expires":"2099-01-01T00:00:00Z","norisk_credentials":{"production":t,"experimental":t},"active":True,"ignore_child_protection_warning":True}]},open(sys.argv[1]+"/accounts.json","w"))
P
export NRC_SKIP_FIRST_RUN=1 NRC_LAUNCHER_DIR=$D NRC_API_BASE=http://127.0.0.1:9/api/v1 NRC_WS_BASE=ws://127.0.0.1:9/api/v1
E=(--env NRC_SKIP_FIRST_RUN=1 --env NRC_LAUNCHER_DIR=$D --env NRC_API_BASE=$NRC_API_BASE --env NRC_WS_BASE=$NRC_WS_BASE)
APP="$HOME/NoRisk Launcher.app"; BIN=""
log(){ echo "$@" | tee -a $R/summary.txt; }
bin(){ BIN=$(ls "$APP/Contents/MacOS/"* | grep -v norisk-capture | head -1); }
arch_of(){ for p in $1; do [ $(( 0x$(ps -o flags= -p $p | tr -d ' ') & 0x20000 )) -ne 0 ] && echo "pid $p TRANSLATED (Rosetta)" || echo "pid $p native"; done; }
launcher(){ pgrep -f "NoRisk Launcher.app/Contents/MacOS/noriskclient"; }
stop(){ pkill -x java; pkill -f "NoRisk Launcher.app/Contents/MacOS"; sleep 4; }
shot(){ screencapture -x $R/$1.png; }
up(){ for i in $(seq 40); do launcher >/dev/null && break; sleep 1; done; sleep 12; log "  launcher: $(arch_of "$(launcher)")"; shot $1; }
mc(){ log "- Minecraft $1"; mark=$(wc -l < $D/logs/launcher.log 2>/dev/null || echo 0); "$BIN" temp --mc $1 --loader vanilla >/tmp/cli.txt 2>&1 & c=$!
  J=""; for i in $(seq 900); do J=""; for p in $(pgrep -x java); do ps -ww -o args= -p $p | grep -qF -- "--version $1" && J=$p; done; [ -n "$J" ] && break; sleep 1; done
  [ -z "${J:-}" ] && { log "  no java after ${i}s"; kill $c 2>/dev/null; shot $2; grep -E "ERROR|WARN" $D/logs/launcher.log | tail -8 | tee -a $R/summary.txt; tail -30 $D/logs/launcher.log; pgrep -lf java | cut -c1-300; tail -5 /tmp/cli.txt; pkill -x java; return; }
  log "  java: $(ps -ww -o args= -p $J | grep -oE -- "--version [^ ]+" | head -1) $(arch_of $J) $(ps -o args= -p $J | cut -d' ' -f1 | sed "s#$D/##")"
  log "  started after ${i}s"; sleep 35; pgrep -x java >/dev/null && log "  still running after 35s" || log "  GAME ENDED"
  shot $2; grep -hE "LWJGL Version|Backend library|UnsatisfiedLink|incompatible architecture|OpenGL" $(find $D -name latest.log -newer /tmp/cli.txt 2>/dev/null) /dev/null | head -4 | cut -c1-200 | tee -a $R/summary.txt
  pkill -x java; kill $c 2>/dev/null; sleep 4; }
dirs(){ for d in $D/meta/java/*/; do log "  $(basename $d): $(find $d -path '*bin/java' -type f | head -1 | xargs lipo -archs)"; done; }

what(){ for p in $(launcher); do echo "pid $p ppid $(ps -o ppid= -p $p) flags $(ps -o flags= -p $p) args: $(ps -ww -o args= -p $p)"; vmmap $p 2>/dev/null | grep -E "Code Type|Path:" ; done; ls -la /tmp/*_si.sock $TMPDIR/*_si.sock 2>/dev/null; }
logs(){ grep -E "CLI|Starting NoRisk|rchitect|Java|single|ERROR" $D/logs/launcher.log | grep -v "HTTP\]" | tail -${1:-25} | cut -c1-260; }
sudo softwareupdate --install-rosetta --agree-to-license >/dev/null 2>&1
thin(){ rm -rf "$APP"; ditto "$SRC" "$APP"; bin; for f in "$APP/Contents/MacOS/"*; do lipo "$f" -thin x86_64 -output "$f.x" && mv "$f.x" "$f"; chmod +x "$f"; done; codesign --force --deep -s - "$APP" 2>/dev/null; }
full(){ rm -rf "$APP"; ditto "$SRC" "$APP"; bin; }
waitup(){ for i in $(seq 60); do grep -q "Starting NoRiskClient" $D/logs/launcher.log 2>/dev/null && break; sleep 1; done; sleep 20; }

cold(){ rm -f $D/logs/launcher.log; "$BIN" temp --mc $1 --loader vanilla >/tmp/c.txt 2>&1 & J=""; for i in $(seq 700); do J=$(pgrep -x java | head -1); [ -n "$J" ] && break; sleep 1; done; echo "after ${i}s"
 [ -n "$J" ] && { echo "java $(arch_of $J) $(ps -ww -o args= -p $J | grep -oE -- '--version [^ ]+') $(ps -ww -o args= -p $J | cut -d' ' -f1)"; vmmap $J | grep "Code Type"; }
 for i in $(seq 60); do pgrep -x java >/dev/null || break; sleep 1; done; pgrep -x java >/dev/null && echo "STILL RUNNING after 60s" || echo "ENDED after ${i}s"
 grep -E "runs on|cannot be used|exit|crash" $D/logs/launcher.log | tail -6 | cut -c1-250; f=$(find $D/profiles -name latest.log -newer /tmp/c.txt | head -1); f=${f:-$(find $D/profiles -name latest.log | xargs ls -t | head -1)}; echo "== $f"; tail -30 "$f" | cut -c1-220; find $D/profiles $D/logs -name "crash-*" -o -name "hs_err*" | head -3 | while read c; do echo "== $c"; head -40 "$c" | cut -c1-200; done; stop; rm -rf $D/profiles/noriskclient/temp; }
full; echo "##### $(sw_vers -productVersion) $(uname -m)"
if [ $(uname -m) = arm64 ]; then echo "##### B"; (arch -x86_64 /bin/bash -c '"$0" >/tmp/l2.txt 2>&1 &' "$BIN"); for n in 1 2 3 4 5 6; do sleep 8; echo "after $((n*8))s: $(for p in $(launcher); do ps -o pid=,flags= -p $p; vmmap $p 2>/dev/null | grep 'Code Type'; done | tr '\n' ' ')"; done; stop; fi
for v in 1.18.2 1.8.9 1.17.1; do echo "##### cold $v"; cold $v; done; dirs
