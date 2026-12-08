#!/bin/sh
set -eu

cd "$(dirname "$0")"
port=4173
log=.jekyll-preview.log
lock=.jekyll-preview.lock

if ! mkdir "$lock" 2>/dev/null; then
    echo 'Another preview command is in progress.' >&2
    exit 1
fi

pid=
trap 'if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || :; fi; rmdir "$lock"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null; then
    echo "Port $port is already in use." >&2
    exit 1
fi

echo 'Starting Jekyll preview…'
nohup env BUNDLE_FROZEN=true bundle exec jekyll serve --host 127.0.0.1 --port "$port" \
    --livereload --unpublished --force_polling > "$log" 2>&1 </dev/null &
pid=$!

attempt=0
while [ "$attempt" -lt 60 ]; do
    if lsof -nP -a -p "$pid" -iTCP@127.0.0.1:"$port" -sTCP:LISTEN >/dev/null; then
        pid=
        echo "Jekyll preview is ready at http://127.0.0.1:$port/"
        exit 0
    fi
    if ! kill -0 "$pid" 2>/dev/null; then
        pid=
        echo "Jekyll startup failed. See $log." >&2
        exit 1
    fi
    sleep 1
    attempt=$((attempt + 1))
done

echo "Jekyll startup timed out after 60 seconds. See $log." >&2
exit 1
