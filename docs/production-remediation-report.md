# Production security remediation and release checklist

Prepared on 5 December 2026 for `Harsha_Siddhartha_Portfolio`, branch `codex/portfolio-security-guide`.

**Repository remediation is implemented and tested. Production release is blocked on the owner-approved prerequisites below. No deployment, production secret rotation, Atlas user/network change, production data write, or destructive database operation was performed.** The earlier live authentication finding must be treated as unresolved until rotation and a tested release are verified.

## Phase results

| Phase | Result | Evidence / boundary |
| --- | --- | --- |
| 1. Critical authentication | Implemented; targeted tests pass | No signing-secret fallback; exposed historical fingerprint rejected; mandatory bounded `exp`/`iat`; HS256 signature, expiry, issuer, audience, configured username and admin role checked. Historical-key tokens fail on every privileged API method. |
| 2. API security | Implemented; regression tests pass | Shared MongoDB counters, origin/referrer/Fetch Metadata validation, private/no-store responses, CSP/security headers, excluded utility files, publication/field/type allowlists, raster re-encoding, contact limits and safe delivery failures. |
| 3. MongoDB security | Code safeguards implemented; cloud remediation requires approval | Production cannot use the Development SRV host or its direct-node aliases, disable TLS verification, omit database authentication, or connect with `atlasAdmin`/cross-database/unreviewed custom roles. Atlas account settings were inspected read-only and left unchanged. |
| 4. Environment configuration | Schema/example/release gate complete; actual missing names identified | `.env.example` has placeholders only. Vercel metadata was read without decrypting secret values. The release gate checks Node.js 24 and required production configuration without network calls. |
| 5. Testing | Pass within stated scope | 103 tests pass. Frontend/backend TypeScript and production build pass. Dependency audit reports zero vulnerabilities. Secret/history/bundle checks and synthetic browser flow checks pass. Actual provider delivery and real production storage remain release checks. |
| 6. Deployment preparation | Prepared; no deployment | Tracked Vercel configuration gates the build on release configuration. Read-only storage and GET-only post-deployment verifiers are supplied. The owner must resolve the prerequisites and approve release. |
| 7. Final report | Complete | This report includes modified files, test coverage, cloud findings, manual actions, approval boundaries, deployment and post-release checks. |

## Confirmed fixes and behavior

Authentication uses `SESSION_SECRET` from the server environment only. The exposed historical signing value is rejected by SHA-256 fingerprint, without embedding or printing the value again. Tokens require valid HS256 signatures, a one-hour maximum lifetime, explicit integer `iat` and `exp`, expected issuer/audience, the configured administrator identity and `admin` role. Invalid, unsigned, expired, oversized, wrong-algorithm, future-issued, wrong-identity and wrong-role tokens are denied. Session cookies are host-only, HttpOnly, SameSite=Strict, Secure in Production, and expire after one hour; logout clears the cookie with matching attributes.

Admin reads and every mutation enforce server-side authentication before accessing data. Admin/login/logout/session responses, including denial, method and rate-limit errors, explicitly disable browser/CDN caching. Write APIs require a matching exact Origin or Referer, validate both when supplied, reject cross-site Fetch Metadata and navigation-mode submissions, and strictly parse bounded JSON objects. Proxy host headers cannot redefine the trusted production origin.

Login and contact counters use the same configured MongoDB database in `_security_rate_limits`. Login allows 5 requests per network and 30 across all networks per 15-minute fixed window. Contact allows 3 per network and 30 overall per 10-minute window. Keys use HMACs rather than raw IP addresses. Only Vercel's platform client-IP header is trusted when running on Vercel. Atomic increments share limits across instances; failures close the service with 503 and throttled requests receive Retry-After. Production verifies an already-approved TTL index and never creates an index during a request. Development may initialize its own index.

Public responses include published projects and services only, with explicit field and value-type allowlists, including nested technology/story/link data. Legacy services that predate the status field retain their historical public visibility by normalizing a missing status to `published`; explicit unknown/private/draft states remain hidden. Unsafe stored URLs are removed on read, and new unsafe links are rejected before writes. Existing immutable IDs and unrelated stored data remain preserved by section-scoped mutations.

