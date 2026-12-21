# MongoDB environments

For release, use the [current remediation and deployment checklist](production-remediation-report.md). `npm run check:release` validates Production configuration without network calls. `npm run check:production:storage` checks the approved target's role, content metadata and pre-provisioned counter TTL using reads only. Production connections reject broad database roles; counter requests never create Production indexes. Do not run Development CRUD diagnostics against Production.

The app remains a Vite/React frontend with the existing `api/*.ts` Node functions. Development runs those functions through Vite's API middleware. Production runs them on the hosting platform (the repository includes Vercel routing). There is no Express server or second application database.

## Development

The ignored, local server-side `.env` contains:

```dotenv
NODE_ENV=development
PORTFOLIO_ENV=development
MONGODB_URI=
MONGODB_DATABASE=portfolio_db
MONGODB_ALLOWED_HOSTS=cluster011.qw22e2u.mongodb.net
DEV_DNS_SERVERS=1.1.1.1,1.0.0.1
ADMIN_USERNAME=
ADMIN_PASSWORD_HASH=
SESSION_SECRET=
EMAIL_SERVICE_API_KEY=
```

Keep the existing authentication values. Fill `MONGODB_URI` privately with the completed Atlas connection string for Cluster011. Replace its password placeholder; percent-encode reserved characters in credentials. The URI may omit the database path because the backend explicitly selects `MONGODB_DATABASE`. If a path is present, it must be `portfolio_db`.

Run `npm run check:env`, then `npm run dev`. The preflight validates settings without opening a connection. Restart the server after changing environment variables. A missing URI stops normal development startup. An invalid API configuration returns a safe JSON error and cannot fall back to a file or another database.

Both admin and public APIs use `portfolio_db`, collection `portfolio`, singleton document `_id: harsha_portfolio_data`. MongoDB creates the database and collection on the first successful admin write. Public reads do not seed or create content. An empty database produces empty states. Existing `portfolio_db_fallback.json` is retained as a local backup; it is no longer a live database or an automatic seed.

The native MongoDB client and its connection promise are cached and reused. Failed connections can be retried. Writes require majority acknowledgement and use revisions to avoid overwriting concurrent changes.

## Development DNS

