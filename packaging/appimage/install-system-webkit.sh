#!/usr/bin/env bash
set -euo pipefail

source_dir="$(cd "$(dirname "$0")" && pwd)"
appdir="$1"

cp "$source_dir/system-webkit.sh" "$appdir/apprun-hooks/system-webkit.sh"
sed -i '0,/^source /s//source "$this_dir"\/apprun-hooks\/system-webkit.sh\nsource /' "$appdir/AppRun"
grep -q system-webkit.sh "$appdir/AppRun"
