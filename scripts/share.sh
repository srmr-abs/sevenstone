#!/usr/bin/env bash
# Starts the Seven Stone server + a public Cloudflare quick tunnel and prints the link.
# Usage: bash scripts/share.sh      (Ctrl-C stops everything)
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CF="${CLOUDFLARED:-$HOME/.local/bin/cloudflared}"
PORT="${PORT:-3100}"
LOG="$(mktemp -d)"

[ -x "$CF" ] || { echo "cloudflared not found at $CF"; exit 1; }

cleanup() { kill "$SRV" "$TUN" 2>/dev/null; echo; echo "Stopped."; }
trap cleanup EXIT INT TERM

(cd "$ROOT/game" && PORT="$PORT" exec node server/index.js) >"$LOG/server.log" 2>&1 &
SRV=$!
sleep 1
kill -0 "$SRV" 2>/dev/null || { echo "Server failed to start:"; cat "$LOG/server.log"; exit 1; }

"$CF" tunnel --protocol http2 --url "http://127.0.0.1:$PORT" >"$LOG/tunnel.log" 2>&1 &
TUN=$!

URL=""
for _ in $(seq 1 30); do
  URL="$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG/tunnel.log" | head -1)"
  [ -n "$URL" ] && break
  sleep 1
done
[ -n "$URL" ] || { echo "Tunnel did not start:"; cat "$LOG/tunnel.log"; exit 1; }

echo
echo "=============================================="
echo " Share this link:  $URL"
echo "=============================================="
echo " Keep this window open and the laptop awake."
echo " Press Ctrl-C to stop."
wait "$TUN"