This machine's Node 20.20.2 / c-ares 1.34.6 reports `127.0.0.1` as its default DNS server, while Windows Wi-Fi uses Cloudflare. There is no UDP/TCP DNS listener on local port 53. Node's direct SRV query therefore returns `ECONNREFUSED`; Windows' native query and direct Cloudflare/Google queries succeed. This identifies the effective resolver mismatch without assuming a particular Windows/c-ares discovery bug. Node's `dns.resolve*` uses DNS servers directly, unlike the operating-system lookup path. See [Node DNS documentation](https://nodejs.org/api/dns.html#implementation-considerations).

`DEV_DNS_SERVERS` is optional and server-only. The local `.env` enables the tested Cloudflare pair `1.1.1.1,1.0.0.1`; `8.8.8.8,8.8.4.4` is an alternative. There are no default DNS IPs in application code. Unset/empty means native resolver behavior. Both `NODE_ENV` and `PORTFOLIO_ENV` must be `development` for the override to be considered; invalid IP lists fail configuration validation.

The server calls native `dns.setServers()` during Vite initialization and before the cached MongoDB client can connect. Repeated initialization with the same DNS servers is a no-op, preventing resolver resets during later queries. Standalone backend/API verification initializes the same setting before MongoDB connection. Configuration-only preflight checks do not change DNS or open a connection.

This affects Node's `dns.resolve*`/`dns.reverse` calls in the Development process; it does not change Windows DNS or `dns.lookup()`. MongoDB still uses its unchanged `mongodb+srv` URI, native SRV/TXT discovery, node hostname lookups and TLS. No nodes are pinned, no driver methods are patched, and no TLS checks are disabled. See [`dns.setServers` behavior](https://nodejs.org/api/dns.html#dnssetserversservers).

Restart the Development server after changing this setting. Run `npm run check:dns` to check the effective Node resolver plus native SRV/TXT queries without opening a database connection. If DNS access is blocked, the diagnostic reports the DNS error and exits unsuccessfully; it does not change the URI or introduce a tunnel/fallback. Public DNS access succeeded during this implementation.

## Production hosting settings

Set these variables in the hosting platform's **Production** environment:

| Variable | Required value |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORTFOLIO_ENV` | `production` |
| `APP_ORIGIN` | Exact HTTPS origin used by visitors, e.g. `https://portfolio.example.com`, with no path or trailing slash |
| `MONGODB_URI` | Completed URI for a separate Production cluster, with TLS |
| `MONGODB_DATABASE` | Explicit Production database name matching any URI path |
| `MONGODB_ALLOWED_HOSTS` | Production cluster hostname(s), comma separated; no URI or credentials |
| `ADMIN_USERNAME` | Production admin username |
| `ADMIN_PASSWORD_HASH` | Valid bcrypt hash; enter literal `$` characters in hosting settings |
| `SESSION_SECRET` | Private random secret of at least 32 characters |
| `EMAIL_SERVICE_API_KEY` | Required for release/contact delivery; `RESEND_API_KEY` remains a supported alias |
| `EMAIL_FROM` | Sender on a Resend-verified domain; required by the release gate |

For Gmail delivery, set `EMAIL_PROVIDER=gmail`, `GMAIL_USER` to the sending Google account and `GMAIL_APP_PASSWORD` to a dedicated Google App Password, entered privately in Vercel. Google 2-Step Verification is required. The sender is derived from that account; Resend keys and `EMAIL_FROM` are not required for this provider. The SMTP host and TLS port are fixed, certificates are verified, file/URL attachment access is disabled, and failures do not expose credentials or claim success. The receiving inbox is still the saved portfolio `contact.email`.

Production has no local `.env` loader. `.vercelignore` excludes local environment files and the JSON backup from deployment. No Production target is guessed or provisioned. Missing settings fail closed. Production cannot connect to the confirmed Development cluster, even if its URI is mistakenly supplied. A saved environment marker adds a further wrong-environment guard.

Production ignores `DEV_DNS_SERVERS`, even if it is accidentally set on the host. It never calls the Development DNS override and uses the hosting platform's native resolver. Leave this variable unset in hosting settings; no production DNS IPs are hardcoded.

Backend helpers use an underscore filename prefix so Vercel does not deploy them as API functions. The existing public/admin endpoint URLs remain the same. See [Vercel utility-file configuration](https://vercel.com/docs/functions/configuring-functions/advanced-configuration).

Give the Development Atlas database user `readWrite` access only to `portfolio_db`. Use a separate Production user restricted to its Production database. Configure Atlas Network Access for local development and the hosting platform's outbound access. Configure hosting Preview deployments separately; never point them at Production unintentionally.

Run `npm run check:env:production` with the platform's Production environment variables available. This validates configuration only; it never connects or writes. `npm run build` checks both frontend and backend types and builds the frontend without needing a database connection. Static-only hosting does not run `api/*.ts`; deploy the backend functions too.

## Data synchronization

The public API returns only published projects and services. Admin mutations require a signed, HTTP-only admin cookie, validate fields and document IDs, and return a confirmed MongoDB snapshot. Failed saves preserve the form and show an error. Successful saves notify other tabs; visible public pages also refetch every 10 seconds and on focus. Revision ETags reduce unchanged responses. Portfolio payloads are not hydrated from browser storage, and API responses disable browser/CDN caching.

Hero text, About, Education (the About education field), Skills, Services, Projects, Contact and Social Links use the same stored data. This checkout has no separate Experience or Certifications implementation.

## Checks

`npm run test:server` runs configuration safety and backend contract tests. These isolated tests do not connect to Atlas or send email. Actual Atlas connection, persistence and browser checks require the completed private Development URI and are reported separately.

`npm run check:db` checks the real Development connection and both API read paths. `npm run check:db -- --crud` additionally performs temporary About/Hero/Education, Contact/Social, Projects, Skills and Services writes through the authenticated admin handler, verifies public reads, and restores original content. It refuses Production, never logs credentials, and stops restoration rather than overwriting a concurrent edit. If the portfolio was initially empty, a blank singleton document/collection can remain after this test; temporary content is removed.

Use `npm run check:db -- --crud --items-only` to create/edit/delete only new test Projects, Skills and Services, preserving existing About/Contact fields and existing items throughout the check. The verifier confirms that original portfolio content is unchanged afterward. This mode was used to validate persistence after the DNS fix.

Never prefix database or authentication variables with `VITE_`, put credentials in frontend modules, commit `.env` files, or paste connection strings into logs or chat. `.env.example` contains names without credentials. Email delivery reads the saved MongoDB contact address; the legacy `PORTFOLIO_EMAIL` value is not a fallback recipient.
