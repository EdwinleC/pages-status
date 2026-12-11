# Pages Status

A public dashboard that automatically discovers this account’s public GitHub Pages sites, including itself once Pages is enabled. No private repositories, credentials, or page contents are published.

GitHub Actions checks twice an hour and on pushes to main or manual dispatch. New Pages sites need no config change. Newly enabled sites may be listed before their first deployment succeeds. Failed homepage checks are retried once; redirects are flagged but not followed. If repository discovery fails, the run stops and the previous snapshot stays live.

To run locally: `python3 -m unittest -v`, then `python3 monitor.py` and `python3 -m http.server 8000 -d _site`. The standard library is sufficient.

Publishing source: Settings → Pages → GitHub Actions. Scheduled runs can be delayed or paused by GitHub.

## Visit counts

The enrolled sites report a single path per site to GoatCounter. Public readers see only aggregate recorded visits since installation. The GoatCounter dashboard stays private. New sites are discovered automatically for status; analytics requires adding the snippet and registering its repo in `TRACKED`. The HTTP probes do not execute the tracking script. Browser blockers can prevent counting, and recorded visits are not lifetime-unique people.

The generator and dashboard use an explicit range starting 11 December 2026 and ending tomorrow (UTC) so the current day is included. The browser reads these public aggregates directly, independently of scheduled deployments. If an endpoint returns an error or unknown path, the page keeps the last published count, or shows Unavailable if none was published. A successful response with zero is shown as zero.
