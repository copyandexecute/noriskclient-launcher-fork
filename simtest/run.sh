#!/usr/bin/env bash
export PATH="$HOME/.maestro/bin:$PATH" MAESTRO_CLI_NO_ANALYTICS=1
name=$1 app=$2; mkdir -p "out/$name"; cd "out/$name"
for flow in flow delete; do maestro test -e APP="$app" "$GITHUB_WORKSPACE/simtest/$flow.yaml" --debug-output "debug-$flow" 2>&1 | tail -60 | tee "$flow.txt"; done
cp /tmp/stub.log stub.log; true
