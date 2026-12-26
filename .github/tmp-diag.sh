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
echo "##### A plain check: arch -arm64 from a translated process"
arch -x86_64 /bin/bash -c 'sysctl -n sysctl.proc_translated; exec /usr/bin/arch -arm64 /bin/bash -c "sysctl -n sysctl.proc_translated; ps -o flags= -p \$\$"'
echo "##### B universal app started by a translated process"
full; (arch -x86_64 /bin/bash -c '"$0" >/tmp/l2.txt 2>&1 &' "$BIN"); waitup; what; cat /tmp/l2.txt | head -8; shot B; stop
echo "##### C Intel app as today, cold start of 1.21.8 leaves an Intel Java"
thin; rm -f $D/logs/launcher.log; "$BIN" temp --mc 1.21.8 --loader vanilla >/tmp/c.txt 2>&1 & sleep 15; what
for i in $(seq 400); do pgrep -x java >/dev/null && break; sleep 1; done; echo "after ${i}s"; for p in $(pgrep -x java); do echo "java $(arch_of $p)"; vmmap $p | grep "Code Type"; ps -ww -o args= -p $p | cut -d' ' -f1; done; dirs; logs 15; shot C; stop
echo "##### D same data, universal app: Java must become arm64"
full; "$BIN" temp --mc 1.21.8 --loader vanilla >/tmp/c.txt 2>&1 & sleep 15; what
for i in $(seq 400); do pgrep -x java >/dev/null && break; sleep 1; done; echo "after ${i}s"; for p in $(pgrep -x java); do echo "java $(arch_of $p)"; vmmap $p | grep "Code Type"; ps -ww -o args= -p $p | cut -d' ' -f1; done; dirs; logs 15; shot D
echo "##### E second start is handed to the running launcher"
pkill -x java; sleep 5; "$BIN" temp --mc 1.8.9 --loader vanilla >/tmp/e.txt 2>&1 & sleep 90; what; logs 12; for p in $(pgrep -x java); do ps -ww -o args= -p $p | grep -oE -- "--version [^ ]+"; done; sleep 40; find $D -name latest.log | while read f; do echo "== $f"; tail -25 "$f" | cut -c1-220; done; ls -t $D/logs ~/Library/Logs/DiagnosticReports | head
stop
