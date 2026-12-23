export APPDIR="${APPDIR:-$this_dir}"

system_webkit_dir() {
    local name rest
    while read -r name rest; do
        if [[ "$name" == libwebkit2gtk-4.1.so.0 && "$rest" == "(libc6,x86-64) => "* && -f "${rest#*=> }" ]]; then
            rest="${rest#*=> }"
            echo "${rest%/*}"
            return
        fi
    done < <(PATH="$PATH:/sbin:/usr/sbin" ldconfig -p 2>/dev/null)
    return 1
}

if [ -z "${NORISK_BUNDLED_WEBKIT:-}" ] && webkit_dir="$(system_webkit_dir)"; then
    export LD_LIBRARY_PATH="$webkit_dir${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
    exec "$this_dir"/usr/bin/noriskclient-launcher-v3 "$@"
fi
