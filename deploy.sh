#!/usr/bin/env bash
set -euo pipefail

echo "[1/4] Installing dependencies..."
npm install --no-audit --no-fund

echo "[2/4] Typechecking TypeScript (npm run lint)..."
npm run lint

echo "[3/4] Running automated fleet & physics test suite..."
npm test

echo "[4/4] Building production client bundle..."
npm run build

if [[ "${1:-}" == "--serve" ]]; then
  echo "Starting AETHER-WARP server on port ${PORT:-3000}..."
  NODE_ENV=production npx tsx server.ts &
  SERVER_PID=$!
  trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
  sleep 3
  echo "--- /health ---"
  curl -sS "http://127.0.0.1:${PORT:-3000}/health"
  echo ""
  echo "--- /api/fleet/deploy ---"
  curl -sS "http://127.0.0.1:${PORT:-3000}/api/fleet/deploy"
  echo ""
  wait "$SERVER_PID"
fi
