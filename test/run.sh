#!/bin/sh
# Fresh server for each run (it keeps everything in memory).
cd "$(dirname "$0")/.." && node build.js >/dev/null
pkill -f "contest/test/server.js" 2>/dev/null; sleep 0.3
node "$PWD/test/server.js" > /tmp/cserver.log 2>&1 &
sleep 0.8
node "test/$1"; code=$?
pkill -f "contest/test/server.js" 2>/dev/null
exit $code
