#!/usr/bin/env bash
# start.sh LAUNCHER_CLONE android|ios : runs the committed state of the clone as a phone app on GitHub, on a throwaway branch.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); repo=$1; phone=$2; work=/tmp/phone-$phone; branch=test/phone-$phone
git -C "$repo" remote get-url origin | grep -q noriskclient-launcher-fork || { echo "only for the fork"; exit 1; }
git -C "$repo" worktree remove --force "$work" 2>/dev/null || true
git -C "$repo" worktree add -q --detach "$work" HEAD; cd "$work"
rm -f .github/workflows/*; cp "$here/$phone.yml" .github/workflows/
mkdir simtest; cp "$here"/*.{sh,py} simtest/
[ "$phone" = android ] || git apply "$here/ios-tap.patch"
[ -z "${LOUDNESS:-}" ] || git apply "$here/loudness.patch"
git add -A
git -c user.name=copyandexecute -c user.email=58366920+copyandexecute@users.noreply.github.com commit -qm "test: phone app on GitHub, never merge"
git push -qf origin "HEAD:refs/heads/$branch"
echo "pushed $branch, results come to test/phone-results-$phone"
