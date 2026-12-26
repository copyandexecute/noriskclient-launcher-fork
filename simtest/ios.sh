#!/usr/bin/env bash
export PATH="$HOME/.maestro/bin:$PATH" MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=300000
O=$GITHUB_WORKSPACE/out; mkdir -p "$O"
T(){ local s=$1; shift; perl -e 'alarm shift; exec @ARGV' "$s" "$@"; }
L(){ echo "$(date +%T) $*" | tee -a "$O/steps.txt"; }
push(){ local t; t=$(mktemp -d); cp -R "$O" "$t/ios"; (cd "$t"; git init -q; git add -A; git -c user.name=ci -c user.email=ci@localhost commit -qm results
  T 60 git push -qf "https://x-access-token:$TOKEN@github.com/$GITHUB_REPOSITORY" "HEAD:refs/heads/test/simulator-results-$1"); }
B=$(plutil -extract CFBundleIdentifier raw "$APPDIR/Info.plist")
for d in 'iPhone 1[67] Pro \(' 'iPad Pro 13-inch \(M.\) \('; do
  n=$(echo "$d" | tr -dc 'a-zA-Z'); mkdir -p "$O/$n"; cd "$O/$n"
  pkill -f simtest/stub.py; nohup python3 "$GITHUB_WORKSPACE/simtest/stub.py" 47190 >/tmp/stub.log 2>&1 </dev/null &
  id=$(xcrun simctl list devices available | grep -E "$d" | head -1 | grep -oE '[0-9A-F-]{36}')
  L "$n $id boot"; T 60 xcrun simctl boot "$id"; T 420 xcrun simctl bootstatus "$id" -b >/dev/null; L "booted $?"
  T 180 xcrun simctl install "$id" "$APPDIR"; L "installed $?"
  T 120 xcrun simctl launch "$id" "$B"; L "launched $?"
  for i in 1 2 3; do sleep 30; T 60 xcrun simctl io "$id" screenshot "start$i.png"; L "shot $?"; done
  cp /tmp/stub.log stub-start.log; push "$1"
  T 60 xcrun simctl terminate "$id" "$B"
  for f in flow delete; do
    sed "s/\${APP}/$B/" "$GITHUB_WORKSPACE/simtest/$f.yaml" > "/tmp/$f.yaml"
    T 480 maestro --device "$id" test "/tmp/$f.yaml" --debug-output "/tmp/debug-$n-$f" > "$f.txt" 2>&1 </dev/null; L "$f $?"
    find "/tmp/debug-$n-$f" -name '*.png' -exec cp {} "failed-$f.png" \;
    find "/tmp/debug-$n-$f" -name 'maestro.log' -exec tail -c 20000 {} \; > "$f-maestro.log"
    T 60 xcrun simctl io "$id" screenshot "after-$f.png"
  done
  cp /tmp/stub.log stub.log; push "$1"; T 60 xcrun simctl shutdown "$id"
done; true
