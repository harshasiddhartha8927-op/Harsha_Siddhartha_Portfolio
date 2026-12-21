# Environment and portfolio synchronization report

## Result

Development is configured for Cluster011 (`cluster011.qw22e2u.mongodb.net`) and `portfolio_db`. Admin and public endpoints use the same `portfolio` collection and `harsha_portfolio_data` document. The database and collection are created on the first successful admin write, without sample seeding. The Development DNS fix is now part of normal startup configuration. Native SRV/TXT queries, regular backend connection/CRUD checks and the running Vite server's authenticated HTTP CRUD all pass without temporary wrappers. All new test items were removed; original portfolio content was preserved.

Production configuration uses hosting environment variables only, requires an explicit database and allowed cluster host, and rejects the Development cluster. No Production database, credentials, or deployment were created. See [environment setup and hosting variables](environments.md).

## Root causes corrected

- Missing/unavailable MongoDB silently fell back to a JSON file and returned apparent save success. The backend now fails safely and requires an acknowledged MongoDB write.
- Browser storage and hardcoded initial data could restore stale content. Public data now comes from the backend, with loading/empty/error states, revision ETags, cross-tab notifications, focus refresh and 10-second polling.
- Admin forms cleared or navigated before saving completed. They now await the confirmed response, retain drafts on failure, and show errors.
- Whole-dataset writes could overwrite changes in other sections. Validated commands apply to the latest database state with revision checks and section-specific updates.
- Public data could include drafts. Public reads now filter unpublished projects and services.
- Authentication had fallback credentials/secrets and insufficient role checks. Admin operations now require configured authentication and a verified admin identity. Writes also check request origin.
- Helper files under `api/` could be deployed as functions. They now have private underscore prefixes; endpoint URLs are unchanged, following [Vercel's utility-file rules](https://vercel.com/docs/functions/configuring-functions/advanced-configuration).

## Files created, modified or renamed

| Area | Files |
| --- | --- |
| Local/hosting environment | `.env` (existing credentials preserved; Development settings added), `.env.example`, `.gitignore`, `.vercelignore` |
| Configuration and verification | `package.json`, `vite.config.ts`, `tsconfig.api.json`, `scripts/check-env.mjs`, `scripts/check-dns.mjs`, `scripts/verify-mongo.mjs` |
| Server helpers | `api/admin/authHelper.ts` → `_authHelper.ts`, `api/admin/dbStore.ts` → `_dbStore.ts`, new `api/admin/_serverConfig.mjs`, `_serverConfig.d.mts`, `_http.ts`, `_portfolioMutations.ts` |
| API endpoints | `api/admin/data.ts`, `login.ts`, `logout.ts`, `session.ts`, `api/portfolio.ts`, `api/send-email.ts` |
| Shared data | `src/types/portfolio.ts`, `src/data/portfolioData.ts`, `src/context/PortfolioContext.tsx` |
| Routing/loading | `src/App.tsx`, `src/components/PortfolioDataBoundary.tsx`, `src/admin/AdminLayout.tsx` |
| Admin save flow | `src/admin/AdminAbout.tsx`, `AdminContact.tsx`, `AdminSkills.tsx`, `AdminServices.tsx`, `AdminProjects.tsx`, `AdminProjectForm.tsx` |
| Public data bindings | `src/components/HeroSection.tsx` (text bindings only), `AboutSection.tsx`, `ContactPage.tsx`, `ProjectsSection.tsx`, `SkillsSection.tsx`, `ServicesSection.tsx` |
| Tests/documentation | `tests/serverConfig.test.mjs`, `tests/backend.test.mjs`, `README.md`, `docs/environments.md`, this report |

Temporary browser verification is in ignored `scratch/test-sync-ui.mjs`. It uses local fixtures and the bundled browser tooling; no dependency was added. Existing character assets, `CharacterIntro.tsx`, hero CSS, contact transitions, colors and typography were not changed by this data/configuration work. The previous JSON backup remains intact and is no longer used as live storage.

## Configuration checks

- Passed: Development target/parser checks, required-variable validation, URI/database/host mismatch guards, wrong-environment document guard, Production TLS requirement, Production isolation and no local `.env` fallback.
- Passed: `.env` and other secret environment files are ignored; `.env.example` can be version controlled.
- Passed: generated frontend bundle contains none of the configured server secret values and no MongoDB connection URI/driver.
- Passed: frontend/backend type checks and production build. The build reports its existing large-chunk warning.
- Passed: lint exits successfully, with React advisory warnings remaining.

## Backend contract checks

`npm run test:server`: **42 passed**. The tests use an isolated in-memory Mongo transport and do not connect to Atlas. They cover first-read/no-seeding behavior, About/Hero/Education, project create/edit/delete, Skills/Services CRUD, Contact/Social links, repeated reads, draft privacy, authentication, forbidden origins, invalid IDs/fields, concurrent updates, ETags, connection reuse and redacted database errors. DNS tests additionally cover opt-in configuration, IP validation, initialization before MongoDB connects, idempotence, side-effect-free preflight, Production isolation and safe setup failures.

## Browser checks

Passed against an isolated API fixture: About edits appear publicly; Hero role and Education update; project create/edit/delete appear publicly; Skills and Services synchronize; Contact/Social links update; both pages retain confirmed data after refresh; failed saves retain drafts and show an error; mobile width has no horizontal overflow; no JavaScript exceptions occurred. Seven successful mutations and one deliberate failed save were exercised. These checks do not prove Atlas persistence.

Education uses the existing About education field. Experience and Certifications have no components, routes or data model in this checkout, so no new sections were invented.

## Live Atlas persistence check

**URI configuration passed:** the checked file is `C:\Users\Harsha\OneDrive\Documents\my portfolio\.env`. It has one nonempty `MONGODB_URI` without a password placeholder, and `npm run check:env` passes. No credentials were displayed or logged. The existing URI and authentication values were preserved; only the non-secret Development DNS setting was appended for the fix below.

**Earlier live verification with temporary DNS:** authentication and a ping to `portfolio_db` succeeded using public DNS only within the verification process. The real admin/public API handlers then passed About/Hero/Education and Contact/Social updates, Projects/Skills/Services create/edit/delete, and fresh database reads. The verifier confirmed original portfolio content was restored and no temporary verification content remains. The latest post-fix checks below now pass through normal startup without temporary wrappers.

## Development DNS fix

**Cause observed:** Node/c-ares selected `127.0.0.1` and got `ECONNREFUSED`, while Windows Wi-Fi DNS was `1.1.1.1,1.0.0.1`. No UDP or TCP DNS service was listening on local port 53. Independent Cloudflare and Google SRV queries both found three Atlas nodes. Native `dns.setServers(['1.1.1.1', '1.0.0.1'])` also succeeded and allowed an ordinary MongoDB connection without a custom socket lookup.

**Implementation:** optional local `DEV_DNS_SERVERS` is validated and applied through native `dns.setServers()` before MongoDB starts SRV/TXT discovery. It is read only in Development, applied idempotently at server initialization, and ignored in Production. The existing `mongodb+srv` URI, credentials, cached native MongoDB connection, TLS and SRV discovery are unchanged. There are no hardcoded MongoDB node addresses, extra dependencies or changes to Windows network settings. Production uses hosting-platform DNS.

**Files changed for this DNS fix:** `.env` (DNS setting appended; all pre-existing content preserved), `.env.example`, `api/admin/_serverConfig.mjs`, `_serverConfig.d.mts`, `_dbStore.ts`, `vite.config.ts`, `package.json`, new `scripts/check-dns.mjs`, `scripts/verify-mongo.mjs` (safe `--items-only` verification), `tests/serverConfig.test.mjs`, `tests/backend.test.mjs`, `README.md`, `docs/environments.md` and this report.

**Verification:** `npm run check:dns` passes, showing resolver initialization from `127.0.0.1` to configured Cloudflare DNS, three SRV nodes and one TXT record. `npm run check:db -- --crud --items-only` passes real Projects/Skills/Services create/edit/delete and admin/public fresh reads, with final data identical to the original. Normal `npm run dev` also passed HTTP public/admin reads, rejection of unauthenticated admin access, authenticated temporary-project create/edit/delete, public synchronization, and final content preservation. No temporary wrappers or driver patches were used for these post-fix checks. Production DNS behavior passed isolated configuration tests without connecting to Production.

See [the environment guide](environments.md#development-dns) for configuration and [Node's DNS documentation](https://nodejs.org/api/dns.html) for native resolver behavior.
