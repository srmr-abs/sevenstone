#!/bin/bash
# usage: tools/restart.sh [PORT] [SPEED]   (test helper)
cd "$(dirname "$0")/.."
PORT=${1:-3100}
[ -f /tmp/work/server-$PORT.pid ] && kill $(cat /tmp/work/server-$PORT.pid) 2>/dev/null
sleep 0.3
PORT=$PORT SS_SPEED=${2:-1} nohup node server/index.js > /tmp/work/server-$PORT.log 2>&1 &
echo $! > /tmp/work/server-$PORT.pid
sleep 0.8
curl -s -o /dev/null -w "up:%{http_code}\n" localhost:$PORT/
