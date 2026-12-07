#!/bin/sh
cd /downloads/cleanstream
python3 -m http.server 8795 --bind 127.0.0.1 >/tmp/srv3.log 2>&1 &
SRV=$!
sleep 2
node tools/record16.js > /tmp/rec16.log 2>&1
kill $SRV 2>/dev/null
touch /tmp/rec16.done
