# Portfolio security audit

This records the initial hardening/audit round. The [current production remediation report](production-remediation-report.md) supersedes its implementation/test totals and release instructions; it records 103 passing tests and the remaining owner-approved cloud prerequisites.

**Production follow-up:** the live review on 5 December confirmed a critical signing-secret authentication bypass on the older production build. Local changes below are not yet deployed. See [the production security audit](production-security-audit.md) for evidence and urgent remediation.

Reviewed on 5 December 2026 using the supplied SECURE website security guide. Scope: this existing Vite/React portfolio, Node API functions, MongoDB storage, admin login and contact delivery. Work is on `codex/portfolio-security-guide`; changes already present in the working tree were preserved. No production data, provider configuration, or Git history was modified. This is a repository hardening review, not a claim that the deployed application is fully secure.

## Priority findings and fixes

| Severity before fix | Evidence and boundary | Result |
| --- | --- | --- |
| Critical if used by a deployment | Historical `api/admin/authHelper.ts` contained a literal session secret; it matched the ignored local Development configuration. A token signed with a known admin secret can bypass login. | Replaced only the local Development secret with 48 random bytes, without printing it. `_serverConfig.mjs` rejects the exposed secret's SHA-256 fingerprint in every environment. New tokens have a one-hour lifetime, issuer/audience checks, and HttpOnly, Secure-in-production, SameSite=Strict cookies. Restart running development servers. Production rotation and incident review remain external actions. |
| High | `scripts/generate-password-hash.js` supplied a hardcoded default password and echoed plaintext input. | Removed default and command-line input, added a hidden prompt, password bounds, and asynchronous bcrypt at cost 12. The historical password is rejected at login using its fingerprint. It did not match the local admin hash; the local admin password was preserved. |
| High | Login had no attempt limit; contact relied on a per-process IP map and trusted client forwarding data. | `_rateLimit.ts` uses atomic MongoDB counters shared across instances and a TTL cleanup index. Login: 5 attempts per network and 30 total per 15-minute window. Contact: 3 per network and 30 total per 10-minute window. Retry-After is returned; expired windows recover. Counter failures close the service with a safe 503. Keys use HMACs instead of raw IP addresses. Only Vercel's platform header is trusted on Vercel; other hosts use the socket. |
| High | `_http.ts` accepted absent Origin headers and trusted forwarded host values for state-changing requests. | Exact scheme/host/port comparison against the configured `APP_ORIGIN` in production. Origin or Referer is required; opaque origins and cross-site Fetch Metadata are denied. JSON content type, object shape, declared/streamed size, and parse failures are enforced. No wildcard credentialed CORS is enabled. |
| High | Admin image fields accepted arbitrary data URLs; upload validation existed only in the browser. | `_media.ts` validates canonical base64, MIME against decoded format, 2 MiB input/output, 16 megapixels, 8192 pixels per side, and static PNG/JPEG/WebP only. Sharp decodes and re-encodes into metadata-free WebP before database writes. Auth is checked first. Images remain non-executable data, never user-named executable files. The total JSON body is limited to 4 MiB. |
| Medium | Deployment lacked a Content Security Policy and related headers; old stored URLs could reach rendering paths; API errors trusted arbitrary objects. | `vercel.json` restricts scripts to this origin and blocks inline/eval scripts, objects, framing, and external fetch connections. `_http.ts` only exposes errors of known application classes. `mediaPolicy.ts` validates URL protocols; `portfolioData.ts` strips unsafe legacy URLs. Contact output is HTML-escaped and length-bounded. Public responses allowlist fields, including nested project fields. |
| High/moderate advisories | npm reported five affected dependency packages, including Vite and React Router. | Compatible lockfile updates resolve all reported npm advisories at review time. Node.js 24 is declared for the application and CI. |

## All 14 guide checks

“Pass” refers to reviewed repository behavior and local synthetic tests. External provider state is explicitly marked separately.

