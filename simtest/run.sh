#!/usr/bin/env bash
export PATH="$HOME/.maestro/bin:$PATH" MAESTRO_CLI_NO_ANALYTICS=1
name=$1 app=$2; root=$GITHUB_WORKSPACE; mkdir -p "$root/out/$name"; cd "$root/out/$name"
maestro --version
for flow in flow delete; do
  sed "s/\${APP}/$app/" "$root/simtest/$flow.yaml" > "/tmp/$flow.yaml"
  maestro test "/tmp/$flow.yaml" --debug-output "/tmp/debug-$name-$flow" > "$flow.txt" 2>&1
  tail -c 6000 "$flow.txt"
  find "/tmp/debug-$name-$flow" -name "*.png" -exec cp {} "failed-$flow.png" \;
  grep -hE "ERROR|Exception|FAILED" -r "/tmp/debug-$name-$flow" --include=*.log | tail -20
done
cp /tmp/stub.log stub.log; true