Images require authenticated admin access. PNG, JPEG and WebP input is checked against its decoded format, canonical base64 and limits: 2 MiB input/output, 16 million pixels, 8192 pixels per side, and a 4 MiB overall JSON request. Sharp decodes and emits a new static WebP, stripping metadata and trailing payloads. SVG/GIF and malformed/disguised input are rejected. Images remain non-executable data in MongoDB; externally hosted media must use HTTPS or approved local paths. Large multi-image updates must fit the total request limit or use hosted URLs.

Contact delivery uses a server-only provider key, a configured Production sender, and the saved portfolio contact recipient. A visitor cannot choose the recipient or sender. Email/message lengths and header characters are checked; HTML is escaped. Honeypots are inert, shared counters limit abuse, outbound calls time out, and rejected/network-failed delivery never claims success or exposes provider details. `EMAIL_FROM` must use an owner-verified sender domain in Production; the Development-only onboarding sender is retained for local compatibility.

Vercel headers block inline/eval scripts, objects, framing, external fetch connections and unsafe base URLs while retaining the external images/fonts and inline styles needed by the existing design. Private helpers are underscore-prefixed and have no default handlers. Only six API entry files are deployable. No visual component, layout, animation, dashboard route, or portfolio asset was redesigned in this preparation.

## Tests executed and results

Executed using bundled Node.js **24.22.3**:

| Required check | Test evidence | Result |
| --- | --- | --- |
| Missing token | `auth.test.mjs`: guests on all privileged methods | Pass |
| Invalid JWT | Invalid/unsigned/oversized/wrong-algorithm cases | Pass |
| Expired JWT | Expired, missing exp/iat, excessive lifetime, future iat | Pass |
| Historical-secret JWT | Historical value read into memory only; all privileged methods denied; bad configuration rejected | Pass |
| Wrong administrator identity | Token for another account denied | Pass |
| Wrong administrator role | Visitor/missing role denied | Pass |
| Unauthorized admin access | GET/POST/PUT/PATCH/DELETE denied before database reads | Pass |
| Login rate limits | Network, account-wide, concurrent, expiry/recovery, failed storage | Pass with mocked atomic Mongo transport |
| Invalid Origin | Missing/opaque/foreign/mismatched Referer, spoofed host, Fetch Metadata | Pass |
| Admin no-store | Authenticated session, guest/invalid/method/origin/rate-limit responses | Pass |
| Public draft filtering | Draft/unknown states removed; legacy services retained; nested private fields/objects removed | Pass |
| Security headers/private utilities | CSP/header configuration, gated Vercel build, six entry files | Pass |
| Image uploads | Disguised text, SVG, wrong MIME, size/dimension rejection; valid PNG/JPEG/WebP and metadata removal | Pass |
| Contact/email | Trusted recipient/sender/reply-to, escaping, bounds, honeypot, throttling, missing config, provider rejection/network failure, legacy key alias | Pass with mocked email provider |
| Production database privileges | `atlasAdmin` and other-database roles rejected before data; intended readWrite role accepted and checked once per connection | Pass with mocked Mongo transport |
| Production rate-limit prerequisites | Existing TTL index accepted; missing index denies requests without schema changes | Pass with mocked Mongo transport |
| Release/read-only verification tools | Missing variables, Node version, public-prefix leakage, TLS/host separation, roles/content/index checks, deployment regressions | Pass |

`npm run test:server`: **103 passed, 0 failed, 0 skipped**. `npm run build`: **passed** frontend/API types and Vite production compilation. A separate build with synthetic server-secret canaries passed the bundle leakage scan. `npm audit --json`: **0 reported vulnerabilities** at review time. `npm run check:secrets -- --history --bundle`: **0 unreviewed findings**, with exactly two fingerprint-verified historical defaults acknowledged as revoked by the revised code. The scanner does not prove that no undiscovered secrets ever existed.

Browser verification used the production build on loopback, the configured production CSP, dummy administrator credentials, synthetic portfolio data, mocked MongoDB and mocked Resend. Guest redirect, successful login, dashboard rendering, logout, public rendering and a contact submission with success feedback were verified. Injected markup remained inert, with zero injected event-handler elements, zero unsafe links and no observed console errors. API CRUD tests cover projects, services, skills, About and Contact. No real email or live database write was performed. Actual Atlas persistence and provider delivery must be verified in an approved staging environment.