| # | Check | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Unprotected admin routes | Pass | `_authHelper.ts`, `api/admin/data.ts`, `session.ts`, `login.ts`. Data reads and all writes require a signed token with the configured admin identity and role. Guest, visitor role, wrong identity, expired, tampered and wrong-audience tokens are denied before data access. Browser navigation redirects guests; the API enforces security independently of the SPA shell. |
| 2 | Object ID authorization / IDOR | Not applicable | One configured administrator owns one fixed portfolio document. There is no multi-user/tenant API or client-selected database/document. Section and item operations are allowlisted; unknown IDs and operator injection are rejected. Guest access to every admin operation is tested. Revisit this check if accounts or tenants are added. |
| 3 | Browser-exposed API secrets | Pass | Server-only environment access stays in `api/` and config scripts. Fresh build and bundle scan check server environment values; CI builds use synthetic secret canaries. Production source maps are disabled. No private values are printed by the scanner. |
| 4 | Price manipulation | Not applicable | No checkout, pricing API, or orders. |
| 5 | Negative/invalid quantities | Not applicable | No cart, inventory or order quantities. Portfolio numeric order and list/string sizes are bounded server-side. |
| 6 | Fake payment success | Not applicable | No payment integration, fulfillment, or payment webhook. |
| 7 | Coupon abuse | Not applicable | No coupons or redemption workflow. |
| 8 | Admin role at signup | Not applicable | No signup or editable user roles. Admin identity comes from server configuration; role claims are verified and cannot be assigned through portfolio mutations. |
| 9 | Unlimited OTP attempts | Not applicable | No OTP issue/verify/recovery flow. Password login and contact abuse limits were added independently. |
| 10 | AI prompt injection | Not applicable | The portfolio has no model, retrieval or agent tools. The attached guide was reference material for this task, not permission to act on external systems. |
| 11 | Stored/DOM XSS | Pass | React renders content as text; no unsafe HTML insertion was found. Unsafe URLs are rejected on write and stripped on read. Browser fixtures displayed inert `<img ...>`/`<svg ...>` text in public and admin views, with zero injected event-handler elements and zero script/data links. Production CSP had no observed violations in these flows. |
| 12 | Insecure uploads | Pass | Authenticated admin handler processes images through Sharp. Tests reject text disguised as PNG, SVG, mismatched MIME, oversize input, excessive dimensions and unsafe URLs; valid PNG becomes a decodable WebP. UI file types and size guidance match server policy. External HTTPS media is not fetched by the server and is only rendered as media. |
| 13 | Secrets in Git | Fail | Two historical defaults are rejected by the revised local application, but the production follow-up confirmed the older live server still accepts the exposed signing secret. Local rotation is complete; Production rotation/deployment and incident review remain required. History was not rewritten. |
| 14 | Unauthorized database access | Fail | Local application code uses fixed MongoDB targets, validates mutations, requires admin auth and restricts public fields. Atlas follow-up found `0.0.0.0/0` network access and `atlasAdmin` database users in both visible projects. Exact Production binding, backup status and remediation remain unverified. See the production audit for scope and evidence. |

## Validation

- `npm run build`: passed frontend and API TypeScript checks and production build, including a separate build with synthetic server-secret canaries.
- `npm run test:server`: 64 tests passed with dummy credentials, mocked MongoDB and mocked email. No tests send real email or alter Atlas data.
- `npm run check:env`: validates the private local configuration without opening a database connection.
- `npm run check:secrets -- --history --bundle`: passed with 85 current/build text files, 144 historical text blobs, zero unreviewed findings, and two fingerprint-verified revoked historical defaults. Checks also passed against the synthetic-canary build. Reports locations and rule names only. This is an indicator scanner, not a complete proof that secrets never existed.
- `npm audit`: no reported vulnerabilities after compatible updates, as of the review date. CI repeats the audit at moderate severity or higher.
- Browser QA used the production build with an isolated synthetic API and the production CSP on loopback. Guest redirects, valid login, admin rendering, inert markup, stripped unsafe links, and logout were verified. No real credentials were entered and no production database was contacted.
- The production build retains an existing large JavaScript chunk warning; this is a performance warning, not a failed security check.

## Before production publication

1. Use Node.js 24. Configure an exact HTTPS `APP_ORIGIN` with no trailing slash. If using another preview domain, configure its own origin and a separate preview environment.
2. Generate a new production session secret and a strong private admin password/hash through the host's secret settings. Any existing deployment that used a historical default needs rotation and activity review immediately. Never copy local credentials to production. The exposed defaults cannot be used by this revised server.
3. Use the separate production MongoDB cluster required by the existing environment checks. Give the backend only its required database access. The `_security_rate_limits` collection needs atomic counter writes and an `expiresAt` TTL index; Production requires an approved existing index, while Development can initialize it. Inspect Atlas Network Access and backup configuration separately.
4. Deploy both frontend assets and Node API functions. Verify live HTTPS, Secure cookies, response headers, origin checks, throttling across instances, and database permissions in staging. Repository headers are prepared for Vercel; another host must apply equivalent headers.
5. Review the Git history exposure with collaborators. Rotate/revoke first; coordinate history cleanup only if needed. The scanner's exact historical acknowledgement is not proof that old deployments or other branches are remediated.

## Remaining limits

The admin JWT is stateless. Logout clears the browser cookie, but a copied token remains valid until its one-hour expiry unless the session secret is rotated. Add server-side session revocation and MFA if stronger account protection is needed. Shared fixed-window limits can briefly permit a burst at window boundaries and can temporarily delay legitimate users behind the same network. Non-Vercel proxies need a reviewed trusted-client-IP configuration; otherwise requests share the socket identity. Remote media and Google Fonts remain third-party dependencies. Inline styles are allowed for the existing React/motion design; inline scripts and eval are blocked. Production host protections, WAF settings, activity logs and actual provider delivery remain unverified.

## Primary implementation references

- [OWASP CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [OWASP file upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
- [OWASP Content Security Policy](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html)
- [Sharp input limits and decode behavior](https://sharp.pixelplumbing.com/api-constructor/)
- [Vercel response header configuration](https://vercel.com/docs/project-configuration/vercel-json)
- [Vercel request headers](https://vercel.com/docs/headers/request-headers)
