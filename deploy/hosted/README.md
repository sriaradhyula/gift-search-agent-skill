# Hosting Gift Search

The hosted app runs the sample scenarios in the browser. **Multi-agent Collaboration** animates the handoffs and **Research memory** shows how the next turn uses the reviewer’s feedback. A managed worker can provide live search to signed-in users.

## Deploy the demo app

1. Set `GIFT_HOSTED_IMAGE` to the approved registry path and version. Build and publish the demo image from the repository root.

   ```sh
   docker buildx build -f deploy/hosted/Dockerfile --platform linux/amd64,linux/arm64 -t "$GIFT_HOSTED_IMAGE" --push .
   ```

2. Add the Deployment and ClusterIP Service from [workload.yaml](workload.yaml) to the host’s GitOps configuration. Set the image to the published digest and reference the existing host gateway signing key. If the gateway uses a custom issuer, set the same `AGENTIC_APP_TOKEN_ISSUER` on the runtime.
3. Add the package and installation from [registration.json](registration.json) to the host’s Agentic Apps configuration. Keep the runtime origin on the private ClusterIP Service.

The iframe uses `/apps/gift-search` as its canonical browser URL. The host forwards the path suffix to the runtime and signs an app-scoped token. The runtime checks the token and the `gift-search:read` scope before serving the allowlisted site files. Its only unauthenticated route is `/healthz` for probes.

## Link to a demo

After deployment, open `/apps/gift-search?demo=chocolate` on your hosted instance while signed in. The link selects **Chocolate under $55**. Select **Start demo** to start playback. Use **Copy link** to share the current selection.

The supported IDs are `white-elephant`, `chocolate`, `coffee`, `outdoors`, and `creative`. The same query links work in the standalone site and local dashboard. Links contain the sample scenario ID. Saved live runs are stored by the user’s local server.

## Pair a private live test worker

Run Gift Search with Claude Code in a private test pod and sign in inside the pod. Run [worker-relay.js](worker-relay.js) in that pod alongside the loopback dashboard. The relay reads a dedicated 32-byte hex-encoded token from `GIFT_HOSTED_RELAY_TOKEN_FILE`, and defaults to port `18001`. Use a private Service and restrict inbound access to the hosted runtime pod.

Set `GIFT_HOSTED_LIVE_WORKER` to the relay's private HTTP origin and `GIFT_HOSTED_BROWSER_ORIGIN` to the host origin. Supply `GIFT_HOSTED_LIVE_TOKEN` from the deployment secret store and `GIFT_HOSTED_LIVE_SUBJECT` with the account's stable subject. Keep the relay token and Claude credentials in the test environment. The runtime verifies the hosted app token and matches its subject on every live API request. Other signed-in visitors can run the sample scenarios.

## Run a managed Claude Code worker

Install the server dependencies with `npm ci`. Configure the worker with the following environment variables.

| Variable | Value |
| --- | --- |
| `GIFT_CLAUDE_LITELLM_BASE_URL` | Private LiteLLM gateway origin |
| `GIFT_CLAUDE_LITELLM_MODEL` | Claude model alias backed by Bedrock |
| `GIFT_CLAUDE_LITELLM_TOKEN` | Dedicated, budgeted virtual key supplied from the secret store |
| `GIFT_CLAUDE_SESSION_BUDGET_USD` | Claude Code's estimated model-spend limit for each ACP session. Set `1` for shared hosted live search. |
| `GIFT_AGENTCORE_WEB_SEARCH_REGION` | AWS Region of the AgentCore endpoint |
| `GIFT_AGENTCORE_WEB_SEARCH_ENDPOINT` | Explicit HTTPS origin of the AgentCore interface VPC endpoint or `https://bedrock-agentcore.<region>.amazonaws.com`. There is no automatic fallback between endpoints. |
| `GIFT_HOSTED_LIVE_SUBJECT` | Existing paired account subject, retained for its history and paired-mode fallback |
| `GIFT_HOSTED_ADMIN_EMAIL` | One email address on the hosted runtime only. Leave unset to disable the leaderboard. The signed email and paired subject must both match. |
| `GIFT_HOSTED_ALLOW_ALL_USERS` | Set to `1` on the worker and runtime to enable live search for signed-in users with the app scopes |
| `GIFT_HISTORY_DIR` | Writable history directory, such as `/var/lib/gift-search/runs` |
| `GIFT_SESSION_DIR` | Writable scratch directory on a pod-local volume, such as `/tmp/gift-search-sessions` |

