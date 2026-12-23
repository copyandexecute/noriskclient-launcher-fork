export APPDIR="${APPDIR:-$this_dir}"
launcher="$this_dir/usr/bin/noriskclient-launcher-v3"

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

plays_media() {
    local plugin
    for plugin in app playback autodetect isomp4; do
        [ -e "$1/gstreamer-1.0/libgst$plugin.so" ] || return 1
    done
}

launcher_loads() {
    local linked
    linked="$(LD_LIBRARY_PATH="$1" LD_TRACE_LOADED_OBJECTS=1 LD_WARN=1 LD_BIND_NOW=1 "$launcher" 2>&1)" || return 1
    [[ "$linked" != *"not found"* && "$linked" != *"undefined symbol"* ]]
}

if [ -z "${NORISK_BUNDLED_WEBKIT:-}" ] && webkit_dir="$(system_webkit_dir)"; then
    own_path="${LD_LIBRARY_PATH:-}"
    own_path="${own_path#"${NORISK_SYSTEM_LIBRARIES:-}"}"
    own_path="${own_path#:}"
    library_path="$webkit_dir${own_path:+:$own_path}"
    if ! plays_media "$webkit_dir"; then
        echo "Using the bundled WebKitGTK: the system has no GStreamer base and good plugins" >&2
    elif ! launcher_loads "$library_path"; then
        echo "Using the bundled WebKitGTK: the one in $webkit_dir does not load" >&2
    else
        export LD_LIBRARY_PATH="$library_path" NORISK_SYSTEM_LIBRARIES="$webkit_dir"
        exec "$launcher" "$@"
    fi
fi
