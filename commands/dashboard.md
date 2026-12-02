---
description: Start the live Gift Search dashboard on localhost and open it in your browser
argument-hint: "[--demo] [--port PORT]"
allowed-tools: Bash
---

Start the Gift Search dashboard server. Arguments: `$ARGUMENTS`

1. Pick the port: the value after `--port` in the arguments, otherwise 8000.
2. Check whether it is already running: `curl -fsS -o /dev/null http://127.0.0.1:<port>/`.
   If it responds, skip to step 4.
3. Otherwise start it in the background with the Bash tool (`run_in_background: true`):

   ```sh
   "${CLAUDE_PLUGIN_ROOT}/runme.sh" --no-open $ARGUMENTS
   ```

   Then wait about 3 seconds and run the same `curl` check. If it still fails, read the
   background output and report the error. The usual causes are Node.js older than 22.20
   or a port already used by something else.
4. Open it in the default browser (`open` on macOS, `xdg-open` on Linux, `start` on Windows)
   and reply with the clickable URL, for example http://127.0.0.1:8000.
   Mention that `--demo` runs the sample dashboard without a live search, that the live
   search uses the signed-in Claude Code CLI, and how to stop it (Ctrl+C in a terminal,
   or stop the background task).

Do not run a search yourself. For a search from chat, use `/gift-search:gift-search`.
