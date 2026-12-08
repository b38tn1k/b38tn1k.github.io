#!/bin/sh
set -eu

cd "$(dirname "$0")"
port=4173
lock=.jekyll-preview.lock

if ! mkdir "$lock" 2>/dev/null; then
    echo 'Another preview command is in progress.' >&2
    exit 1
fi
trap 'rmdir "$lock"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

pid=$(lsof -nP -t -iTCP@127.0.0.1:"$port" -sTCP:LISTEN || :)
if [ -z "$pid" ]; then
    echo 'Jekyll preview is already stopped.'
    exit 0
fi

if ! ps -p "$pid" -o command= | grep -q 'jekyll serve ' ||
    ! lsof -a -p "$pid" -d cwd -Fn | grep -Fxq "n$(pwd -P)"; then
    echo "Port $port belongs to another process." >&2
    exit 1
fi

kill -TERM "$pid"
attempt=0
while kill -0 "$pid" 2>/dev/null && [ "$attempt" -lt 10 ]; do
    sleep 1
    attempt=$((attempt + 1))
done
if kill -0 "$pid" 2>/dev/null; then
    echo 'Jekyll is still running.' >&2
    exit 1
fi
echo 'Jekyll preview stopped.'
