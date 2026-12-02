#!/bin/bash
# Double-click this file (or run ./start.command) to launch Stem Splitter locally.
# The splitting runs in the browser, so only the website needs to run here.
# First run on a machine installs the website's packages; every run after that just launches.
cd "$(dirname "$0")" || exit 1

if ! command -v npm >/dev/null 2>&1; then
  echo "Node.js isn't installed. Get it from https://nodejs.org and run this again."
  exit 1
fi

if [ ! -d "web/node_modules" ]; then
  echo "First time setup, this only happens once..."
  ( cd web && npm install )
fi

# Clear anything stale still bound to this port from a previous session.
lsof -ti:3000 2>/dev/null | xargs kill 2>/dev/null
sleep 1

echo "Starting the web app..."
(
  cd web || exit 1
  nohup npm run dev -- -p 3000 > /tmp/stem-web.log 2>&1 &
  disown
)

echo "Waiting for it to come up..."
for i in $(seq 1 60); do
  WEB_OK=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000 2>/dev/null)
  [ "$WEB_OK" = "200" ] && break
  sleep 1
done

if [ "$WEB_OK" != "200" ]; then
  echo "It didn't come up in time. Check /tmp/stem-web.log."
  exit 1
fi

open http://localhost:3000
echo "Stem Splitter is live at http://localhost:3000"
