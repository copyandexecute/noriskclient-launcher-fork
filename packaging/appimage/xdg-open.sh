#!/bin/sh
appdir=$(cd "$(dirname "$0")/../.." && pwd) || exit 1
set -f
IFS=:
for name in $(LD_LIBRARY_PATH=; env | sed -n 's/^\([A-Za-z_][A-Za-z0-9_]*\)=.*/\1/p' | tr '\n' ':'); do
    eval "value=\${$name-}"
    case "$value" in *"$appdir"*) ;; *) continue ;; esac
    kept=
    for entry in $value; do
        case "$entry" in "$appdir"* | '') ;; *) kept="$kept${kept:+:}$entry" ;; esac
    done
    if [ -n "$kept" ]; then export "$name=$kept"; else unset "$name"; fi
done
unset IFS
case "$(command -v xdg-open)" in "$appdir"* | '') exit 3 ;; esac
exec xdg-open "$@"
