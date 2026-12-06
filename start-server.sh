#!/bin/bash
# The Party server on this computer, reachable from outside through a temporary Cloudflare tunnel
# (no account needed). The wss:// address changes every time: it goes in the extension (Party on
# Gartic's icon, "Party server"). Ctrl+C stops both.

cd "$(dirname "$0")" || exit 1
PORT=${PORT:-8790}
LOG=$(mktemp -t party-tunnel)

PORT=$PORT node server/server.js &
SERVER=$!
cloudflared tunnel --no-autoupdate --url "http://127.0.0.1:$PORT" >"$LOG" 2>&1 &
TUNNEL=$!
trap 'kill $SERVER $TUNNEL 2>/dev/null' EXIT INT TERM

for _ in $(seq 1 60); do
  URL=$(grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG" | head -1)
  [ -n "$URL" ] && break
  sleep 1
done
echo
if [ -n "$URL" ]; then echo "From outside:   ${URL/https:/wss:}"; else echo "The tunnel didn't start, see $LOG"; fi
echo "From this computer: ws://127.0.0.1:$PORT"
echo
wait $SERVER