The build retains the existing large JavaScript chunk warning (about 889 kB before gzip). This is a performance limitation, not a failed security check.

## Vercel inspection and required configuration

Verified project: **harsha-siddhartha-portfolio**, team **pavani-resort** (`Harsha's projects`). Project ID: `prj_PimbYQaHFxKbmA5NgnxhZYPXAG1t`. Verified production domain: `harsha-siddhartha-portfolio.vercel.app`.

Vercel reports **Vite** and **Node.js 24.x**, so no runtime-version change is currently required. The latest READY Production deployment is `dpl_2axKJf3pH4cc34RccoC4gryQuaoR`, built from **main / 719428b2eee4ff7aba1968f6e51ad6ee1881dbd8**, before these repository fixes. Its URL is `harsha-siddhartha-portfolio-9gl4gt4ax-pavani-resort.vercel.app`. Project metadata reports SSO protection enabled with `all_except_custom_domains`; password protection is disabled. Those deployment controls are separate from application authentication and do not resolve the earlier public-alias finding.

The returned environment list contains exactly five Production names and reports zero hidden Production entries: `EMAIL_SERVICE_API_KEY`, `PORTFOLIO_EMAIL`, `SESSION_SECRET`, `ADMIN_PASSWORD_HASH`, and `ADMIN_USERNAME`. They are sensitive/write-only values; **none were decrypted or printed**. Build/install/root-directory overrides are not included in the available normalized project metadata; confirm those dashboard fields against tracked `vercel.json` before release.

| Name / setting | Required Production value or rule | Observed status / manual action |
| --- | --- | --- |
| Node.js | `24.x` | Already verified on Vercel and declared in package.json/.nvmrc |
| `NODE_ENV` | `production` | Confirm platform-provided value in the build/runtime; not a separate returned project variable |
| `PORTFOLIO_ENV` | `production` | Missing from returned Production list; add after approval |
| `APP_ORIGIN` | `https://harsha-siddhartha-portfolio.vercel.app`, no trailing slash | Missing; add after approval |
| `SESSION_SECRET` | New private cryptographically random value, at least 32 characters; prefer 64 random characters; different from Development/Preview | Present, value not read; rotate because of the confirmed earlier exposure, then rebuild |
| `ADMIN_USERNAME` | Intended Production administrator identity | Present, value not read; verify privately |
| `ADMIN_PASSWORD_HASH` | Valid bcrypt, cost 10–14; use cost 12 for a new strong password | Present, value not read; verify privately or rotate with approval; historical password is blocked |
| `MONGODB_URI` | TLS URI for an explicitly approved separate Production cluster and app user | Missing; no `DATABASE_URL` alias is returned either |
| `MONGODB_DATABASE` | Explicit approved application database, matching any URI path | Missing |
| `MONGODB_ALLOWED_HOSTS` | Exact approved Production SRV/seed hostnames, no URI, wildcard or credentials | Missing; Development and its node aliases are forbidden |
| Shared counters | `_security_rate_limits` in that same Production database | No extra Redis/counter URL is needed; pre-provision TTL and verify permissions |
| `EMAIL_SERVICE_API_KEY` | Private Resend key; `RESEND_API_KEY` remains an accepted alias | Primary key name is present, value not read |
| `EMAIL_FROM` | Address/display-name address on a domain verified with Resend | Missing; owner must supply a verified sender |
| Recipient | Saved Production portfolio `contact.email` | Must be confirmed during approved content preparation |
| `PORTFOLIO_EMAIL` | Legacy name, unused by the revised backend | Preserve existing value; do not delete automatically. Confirm recipient continuity privately. |
| `DEV_DNS_SERVERS` | Leave unset in Production | Development-only; Production ignores it |

No Production MongoDB target can currently be confirmed from the returned Vercel variables. The older deployed code reads `MONGODB_URI`/`DATABASE_URL` and contains a filesystem fallback; no embedded database URI was found in that source. Do not assume the current live data already resides in either connected Atlas cluster. The revised backend intentionally has no file/browser fallback.

## MongoDB inspection and required configuration

Fresh read-only metadata checks reconfirmed:

