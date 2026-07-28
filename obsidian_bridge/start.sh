#!/usr/bin/env bash
# Start the DocsGPT_ReJg Obsidian bridge on port 7097
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
export OBSIDIAN_BRIDGE_HOST="${OBSIDIAN_BRIDGE_HOST:-0.0.0.0}"
export OBSIDIAN_BRIDGE_PORT="${OBSIDIAN_BRIDGE_PORT:-7097}"
# Free the port if a previous bridge is still bound
if command -v fuser >/dev/null 2>&1; then
  fuser -k "${OBSIDIAN_BRIDGE_PORT}/tcp" 2>/dev/null || true
fi
exec python3 "$DIR/server.py"