Give the worker an AWS workload identity with `bedrock-agentcore:InvokeWebSearch` permission on `arn:aws:bedrock-agentcore:<region>:aws:tool/web-search.v1`. The configured endpoint carries text searches from the server. Exact retailer pages still use the server's public HTTPS fetcher, and optional SerpApi Google Shopping results still count as leads. The LiteLLM virtual key budget covers model calls. AgentCore search has separate AWS billing.

With Claude Code through LiteLLM, each research turn opens separate sessions for the planner, each scout, and the reviewer. Lookup replies stay in the requesting role's session and include only new evidence. The session budget covers the role's initial prompt and its follow-ups together. Sessions close when the role finishes, fails, times out, or is stopped. A new turn or a resumed search starts fresh sessions.

Returning to the app opens the active search or the most recently updated saved search. **New search** opens a fresh form (`?new=1`), and **Load past search** opens the selected record. An explicit bookmark takes precedence over automatic restoration.

Bookmark the page once a live search starts. The URL includes only an opaque `runId` for the search. Opening it reads the latest saved state for the signed-in account, including continued turns, without starting another search. In an iframe, the host must support the query navigation bridge to update the outer address bar. A missing or wiped run and a run owned by another account return the same not-found response.

The runtime derives the account key from the verified token's subject and sends it through the authenticated private relay. **Past searches** shows the signed-in account’s saved runs. **Wipe session** removes that account’s runs, research memory, and leftover scratch files, and clears the active tab. Wait for that account’s active search or chat reply to finish first. Claude subprocesses use a fresh scratch home, which is removed with the workspace when the request ends. Downloads, shared copies, backups, and records held by model or search providers have their own retention.

**Leaderboard** reads each environment’s retained runs on open or refresh. Only the configured email and paired subject together can view it. The authenticated relay carries the runtime’s decision and the worker independently checks the account. Changing the email alone cannot transfer access.

- One row per account, sorted by saved searches then verified gifts. Each saved run counts once, including unfinished runs. Resuming replaces partial attempts in the same record. Wiped runs no longer count.
- Failed searches, stops and completed searches without gifts are distinct. Individual scout failures, failed AgentCore web searches, failed retailer requests and unavailable reviewers can include retries within successful runs. No-lead skips are excluded.
- The runtime takes the display name from the signed token during search. The worker stores it in an owner-only file beside the account’s history and removes it on session wipe. Missing names show as “Unknown user”. Existing accounts can be populated once from a trusted directory with `saveDisplayName(account, name, { onlyIfMissing: true })`.
- The owner endpoint returns display names, counts and refresh time only. It excludes search text, gift details, URLs, chat, email addresses and account IDs.

Roll out the shared worker before the runtime. Keep one worker replica on the history volume and retain the legacy subject so any unscoped runs can migrate to their original owner. To return to paired mode, remove `GIFT_HOSTED_ALLOW_ALL_USERS` from both deployments.

Keep `GIFT_HOSTED_NAMESPACE` consistent on the runtime, relay and engine. It selects the account history subdirectory and private header prefix. It defaults to `hosted`. Use the original directory name when upgrading an existing installation.

For [optional tracing and feedback](../../docs/local-options.md#optional-langfuse-tracing), supply the variables only to the engine. Register the scoped POST action for `/api/feedback`. The engine resolves the completed attempt in the authenticated account's history. The client sends only its run ID, version and a boolean.
