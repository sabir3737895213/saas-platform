#!/bin/bash
set -e

# Kill any lingering processes on startup
fuser -k 3000/tcp 2>/dev/null || true
fuser -k 5000/tcp 2>/dev/null || true

# Start API on port 3000 in background
NODE_ENV=development tsx apps/api/src/index.ts &
API_PID=$!

cleanup() {
  kill $API_PID 2>/dev/null || true
}
trap cleanup EXIT INT TERM

# Start Vite frontend on port 5000 (this is the process Replit waits for)
NODE_ENV=development npx vite --config apps/frontend/vite.config.ts