| Project / cluster | State | Network rule | Existing database user privileges |
| --- | --- | --- | --- |
| Project H / `Cluster011` | Active, Free tier, AWS Mumbai | Includes `0.0.0.0/0` | Sole user has `atlasAdmin` on `admin`, with no cluster scopes |
| Project 0 / `Cluster08` | Paused, Free tier, AWS Mumbai | Includes `0.0.0.0/0` | Sole user has `atlasAdmin` on `admin`, with no cluster scopes |

Development is explicitly pinned to **Cluster011 / portfolio_db** at `cluster011.qw22e2u.mongodb.net`. The Production cluster/database remains an owner decision. Cluster08 was not resumed or designated Production. No database documents were queried through Atlas and no account configuration was changed.

Required least-privilege application configuration:

1. Select or provision a **separate Production cluster** and an explicit application database. Keep Preview and Development credentials/data separate. Any provisioning, resume, cost, or content migration requires approval.
2. Create a dedicated application database user with **only `readWrite` on that application database**, scoped to the intended cluster. Keep administrator credentials separate. `authSource=admin` is an authentication namespace and is not the `atlasAdmin` role. Do not put `atlasAdmin`, `readWriteAnyDatabase`, or unrelated roles on the app user. Custom roles require a separate privilege review before changing the code's fail-closed policy.
3. Use the new credential privately in Vercel after approval. The Production backend checks effective roles once per new cached connection and rejects broad/cross-database credentials before serving data. This code guard does not modify or revoke existing Atlas users.
4. Establish and verify the hosting platform's real outbound networking. Prepare trusted egress IP/CIDR rules or an appropriate private/static-egress arrangement, retain an approved administrator access path, test the new path, and only then remove broad access. Do not replace `0.0.0.0/0` with a guessed serverless IP or make an unapproved paid networking change.
5. Provision the shared-counter collection/index after explicit approval. On the approved database only, the required index is `{ expiresAt: 1 }` with `{ expireAfterSeconds: 0 }`. Normal request counters are atomic document writes, not in-memory state. Production does not provision the index automatically.
6. Confirm backup enrollment, recent successful snapshots or a tested external backup, and restore procedures. The Atlas connector does not expose actual backup/snapshot status here. A Free tier alone does not prove backups are absent; optional backup availability depends on current Atlas features/account enrollment.

Approved provisioning example only; **not executed**, and not a command to overwrite portfolio content:

```javascript
// mongosh, after selecting and approving the exact Production target.
const productionDb = db.getSiblingDB("<approved-production-database>");
if (!productionDb.getCollectionNames().includes("_security_rate_limits")) {
  productionDb.createCollection("_security_rate_limits");
}
productionDb.getCollection("_security_rate_limits").createIndex(
  { expiresAt: 1 }, { expireAfterSeconds: 0 }
);
```

If an incompatible existing index exists, stop and review it; do not drop/rebuild indexes automatically. The application accepts an equivalent approved TTL index under any name.

## Content continuity and migration preparation

A local, ignored **published-public-content snapshot** was prepared from one public GET request: `scratch/remediation/production-public-content.json`. It contains **3 projects, 5 services, 12 skills**, plus allowed About/Contact fields. SHA-256: `72aea1c32c2da0595690a97d6ef5b5d5c46a167b36944bef6c30c79a08addd18`.

This is a review artifact, **not a complete database/private-admin backup** and not an automatically importable replacement for an existing database. It preserves the allowed existing item IDs. Before importing anything, compare current administrator content/drafts, confirm the intended contact recipient, take a full backup of any real target, and approve a migration plan. Stop if the target already contains `harsha_portfolio_data`; never overwrite it without a reviewed merge/restore plan. The expected singleton document is `_id: harsha_portfolio_data`, with `data`, an integer `revision`, `updatedAt`, and the correct `environment` marker. No content was imported or changed.

## Files modified or added for this preparation

