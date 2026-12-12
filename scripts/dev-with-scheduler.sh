#!/bin/sh
# Starts the Lumen dev server and the background scheduler loop together.
# If either one exits, the container exits and Docker's restart policy
# (restart: unless-stopped) brings both back.
node scripts/scheduler-loop.mjs &
LOOP_PID=$!
npm run dev -- -H 0.0.0.0 -p 3000 &
DEV_PID=$!

trap 'kill -TERM $LOOP_PID $DEV_PID 2>/dev/null' TERM INT

while kill -0 $LOOP_PID 2>/dev/null && kill -0 $DEV_PID 2>/dev/null; do
  sleep 2 &
  wait $!
done

kill -TERM $LOOP_PID $DEV_PID 2>/dev/null
wait
exit 1
