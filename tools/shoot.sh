#!/usr/bin/env bash
# Rebake around a point and photograph spots in the real app: tools/shoot.sh x,z,radius spot,spot OUT_DIR
# Distant tiles keep their last full bake. Pass - for the area to skip the bake. One bake and one browser run at a time on this machine, so calls queue.
set -euo pipefail
cd "$(dirname "$0")/.."
around=$1 spots=$2 out=$3
[ "$around" = - ] || flock /tmp/nus-bake.lock node bake/main.ts --around "$around" --levels 2
npx vite build --logLevel warn
port=$(python3 -c 'import socket; s = socket.socket(); s.bind(("", 0)); print(s.getsockname()[1])')
node node_modules/vite/bin/vite.js preview --port "$port" --strictPort >/dev/null 2>&1 &
server=$!
trap 'kill $server' EXIT
sleep 2
python3 tools/capture/capture.py "http://localhost:$port" "$out" --only "$spots"