| Files | Purpose |
| --- | --- |
| `api/admin/_authHelper.ts` | Mandatory JWT claims/lifetime and bounded token parsing; hardened session contract |
| `api/admin/_http.ts` | Validate both source headers and Fetch Metadata |
| `api/admin/_serverConfig.mjs`, `_serverConfig.d.mts` | Direct-node Development exclusion, authenticated TLS Production connection, role assertion, email settings, shared counter constant |
| `api/admin/_dbStore.ts` | Read-only Production role check before cached connection is used |
| `api/admin/_rateLimit.ts` | Shared collection policy; verify pre-provisioned Production TTL rather than changing schema |
| `api/send-email.ts` | Production sender configuration and safe provider/network failure handling |
| `src/data/portfolioData.ts` | Strict public value-type projection and unknown-state filtering with legacy service compatibility |
| `.env.example`, `.nvmrc`, `package.json`, `vercel.json` | Placeholder schema, Node pin, release/storage/deployment checks and gated Vercel build |
| `.github/workflows/security.yml` | Synthetic release configuration validation without placing actual secrets in CI |
| `scripts/lib/production-readiness.mjs`, `check-release.mjs`, `check-production-storage.mjs` | Configuration-only and read-only storage checks |
| `scripts/lib/deployment-verification.mjs`, `verify-deployment.mjs` | GET-only post-release checks; optional in-memory historical-key verification |
| `tests/auth.test.mjs`, `releaseReadiness.test.mjs`, `productionStorage.test.mjs`, `productionRateLimit.test.mjs`, `deploymentVerification.test.mjs` | New targeted regressions |
| `tests/backend.test.mjs`, `tests/security.test.mjs` | Extended publication, image, origin, cache, concurrency and email coverage |
| `README.md`, `docs/environments.md`, audit/report documents | Current prerequisites and release instructions |

Existing hardened route guards, mutation validation, `_media.ts`, `mediaPolicy.ts`, frontend forms, secret scanner, ignored secret-file rules and prior dependency patches were reviewed/verified. Earlier working-tree changes, existing portfolio media/design and administrative workflows were preserved. No commit, push, merge or deployment was performed, so existing automatic Git deployments were not triggered.

## Exact manual actions and approvals

