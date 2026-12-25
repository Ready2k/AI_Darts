#!/usr/bin/env bash
# Stop every process of the darts app. Asks politely first, so debug
# recordings are finalised and the cameras released, then forces what is left.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

find_pids() {
    # LISTEN only: without it lsof also lists clients of the port, i.e. the browser.
    lsof -ti tcp:8000 -sTCP:LISTEN 2>/dev/null || true   # FastAPI / uvicorn
    lsof -ti tcp:5173 -sTCP:LISTEN 2>/dev/null || true   # Vite
    # Full path, so other projects' Vite servers are left alone.
    pgrep -f "$ROOT/frontend/node_modules/.*vite" 2>/dev/null || true
    local script
    for script in server detect align check_cameras calibrate menu gui; do
        pgrep -f "[Pp]ython[^ ]* ([^ ]*/)?src/$script\.py" 2>/dev/null || true
    done
}

pids="$(find_pids | sort -u)"
if [[ -z "$pids" ]]; then
    echo "Nothing running."
    exit 0
fi

echo "Stopping:" $pids
kill $pids 2>/dev/null || true
for _ in {1..16}; do
    [[ -z "$(find_pids)" ]] && break
    sleep 0.5
done

pids="$(find_pids | sort -u)"
if [[ -n "$pids" ]]; then
    echo "Still running, forcing:" $pids
    kill -9 $pids 2>/dev/null || true
fi
echo "Done."
