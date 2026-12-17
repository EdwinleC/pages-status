# Pages Status

A password-unlocked dashboard that automatically discovers this account’s public GitHub Pages sites, including itself once Pages is enabled. No private repositories or plaintext credentials are published.

GitHub Actions checks twice an hour and on pushes to main or manual dispatch. New Pages sites need no config change. Newly enabled sites may be listed before their first deployment succeeds. Failed homepage checks are retried once; redirects are flagged but not followed. If repository discovery fails, the run stops and the previous snapshot stays live.

To run locally: `python3 -m unittest -v`, then `python3 monitor.py` and `python3 -m http.server 8000 -d _site`. The standard library is sufficient.

## Login deployment

Configure repository Actions secrets `PAGES_LOGIN_USERNAME` and `PAGES_LOGIN_PASSWORD` in Settings → Secrets and variables → Actions. Use an independently generated random password of at least 20 characters; do not reuse another password. Never put these values in source, workflow literals, or a committed environment file.

The workflow generates a snapshot, encrypts the HTML and JSON together using AES-256-GCM with a fresh salt and nonce and a 600,000-iteration PBKDF2-SHA256 key derived from the credentials. Only the sign-in page, its script and encrypted snapshot are uploaded. Missing credentials fail the deployment; the previous deployment remains live. Sign-in decrypts in the browser only. Reloading or signing out locks the dashboard again. The source repository, monitored sites and public GoatCounter aggregates remain public; this is client-side encryption, not a server-authenticated private service. Offline password guessing is possible, so use a strong random password. Previous public deployments cannot be made retroactively private. Rotate credentials via Actions secrets and re-run the workflow.

Local protected preview: first run the normal snapshot generator, set the two environment variables locally (do not commit them), run `node --test test_protect.mjs test_login.mjs`, then `node protect.mjs` and serve `_protected` through localhost. Remove the generated `_protected` directory before building again. Production requires HTTPS.

Publishing source: Settings → Pages → GitHub Actions. Scheduled runs can be delayed or paused by GitHub.

## Visit counts

The enrolled sites report a single path per site to GoatCounter. Public readers see only aggregate recorded visits since installation. The GoatCounter dashboard stays private. New sites are discovered automatically for status; analytics requires adding the snippet and registering its repo in `TRACKED`. The HTTP probes do not execute the tracking script. Browser blockers can prevent counting, and recorded visits are not lifetime-unique people.

The generator and dashboard use an explicit range starting 11 December 2026 and ending tomorrow (UTC) so the current day is included. The browser reads these public aggregates directly, independently of scheduled deployments. If an endpoint returns an error or unknown path, the page keeps the last published count, or shows Unavailable if none was published. A successful response with zero is shown as zero.
