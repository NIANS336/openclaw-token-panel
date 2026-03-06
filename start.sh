#!/bin/zsh
cd "$(dirname "$0")"
PORT=${PORT:-3188}
HOST=${HOST:-0.0.0.0}
echo "OpenClaw Control UI -> http://127.0.0.1:${PORT}"
node server.js
