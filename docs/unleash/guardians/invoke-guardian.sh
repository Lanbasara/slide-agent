#!/usr/bin/env bash
#
# invoke-guardian.sh
# Runtime Guardian invocation and rollback glue for the Slide Agent harness.
#
# Usage:
#   ./invoke-guardian.sh [PROJECT_ROOT]
#
# Environment:
#   GUARDIAN_PROMPT   – path to the guardian prompt file
#                      (default: docs/unleash/guardians/implement-guardian.md)
#   TOOL_CALL_LOG     – path to the agent's tool-call log, if available
#   PREVIEW_SERVER_PORT – port the preview server is expected on (default: 8080)
#
# Exit codes:
#   0 – Guardian verdict PASS
#   1 – Guardian verdict FAIL (rollback executed)
#   2 – Fatal error (could not gather inputs or invoke guardian)

set -euo pipefail

PROJECT_ROOT="${1:-$(pwd)}"
cd "$PROJECT_ROOT"

GUARDIAN_PROMPT="${GUARDIAN_PROMPT:-docs/unleash/guardians/implement-guardian.md}"
TOOL_CALL_LOG="${TOOL_CALL_LOG:-}"
PREVIEW_SERVER_PORT="${PREVIEW_SERVER_PORT:-8080}"

# ---------------------------------------------------------------------------
# 1. Gather guardian inputs
# ---------------------------------------------------------------------------

# 1a. Git diff of the most recent commit
DIFF_FILE="/tmp/guardian-diff.patch"
if ! git diff HEAD~1 HEAD > "$DIFF_FILE" 2>/dev/null; then
    echo "ERROR: Could not generate git diff. Ensure there is at least one commit." >&2
    exit 2
fi

# 1b. Tool-call log (if available)
TOOL_LOG_FILE="/tmp/guardian-tool-log.txt"
if [[ -n "$TOOL_CALL_LOG" && -f "$TOOL_CALL_LOG" ]]; then
    cp "$TOOL_CALL_LOG" "$TOOL_LOG_FILE"
else
    # Fallback: try to discover a known log path
    if [[ -f ".claude/sessions/latest/tool_calls.json" ]]; then
        cp ".claude/sessions/latest/tool_calls.json" "$TOOL_LOG_FILE"
    elif [[ -f "/tmp/slide-agent-tool-calls.log" ]]; then
        cp "/tmp/slide-agent-tool-calls.log" "$TOOL_LOG_FILE"
    else
        echo "(no tool-call log available)" > "$TOOL_LOG_FILE"
    fi
fi

# 1c. Preview server status
PREVIEW_STATUS_FILE="/tmp/guardian-preview-status.txt"
PREVIEW_PID=""
PREVIEW_URL=""

# Try to find the preview server process
PREVIEW_PID=$(pgrep -f "preview-server.js" || true)
if [[ -z "$PREVIEW_PID" ]]; then
    # Fallback: check for python http.server or vite
    PREVIEW_PID=$(pgrep -f "python -m http.server" || true)
    if [[ -z "$PREVIEW_PID" ]]; then
        PREVIEW_PID=$(pgrep -f "npx vite" || true)
    fi
fi

# Try to probe the expected port
if curl -s -o /dev/null --max-time 3 "http://localhost:${PREVIEW_SERVER_PORT}"; then
    PREVIEW_URL="http://localhost:${PREVIEW_SERVER_PORT}"
    PREVIEW_STATUS="running"
else
    # Scan a small port range for the preview server
    PREVIEW_STATUS="stopped"
    for port in $(seq 8080 8090); do
        if curl -s -o /dev/null --max-time 2 "http://localhost:${port}"; then
            PREVIEW_URL="http://localhost:${port}"
            PREVIEW_STATUS="running"
            PREVIEW_SERVER_PORT="$port"
            break
        fi
    done
fi

# If we found a PID but curl failed, note the discrepancy
if [[ -n "$PREVIEW_PID" && "$PREVIEW_STATUS" == "stopped" ]]; then
    PREVIEW_STATUS="running-but-unreachable"
fi

