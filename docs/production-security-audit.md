# Production security audit

The [current remediation report](production-remediation-report.md) describes the tested repository fixes and subsequent read-only Vercel inspection. The live observations below remain the initial audit evidence; no Production remediation was performed during preparation.

Checked on 5 December 2026, approximately 06:25-06:27 IST.

**Result: Fail. A critical authentication bypass is confirmed on the live deployment.** The local security fixes have not reached production.

Target: [harsha-siddhartha-portfolio.vercel.app](https://harsha-siddhartha-portfolio.vercel.app). The target was identified from the public GitHub repository's homepage metadata, not guessed. GitHub's latest successful Production deployment record points to commit [`719428b2eee4ff7aba1968f6e51ad6ee1881dbd8`](https://github.com/harshasiddhartha8927-op/Harsha_Siddhartha_Portfolio/commit/719428b2eee4ff7aba1968f6e51ad6ee1881dbd8), deployed on 1 December 2026. The observed response headers and asset version are consistent with that older implementation.

This check made low-volume requests, two empty login submissions without credentials, and one read-only session verification with a short-lived synthetic token using an already-public historical signing default. No real login credentials were used. No authenticated admin-data requests, portfolio writes, contact delivery, load tests, brute-force attempts, provider changes or deployments were performed. Response bodies containing data, secrets, and authentication tokens were not saved in the report.

## Critical: exposed historical signing secret is accepted

The live `/api/admin/session` endpoint returned HTTP **200**, `authenticated: true`, and recognized a synthetic identity for a 60-second token signed with the historical secret already committed in the repository. The default's fingerprint was checked locally before the request. The secret and token were kept in process memory and were not printed or saved.

This confirms that production still trusts the exposed signing value, whether through an explicit environment setting or the old fallback. The deployed `authHelper.ts` trusts any decoded username; it does not enforce the configured administrator identity and role. The deployed `api/admin/data.ts` uses this same authentication helper. Consequently, unauthorized access to portfolio administration is a direct risk; authenticated reads or writes were deliberately not exercised.

**Immediate remediation:** replace `SESSION_SECRET` in the Vercel Production environment with a new cryptographically random private value, then create a new Production deployment. Also retire or protect older deployment URLs that remain reachable with the exposed secret. Deploy the hardened authentication code that removes fallbacks, rejects the exposed secret, and validates the configured administrator identity, role, issuer, audience and token lifetime. Review Vercel activity/function logs and recent portfolio changes for unexpected access. Rotate the administrator password if the historical default was ever used; its live acceptance was not tested.

Changing a Vercel environment variable alone does not update an existing deployment. [Vercel documents that environment changes apply only to new deployments](https://vercel.com/docs/environment-variables). Existing JWTs remain usable against an old deployment as long as it retains the old signing value.

## Other findings

| Check | Result | Production evidence |
| --- | --- | --- |
| Hardened revision deployed | Fail | Latest public Production record is commit `719428b`, before the local hardening work. The production page loads `/assets/index-CRtJ8_7D.js`; the local hardened build has a different asset. |
| Content Security Policy | Fail | No `Content-Security-Policy` header on `/`, `/admin/login`, or the tested API responses. |
| Browser security headers | Fail | No `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, or `Cross-Origin-Opener-Policy` on the tested page responses. The prepared `vercel.json` headers are local only. |
| Admin/session caching policy | Fail | `/api/admin/data` and `/api/admin/session` returned `Cache-Control: public, max-age=0, must-revalidate` on anonymous responses, without an explicit private/no-store policy. Personalized API and admin responses should use the local hardened no-store policy. No cross-user cache disclosure was tested or claimed. |
| Login origin validation | Fail in deployed source | The deployed login handler has no Origin/Referer/Fetch Metadata checks. Empty requests with a foreign Origin or no Origin reached the credential rejection path and returned 401, rather than the hardened origin rejection. This observation alone is not a demonstrated browser CSRF exploit. |
| Login throttling | Fail in deployed source; live limit not stress-tested | Commit `719428b` has no server-side login rate limiter. Only two empty login requests were made. No burst or password guessing was performed. Deploy the shared limiter and verify its behavior safely in staging. |
| Utility routes | Needs correction | `/api/admin/authHelper` responds 500 instead of being excluded as a private helper. No source code was disclosed by that response. The local underscore-prefixed helper fixes need deployment. |
| Draft filtering and response allowlists | Fail in deployed source; no current draft exposure observed | The old public API does not apply the new publication filter/field allowlist. The current public response contained 3 projects and 5 services, with zero draft-status items and zero top-level credential-like field names. This observation does not guarantee future drafts would stay private on the old code. |
| Atlas roles and network restrictions | Fail on connected Atlas projects | The Atlas follow-up below confirms `0.0.0.0/0` access and a broadly privileged `atlasAdmin` user in both visible projects. The exact production-to-cluster binding remains unverified. |
| Atlas backups and production database target | Not verified | Cluster metadata does not expose backup subscription/snapshot status. The Vercel Production database target has not been read. Local Development credentials were not used to infer Production permissions or query a Production database. |
| Actual administrator cookie settings and stronger account protection | Not verified | No real administrator login was performed. Source review shows 24-hour stateless sessions on the older code. Provider MFA, credential strength, and active-session history require account access. |

## Checks that passed or showed no exposure

| Check | Result | Evidence and limits |
| --- | --- | --- |
| HTTP to HTTPS | Pass | HTTP `/` redirects with 308 to the HTTPS origin. |
| Certificate and modern TLS | Pass | Certificate chain and hostname verification succeeded. TLS 1.2 and TLS 1.3 handshakes succeeded. Certificate issuer: Google Trust Services; expiry: 29 January 2027. Older protocol rejection was not tested. |
| HSTS | Pass | HTTPS sends `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`. This does not independently verify preload-list enrollment. |
| Anonymous admin data access | Pass for a request without a forged token | GET `/api/admin/data` returned 401 with no portfolio data. This protection is defeated by the confirmed signing-secret issue above. |
| Anonymous session | Pass for a request without a forged token | GET `/api/admin/session` returned 401 and `authenticated: false`. |
| Cross-origin admin preflight | Pass for tested anonymous request | OPTIONS `/api/admin/data` returned 401 without permissive credentialed CORS headers. Wildcard CORS was seen on public assets and the public portfolio API, not on the tested admin API responses. Public wildcard CORS alone is not a credentialed admin data leak. |
| Common sensitive file paths | No exposure observed | `/.env`, `/.git/config`, and `/portfolio_db_fallback.json` returned the exact same HTML application shell as `/` (same SHA-256), not configuration or backup contents. HTTP 200 here is a SPA rewrite, not evidence of a leaked file. |
| Public client bundle | No indicators found | The referenced JavaScript bundle contained no tested private-key, embedded database credential, or selected provider-key indicators. No source-map reference was present; its `.map` URL returned 403. This was a limited indicator check, not proof that all secrets are absent. |

## Required next steps

1. Treat the production signing secret as exposed. Rotate it in Production and redeploy immediately; verify that a historical-default test token is rejected afterward. Protect or retire prior deployment URLs as well as the main alias. Consider temporary access protection while remediation is being prepared.
2. Review logs and portfolio change history for unauthorized activity. The check establishes vulnerability, not whether anyone previously exploited it.
3. Inspect the Vercel project's actual variables and runtime before deploying the full local hardening changes. Those changes require Node.js 24, exact `APP_ORIGIN=https://harsha-siddhartha-portfolio.vercel.app`, an appropriate Production MongoDB target and working shared-counter storage. Avoid publishing an unconfigured build.
4. Deploy the reviewed security changes and repeat the HTTPS/header/authentication checks. Validate image uploads, rate limits and email behavior in a controlled staging environment.
5. Complete the authenticated Vercel connection to verify hosting settings, active deployment access and the exact Production MongoDB target. MongoDB Atlas is now connected and its account-level findings are below. Backup/snapshot status still needs a supported metadata or dashboard check.

## Atlas follow-up after account connection

Read-only Atlas metadata checks on 5 December 2026 found these two clusters. No database documents were read, no credentials were created or changed, and no network rules, cluster settings or paid services were changed.

| Cluster | Project | State | Network access | Database roles | Production mapping |
| --- | --- | --- | --- | --- | --- |
| `Cluster011` | Project H | Active, Free tier, AWS Mumbai | Two access-list entries, including `0.0.0.0/0` | One database user: `atlasAdmin` on `admin`, no cluster scopes | Host matches the checkout's explicitly pinned Development target. Use by the live site is not yet confirmed. |
| `Cluster08` | Project 0 | Paused, Free tier, AWS Mumbai | Two access-list entries, including `0.0.0.0/0` | One database user: `atlasAdmin` on `admin`, no cluster scopes | Use by the live site is not confirmed; the cluster is currently paused. |

**High: unrestricted network source range.** Both project access lists contain `0.0.0.0/0`, allowing connections from any IPv4 address. Authentication is still required; this is not proof of anonymous database access. The wide range increases exposure to leaked credentials and password attacks. Restrict network sources to verified application egress ranges or a suitable private/static-egress architecture. Do not remove this entry blindly: first establish the hosting platform's actual outbound connectivity so legitimate traffic remains available. [MongoDB IP access-list guidance](https://www.mongodb.com/docs/atlas/security/ip-access-list/).

**High: database credentials are overprivileged for a portfolio application.** Each visible project's single database user has `atlasAdmin` and no cluster scopes. `atlasAdmin` grants administrative privileges across cluster databases. The portfolio backend should use a separate application user limited to read/write access on its intended database and scoped to its cluster, with administrative credentials kept separately. Confirm the application's actual database user before changing existing roles. [MongoDB guidance on database roles](https://learn.mongodb.com/learn/course/secure-mongodb-atlas-authn-and-authz/secure-mongodb-atlas-authn-and-authz/manage-database-user-roles-and-privileges).

**Environment separation remains unverified.** `Cluster011` is the only active cluster visible in this connection and is also the pinned Development cluster. No separate active Production cluster is visible here. This does not establish that Production shares Development: the live application could point elsewhere or use the older backend's fallback behavior. Read the Vercel Production target, or confirm the intended cluster, before making that determination.

**Backup status remains unverified.** The connector's cluster inspection returns tier, version, region and connection metadata, but no backup policy, subscription, snapshots or restore history. Free-tier status alone is insufficient to conclude that backups are absent: MongoDB's current documentation describes an optional Free-cluster backup subscription in private preview. Verify actual enrollment and recent successful snapshots, or a tested external backup/restore process. [MongoDB Free cluster backups](https://www.mongodb.com/docs/atlas/backup/cloud-backup/free-cluster-backup/).

Both projects returned no currently OPEN Atlas alerts. An empty alert list does not establish that secure alert configurations exist or that there has been no unauthorized activity. Free-cluster access-history and database-auditing features are limited; review available platform/application logs and restore procedures. [MongoDB Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/).

Some first metadata requests returned internal connector errors; sequential retries successfully retrieved both projects' access lists and database roles. This report uses only successful responses as evidence. The earlier production session-signing bypass remains the highest-priority unresolved finding.

## Evidence sources

- [Public repository metadata](https://api.github.com/repos/harshasiddhartha8927-op/Harsha_Siddhartha_Portfolio)
- [GitHub Production deployment records](https://api.github.com/repos/harshasiddhartha8927-op/Harsha_Siddhartha_Portfolio/deployments)
- [Production homepage](https://harsha-siddhartha-portfolio.vercel.app)
- Direct HTTP and verified TLS observations summarized above. Raw secret values and generated tokens are intentionally absent.
- [Local repository hardening audit](security-audit.md)
