#!/usr/bin/env bash
# Runs the API (private, loopback) and the web app (public, $PORT) in one container.
# If either process exits, exit non-zero so Railway restarts the container.
set -u
API_DIR="${API_DIR:-/srv/api}"
WEB_DIR="${WEB_DIR:-/srv/web}"
PYTHON="${PYTHON:-/opt/venv/bin/python}"
API_PORT="${API_PORT:-18000}"   # internal only; deliberately not 8000/8080 to avoid clashing with $PORT

# Always talk to the in-container API, even if an old API_INTERNAL_URL variable is still set.
export API_INTERNAL_URL="http://127.0.0.1:${API_PORT}"

(cd "$API_DIR" && exec "$PYTHON" -m uvicorn app.main:app --host 127.0.0.1 --port "$API_PORT") &
(cd "$WEB_DIR" && PORT="${PORT:-8080}" exec node apps/web/server.js) &

echo "start.sh: api on 127.0.0.1:${API_PORT}, web on :${PORT:-8080}"
wait -n
echo "start.sh: a process exited; stopping container" >&2
exit 1