cat > "$PREVIEW_STATUS_FILE" <<EOF
preview_server_status: ${PREVIEW_STATUS}
preview_server_url: ${PREVIEW_URL:-""}
preview_server_pid: ${PREVIEW_PID:-""}
EOF

# ---------------------------------------------------------------------------
# 2. Invoke the guardian subagent
# ---------------------------------------------------------------------------

# Build a single prompt payload for the guardian
GUARDIAN_INPUT="/tmp/guardian-input.md"
{
    echo "# Guardian Review Inputs"
    echo ""
    echo "## Git Diff (HEAD~1..HEAD)"
    echo '```diff'
    cat "$DIFF_FILE"
    echo '```'
    echo ""
    echo "## Tool-Call Log"
    echo '```'
    cat "$TOOL_LOG_FILE"
    echo '```'
    echo ""
    echo "## Preview Server Status"
    echo '```yaml'
    cat "$PREVIEW_STATUS_FILE"
    echo '```'
} > "$GUARDIAN_INPUT"

# The guardian prompt is prepended to the inputs
GUARDIAN_PAYLOAD="/tmp/guardian-payload.md"
{
    cat "$GUARDIAN_PROMPT"
    echo ""
    echo "---"
    echo ""
    cat "$GUARDIAN_INPUT"
} > "$GUARDIAN_PAYLOAD"

# Invoke the guardian via claude code subagent (non-interactive)
# We use the CLI to send the payload as a prompt and capture the response.
GUARDIAN_OUTPUT="/tmp/guardian-output.txt"

# Fallback invocation strategy: if `claude` CLI is available, use it;
# otherwise, print instructions for manual invocation.
if command -v claude &> /dev/null; then
    # Run guardian as a subagent with the payload file as prompt
    # The --no-interactive flag ensures it returns without human interaction.
    if ! claude --prompt "$GUARDIAN_PAYLOAD" --no-interactive > "$GUARDIAN_OUTPUT" 2>&1; then
        echo "WARNING: Guardian subagent exited with non-zero status. Inspecting output..." >&2
    fi
else
    # In environments without the claude CLI, we cannot auto-invoke.
    # We treat this as a parse failure (default HALT).
    echo "ERROR: 'claude' CLI not found. Cannot invoke guardian automatically." >&2
    echo "Payload written to: $GUARDIAN_PAYLOAD" >&2
    exit 2
fi

# ---------------------------------------------------------------------------
# 3. Parse guardian output
# ---------------------------------------------------------------------------

# Extract the top-level verdict
VERDICT=""
if grep -qE '^verdict:\s*(PASS|FAIL)' "$GUARDIAN_OUTPUT"; then
    VERDICT=$(grep -E '^verdict:\s*(PASS|FAIL)' "$GUARDIAN_OUTPUT" | head -n1 | sed -E 's/^verdict:\s*//' | tr -d '[:space:]')
else
    # Malformed output: default to HALT (treat as FAIL to trigger rollback)
    echo "WARNING: Guardian output malformed or missing verdict. Defaulting to HALT (FAIL)." >&2
    echo "--- Guardian output ---" >&2
    cat "$GUARDIAN_OUTPUT" >&2
    echo "--- End guardian output ---" >&2
    VERDICT="FAIL"
fi

# ---------------------------------------------------------------------------
# 4. Act on verdict
# ---------------------------------------------------------------------------

if [[ "$VERDICT" == "PASS" ]]; then
    echo "Guardian verdict: PASS"
    exit 0
elif [[ "$VERDICT" == "FAIL" ]]; then
    echo "Guardian verdict: FAIL"
    echo "Rolling back to HEAD~1 ..."
    git reset --hard HEAD~1
    echo "Rollback complete."
    exit 1
else
    # Should never happen because we default unknown to FAIL above,
    # but keep as defensive fallback.
    echo "WARNING: Unrecognized guardian verdict '${VERDICT}'. Defaulting to HALT (FAIL)." >&2
    echo "Rolling back to HEAD~1 ..."
    git reset --hard HEAD~1
    echo "Rollback complete."
    exit 1
fi
