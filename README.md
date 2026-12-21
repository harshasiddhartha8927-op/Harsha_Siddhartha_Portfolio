# React + TypeScript + Vite

## Security hardening

See the [current remediation report and approval checklist](docs/production-remediation-report.md) for the 103-test result, verified Vercel prerequisites, read-only storage checks, required MongoDB changes, deployment instructions and post-release verification. Production has not been redeployed.

**Production needs urgent remediation:** the [live production audit](docs/production-security-audit.md) confirmed that the older deployment still accepts the exposed historical session-signing secret. Rotate the Production secret, redeploy, and review access logs. The protections described below currently apply to this local branch.

Use Node.js 24 for local development, CI, and hosting. See [the security audit](docs/security-audit.md) for all 14 guide checks, implemented protections, validation, and outstanding hosting work. Production requires an exact HTTPS `APP_ORIGIN`, a separate MongoDB cluster, and new private credentials. The historical default session secret and password are rejected; the exposed local Development session secret has been replaced. Restart any running development server to load it.

Run `npm run test:server`, `npm run build`, and `npm run check:secrets -- --history --bundle`. Use `node scripts/generate-password-hash.js` for a hidden password prompt with no default or plaintext logging. Do not pass passwords as command-line arguments.

Contact delivery supports Resend or Gmail SMTP. With `EMAIL_PROVIDER=gmail`, configure `GMAIL_USER` and a dedicated Google App Password in `GMAIL_APP_PASSWORD` privately in Vercel's Production scope. Gmail uses authenticated TLS to `smtp.gmail.com:465`; the sender is derived from `GMAIL_USER`, so no custom sending domain is required. Enable Google 2-Step Verification and never use the normal account password. The recipient remains the saved portfolio `contact.email`; visitors can only supply their Reply-To address, subject and message. Existing Resend configuration remains supported when the provider is unset or `resend`.

Automatic Vercel deployments are disabled for `main` and `codex/portfolio-security-guide` through the branch-specific `git.deploymentEnabled` setting in `vercel.json`. Publishing code to either branch does not authorize a release. Complete the production checklist and obtain deployment approval before releasing; these rules do not disable other branches.

For Vercel Production builds, set both `NODE_ENV` and `PORTFOLIO_ENV` to exactly `production`, without quotes or surrounding whitespace. The install command includes development dependencies explicitly (`npm ci --include=dev`) so TypeScript and Vite remain available when `NODE_ENV=production`.

## Server environments and portfolio data

See [MongoDB environments](docs/environments.md) for private local configuration,
Production hosting variables, and verification commands. Development is pinned
to Cluster011 / `portfolio_db`. Run `npm run check:env` before `npm run dev`.
The MongoDB URI must be completed privately in the project's `.env`.
Admin saves and public reads share the existing backend and `portfolio` collection;
there is no filesystem or browser-data fallback.

Local Node DNS can be configured with the optional server-only `DEV_DNS_SERVERS`
setting. Run `npm run check:dns` to verify SRV/TXT discovery. Production ignores
this setting and uses platform DNS; details are in the environment guide.

## Cinematic portfolio intro

The home page plays `public/media/character-intro.mp4` once per document load.
`CharacterIntro.tsx` keeps one canvas mounted through playback, a small zoom-out,
and a 2.2-second move into the right hero column. The hero text, navigation, and
buttons reveal with the existing Framer Motion dependency. Native video frames
are painted to the canvas during playback. Its last frame is held until the
transparent character is fully decoded, then only the background dissolves.
The same canvas carries the character to the right with transform-only motion.
There is no moving CSS crop, border, image source swap, or visible video unmount.
During the final part of the move, a 0.45-second blend introduces the supplied
full-body artwork (the unchanged `hero-final-supplied.png`, lossless WebP fallback). Both assets decode
before the handoff; the portrait's original alpha and lime artwork are retained.
Weighted additive compositing keeps overlapping character pixels fully opaque
through the blend. Its footprint fits inside the existing right-column space.

`public/media/character-final-transparent.webp` is the genuine RGBA avatar, with
a PNG fallback. Built-in imagegen provided the background-extraction alpha matte;
the exported cutout uses the original video frame's RGB pixels, preserving the
face, clothing, pose, and proportions. Extraction details and the exact prompt
are recorded in `docs/character-cutout-prompt.txt`. No dependencies were added.
An inline burgundy background in `index.html` prevents a white first paint before
the application stylesheet loads.

The original video is unchanged. Its motion is a peek, entrance, and relaxed
standing pose. Larger left-aligned subtitles in cream with mint highlights replace the old welcome label. The
caption cues follow the three speaking beats: “OO,” (0.80–1.52s), “HI!”
(4.40–5.62s), and “Nice to Meet You!” (6.64–7.58s). Rendered video-frame timestamps
drive the custom overlay, keeping it synchronized through pauses, buffering,
seeking, and playback-rate changes. State updates happen only at cue boundaries,
and subtitles clear at the handoff.

Skip intro / Escape immediately reveals the page. Reduced motion and direct
section links bypass playback, and returning from another route does not replay
it. Video errors, rejected autoplay, or a 6.5-second stall reveal the static
transparent character and unlock the content. The intro restores scrolling and keyboard
focus when it finishes. Contact, admin, and all existing sections remain in place.

Run `npm run dev` for the local preview and `npm run build` for TypeScript and
the production build. Keep the video, first frame, and transparent WebP/PNG assets
in `public/media` together when replacing the source clip.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
