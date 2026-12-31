#!/usr/bin/env bash
set -euo pipefail

source_dir="$(cd "$(dirname "$0")" && pwd)"
install -m 755 "$source_dir/xdg-open.sh" "$1/usr/bin/xdg-open"
