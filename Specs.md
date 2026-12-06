# Boba V1 Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans or superpowers:subagent-driven-development as appropriate. Track work with the checkboxes below.

**Goal** — Let customers at one stall submit customised bubble tea orders from their phones so staff can retrieve and fulfil the saved order at the counter.

**Architecture** — One Railway web service serves the mobile frontend and a same-origin JSON API. Railway PostgreSQL stores the menu, orders and staff sessions. One GitHub repository owns source, migrations and CI. Railway deploys from `main`.

**Tech stack** — Proposed Node.js 24 LTS, TypeScript, Express, browser HTML/CSS/TypeScript, PostgreSQL, Vitest, Playwright, ESLint and Prettier.

**Spec sources** — Workspace `PRD.md` is the product authority. [Mockup design](https://github.com/tjs818/Boba/blob/023c76003a8bce36583b1c311ff1620899fcb414/DESIGN.md) and [interactive reference](https://github.com/tjs818/Boba/pull/1) define the visual and interaction baseline.

## Global constraints

- Use GitHub-hosted editing and commit directly on `main`. Use GitHub Actions or Railway for every build, lint and test. Use Railway for all app runtime, preview and deployment.
- The owner's latest direct-to-`main` instruction supersedes the earlier branch and pull request wording for this work. Record checks, smoke evidence and screenshots against the GitHub commit. The existing mockup PR remains the reference.
- Keep Railway credentials in Railway variables and CI credentials, if needed, in GitHub secrets. Commit variable names only.
- V1 covers one stall, counter payment and collection. Defer online payments, customer accounts, loyalty, delivery and analytics.
- Display MYR to two decimal places and compute in integer sen. Use the saved order snapshot for both confirmation and staff detail.

## Review focus

- Concurrent double-tap and lost response after a successful save return one order number. Task 3.
- A price edit or sellout during checkout returns the affected lines for review before any order number is issued. Task 3.
- Owner edits after ordering leave accepted records intact. Task 3.
- A guest or staff account calling owner APIs directly receives an authorization error. Task 2.
- A failed queue refresh preserves visible orders and retries. Collection from two devices leaves one collected record. Task 4.

## Product contract

| Drink | Regular sen | Large sen |
| --- | ---: | ---: |
| Classic Milk Tea | 990 | 1190 |
| Brown Sugar Milk Tea | 990 | 1190 |
| Roasted Oolong Milk Tea | 990 | 1190 |
| Chocolate Milk | 1190 | 1390 |
| Matcha Milk | 1340 | 1540 |

New cups default to Regular size, Regular sugar and Regular ice with no toppings. Sugar choices are No added sugar, Less sugar and Regular sugar. Ice choices are No ice, Less ice and Regular ice. Brown sugar pearls, grass jelly and coffee jelly are each 150 sen at launch. Each topping can appear once per cup and availability applies across all drinks. Sugar applies to the base.

The menu and QR link use the production root URL. Follow the mockup's cream paper `#FBF4E8`, surface `#FFFCF5`, ink `#2D211B`, muted ink `#645448`, green `#263D30` and alert clay `#872C25`. Use Georgia headings, 16 px system body text, 44 px controls, visible focus, native labelled fields and a sticky primary action for long mobile forms. Use stall photos supplied by the owner for the trial. Illustration placeholders are suitable for scaffold verification. The confirmation prominently shows the order number, itemisation and **Total payable at the counter**.

Use one cart line per cup with quantity 1. Preserve each cup's selections through edits and retries. Review and confirmation show selected size base price, topping prices, line total and overall total. Staff and owners sign in through the same protected counter page. Owners can also edit drink names, HTTPS photo URLs, both size prices, topping prices and sellout flags. Staff can search accepted orders by number even after collection. The active list contains Submitted orders. Staff confirm payment and handoff before marking an order Collected.

## Hosted delivery and scaffold

Verified on 6 December 2026 that [GitHub main](https://github.com/tjs818/Boba/tree/main) exists, the connected GitHub account has push access, and the Railway Boba production service `boba` sources `tjs818/Boba@main`. The latest observed production deployment was failed, with no public service domain or app variables configured. The mockup has its own [Railway preview](https://boba-boba-pr-1.up.railway.app/).

| Path | Responsibility |
| --- | --- |
| `package.json`, `package-lock.json`, `tsconfig.json`, `eslint.config.mjs`, `.prettierrc.json` | Runtime pin, scripts, dependency lock and style |
| `src/server/index.ts`, `app.ts`, `db.ts` | Bind `0.0.0.0:$PORT`, wire HTTP and database |
| `src/server/{auth,menu,orders}.ts` | Session and role checks, catalog, order transactions |
| `src/shared/contracts.ts` | API contracts and shared option literals |
| `src/client/{index.html,main.ts,menu.ts,checkout.ts,counter.ts,styles.css}` | Customer and counter screens and assets wiring |
| `public/drinks/` | Starter photos or temporary illustrations |
| `db/migrations/`, `scripts/migrate.ts` | Versioned schema and idempotent starter seed |
| `tests/*.test.ts`, `tests/*.spec.ts`, `playwright.config.ts` | Vitest unit/integration cases and Playwright browser scenarios |
| `.github/workflows/ci.yml`, `railway.toml`, `README.md` | Hosted checks, deployment commands and operating instructions |

### Task 1 — Host the scaffold

**Consumes** — Existing GitHub `main` and Railway `boba` source connection. **Produces** — HTTPS app URL and `GET /healthz` returning 200 with `{"ok":true}` when ready.

- [ ] Add the scaffold and smoke test for the health route and mobile page shell. Use GitHub-hosted dependency resolution to generate and commit the lockfile, then use `npm ci` for repeatable installs.
- [ ] Configure Actions on pushes to `main` and manual dispatch. Run `npm ci`, `npm run format:check`, `npm run lint`, `npm run build`, `npm test` and `npm run test:e2e`. Use a disposable PostgreSQL CI service for database tests. Upload failing browser traces and screenshots.
- [ ] Configure Railway to build with `npm run build`, start with `npm start` and gate deployment on `/healthz`. Enable Railway's GitHub check gate after CI is present. Provision PostgreSQL and wire its private `DATABASE_URL` reference before deploying database-backed code. Configure a pre-deploy migration command at that point.
- [ ] Generate Railway HTTPS domain. Verify the CI result and Railway deployment for the exact commit, then open the root page and `/healthz`. Document entry point, source, tests, assets and tools in README. Commit focused changes as `Scaffold Boba app`.

### Task 2 — Persist the catalog and protect the counter

**Produces** — `GET /api/menu`, `POST /api/session`, `DELETE /api/session`, `PATCH /api/owner/drinks/:id`, `PATCH /api/owner/toppings/:id`.

- [ ] Write integration assertions for the five seed drinks and three toppings, seed replay preserving owner edits, guest requests receiving 401 and staff owner requests receiving 403. Run in Actions and capture the expected test failures.
- [ ] Create stable drink and topping IDs, integer price columns, availability and session tables. Bootstrap separate staff and owner password hashes from Railway variables. Issue expiring, revocable server-side sessions via Secure, HttpOnly, SameSite cookies. Check roles server-side, verify request origin on writes and throttle login attempts.
- [ ] Wire menu, per-cup customisation and owner controls to the real catalog. Accept complete validated patches for fields being changed, reject invalid prices and photo URLs, and render owner input as text. Increment the catalog version on each update.
- [ ] Verify the pricing, edit, access and replay tests pass in Actions and commit as `Persist catalog and protect counter`.

### Task 3 — Quote, submit and preserve orders

**Consumes** — Catalog and customer cup selections. **Produces** — `POST /api/quotes`, `POST /api/orders` and an immutable itemised `OrderSnapshot`.

- [ ] Write hosted integration cases for `1490 + 990 = 2480` sen, concurrent identical submissions, retry after a lost response, reuse of one key with a different payload, each stale price and sellout case, and owner edits after save. Assert that stale or sold-out submissions write zero orders. Verify the tests fail before implementation.
- [ ] Define `CupSelection` with `drinkId`, `size`, `sugar`, `ice` and unique `toppingIds`. Quote returns normalised lines, available choices, integer total and an opaque token binding selected IDs, names, prices and availability. Reject malformed selections. Submit takes the same cups and quote token plus an `Idempotency-Key` header generated once for an unchanged reviewed submission.
- [ ] In one database transaction, check saved idempotency records first, serialize the acceptance with menu edits, compare the quote against the current selected entries and save only valid orders. Return 409 with updated items and reasons for stale quotes, or a distinct 409 for a key reused with a different request. Preserve the successful response for matching retries even if the menu changes later. Add unique keys for the submission and order number.
- [ ] Save timestamp, order number, quantity, named selections, per-size and topping prices, line totals and final total. Keep mutable collection status outside the snapshot. Return the saved snapshot to confirmation and keep it available after a same-tab reload. Return stale carts to review and require a fresh submit with a fresh key.
- [ ] Verify Actions passes and the Railway confirmation shows RM24.80 for the PRD fixture. Commit as `Submit durable orders`.

### Task 4 — Fulfil orders and verify the stall workflow

**Consumes** — Staff session and order snapshot. **Produces** — `GET /api/staff/orders?status=submitted`, `GET /api/staff/orders/:number`, `POST /api/staff/orders/:number/collect`.

- [ ] Write hosted cases for a new order appearing on another device, queue refresh failure retaining data, lookup after collection, missing payment or handoff returning 422, and two collection requests ending with one Collected record. Verify failures before implementation.
- [ ] Poll the active queue every five seconds while visible. Keep the last successful view during network errors and show refresh status. Accept collection only if both `paymentReceived` and `handedOff` are true. Apply one conditional Submitted → Collected write and return the current state to concurrent retries.
- [ ] Run all PRD acceptance scenarios in GitHub Actions. Capture mobile screenshots at 375 px for menu, review and confirmation. Verify the deployed commit using separate customer and staff browser contexts on Railway, including sellout review, preserved totals, and collection.
- [ ] Confirm the stall photos and trial prices with the owner. Point the printed QR and shared link at the same Railway URL. Document the peak-period comparison from arrival at the counter to completed payment for QR and walk-up customers. Record the commit, Actions run, Railway deployment and smoke evidence in GitHub. Commit as `Complete counter workflow`.

## Token usage during implementation

Use the lightest capable model available for each assignment. Keep one implementer on dependent work and give any delegated agent only its task, API contracts, relevant paths and test assertions. Model names are examples to verify at execution time.

| Assignment | Suggested skill and model |
| --- | --- |
| Scaffold, dependency lock, CI and Railway wiring | Executing Plans and hosted-tool expertise · GPT-6.2 Sol low |
| UI translation and mobile verification | UI/UX Pro Max · GPT-6.2 Sol medium |
| Authorization, pricing snapshots and concurrent submissions | Test-Driven Development · GPT-6.2 Sol high, escalating to GPT-6.2 Astra only for unresolved concurrency or security reasoning |
| Regression diagnosis and final verification | Systematic Debugging or Verification Before Completion · start with GPT-6.2 Sol medium |

For each task, record selected model, effort, input/output tokens where exposed, and the reason for any escalation. Mark unavailable measurements as unavailable. Reuse the same context for follow-up changes, request only failing job logs, and prefer deterministic Actions and Railway checks over repeated agent reviews. Use targeted review for authorization, order integrity and the final release.