| Action | Required approval / execution |
| --- | --- |
| Rotate the exposed Production `SESSION_SECRET`; optionally rotate the administrator password and other credentials based on exposure review | Owner approval and private secret entry. Generate a new strong random value using a trusted generator/password manager; never paste it into chat, source, a command argument, or a shared log. Do not reuse Development. The password hash helper uses hidden plaintext input; perform real credential generation privately. |
| Add the six missing Production environment names listed above; confirm existing values privately | Owner approval. Use [the verified project's environment settings](https://vercel.com/pavani-resort/harsha-siddhartha-portfolio/settings/environment-variables). Preserve unrelated variables and scope new values to Production. |
| Select/provision/resume a Production cluster; create or change an app user and network rules | Explicit owner approval; review costs, connectivity and least privilege first. No existing user, rule or cluster was changed here. |
| Create the counter collection/TTL, import/migrate content, or update a recipient/environment marker | Explicit approval of the selected target and proposed changes; backup first; no destructive or overwrite operations by default. |
| Review incident/activity logs and prior portfolio changes | Read-only review; a confirmed vulnerability does not prove prior exploitation. Do not share raw credentials or sensitive log data. |
| Protect/retire old vulnerable deployment URLs and choose a safe rollback artifact | Owner approval for protection/deletion/traffic changes. Verify current access controls; never promote an older artifact retaining the exposed key as a rollback. |
| Commit/push/merge reviewed changes or create/promote a deployment | Owner approval. Git pushes may trigger Vercel deployments, so do not push until approved. |

## Deployment instructions — execute only after approval

1. In the verified Vercel project, review Node.js 24, Vite, the intended Git repository/root, `dist`, and tracked `vercel.json`. The tracked build command is `npm run check:release && npm run build`; install uses `npm ci`. Confirm any dashboard overrides before changing them.
2. Privately complete Production variables, choose a separate database, configure an approved app user/network path, provision counters, and approve/verify content and email sender/recipient continuity. Do not pull write-only Production Secrets into the repository or overwrite local `.env`.
3. With approved variables supplied securely to a Node.js 24 process, run `npm run check:release`. It does not load local env files, connect to MongoDB, or send email. Then run `npm run check:production:storage`. That command performs role/metadata/index **reads only** and does not create or change storage. It will fail if broad roles, missing portfolio/recipient, a wrong environment marker, or a missing TTL are found. These real Production checks were not run here because an approved Production target/credential is absent.
4. Run `npm ci`, `npm run test:server`, `npm run build`, `npm run check:secrets -- --history --bundle`, and `npm audit --audit-level=moderate` in the reviewed checkout on Node.js 24. Keep actual Secrets out of CI output. The existing CI workflow uses synthetic canaries and does not deploy.
5. Prepare an isolated staging/preview environment with its exact origin, separate credentials/database, TLS, counter index and synthetic content. Verify successful and failed admin operations, projects/services/image CRUD, concurrency limits and controlled email delivery there. This is where real persistence and actual provider delivery must be demonstrated before release.
6. After owner approval, release the reviewed commit through the existing Vercel Git pipeline, or stage a Production-target build without assigning the live domain, test it, and promote only that tested artifact. A staged Production-target build can still reach Production resources; do not exercise data-changing staging tests against it. A platform-protected staging URL must be tested through an approved account; do not disable protection or create bypass secrets without approval.
7. Verify the new deployment's commit, Node.js version and final effective configuration. Updating Vercel variables alone does not update existing deployments; rebuild is required. Recheck older accessible URLs as well as the main alias. No deployment command was run during this preparation.

## Post-deployment verification

After approval and publication, run:

```text
npm run verify:deployment -- https://harsha-siddhartha-portfolio.vercel.app --historical-default
```

This makes a small number of GET requests only. It checks HTTPS success, page headers, admin no-store caching, guest denial, private utility 404s, public publication status, and rejection of a temporary token signed in memory with the reviewed historical default. It never submits login guesses, accesses authenticated portfolio data, writes content, sends mail, or prints tokens/response bodies. Full repository history is required for the optional historical-default test. Do not run it repeatedly as a load test. Exit code 0 means these bounded checks passed, not that every production control is proven secure.

Also verify manually using the legitimate administrator and approved test content:

- The valid admin can sign in, view existing projects/services/About/Contact, and log out. Confirm Secure/HttpOnly/SameSite/host-only cookie attributes in browser developer tools.
- Verify approved test changes and image uploads persist and are reflected in public reads; drafts stay private and failures preserve forms. Use staging for destructive/boundary tests and temporary creates/deletes, not arbitrary Production CRUD.
- Confirm controlled email delivery arrives at the intended recipient, with the correct sender/reply-to and no false success on failure. A unit/mock success is not proof of provider/DNS delivery.
- Verify rate limits across distinct instances in staging, Retry-After, recovery and no-store error responses. Confirm the Production counter index and expected database role using the read-only storage checker.
- Review runtime errors, authentication failures and unexpected portfolio revisions; verify backups/restore procedures. Keep sensitive logs private.

## Remaining risks and verification limits

The earlier Production authentication bypass is not fixed merely by changing this checkout. Rotation, approved publication and live checks are still required. Missing Production target/sender variables, overprivileged Atlas users and wide network rules are unresolved cloud prerequisites. Secret values, actual Production MongoDB connectivity/persistence, email domain verification/delivery, backup enrollment, detailed build overrides and incident history were not privately inspected or changed.

JWT sessions remain stateless: logout clears the browser cookie, but a copied valid token survives until the one-hour expiry unless the signing secret is rotated. MFA and server-side session revocation are not implemented in this minimal remediation. Fixed windows allow boundary bursts and can temporarily limit legitimate users sharing a network. External media/fonts remain dependencies, and inline styles remain allowed for the existing React/motion design; inline scripts/eval remain blocked. Database role checks deliberately reject unreviewed custom roles. Secret scans and npm advisories are useful gates, not proof of the absence of all vulnerabilities.

## Primary references

- [Vercel environment changes apply to new deployments](https://vercel.com/docs/environment-variables)
- [Vercel Node.js versions and package overrides](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
- [Vercel private utility-file exclusions](https://vercel.com/docs/functions/configuring-functions/advanced-configuration)
- [Resend email API](https://resend.com/docs/api-reference/emails/send-email)
- [MongoDB network access lists](https://www.mongodb.com/docs/atlas/security/ip-access-list/)
- [MongoDB database roles](https://www.mongodb.com/docs/atlas/security-add-mongodb-users/)
- [MongoDB Free cluster backups](https://www.mongodb.com/docs/atlas/backup/cloud-backup/free-cluster-backup/)
