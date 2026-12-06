# Boba

Boba is a QR ordering project for a bubble tea stall. Develop directly on `main` through GitHub. See [Specs.md](Specs.md) for the development plan.

- `src/server/index.ts` starts the Express app on Railway's `PORT`.
- `src/client/` contains the menu shell and its stylesheet. Future drink photos belong in `public/drinks/`.
- `tests/*.test.ts` are Vitest tests and `tests/*.spec.ts` are Playwright tests.
- `.github/workflows/ci.yml` runs smoke, formatting, lint, build, and browser checks on GitHub Actions.
- ESLint checks TypeScript and Prettier checks formatting.
- `railway.toml` configures the Railway build, start and health check. Railway serves the frontend and API from `tjs818/Boba@main`.

The scaffold serves a mobile menu shell and `GET /healthz`. Use Railway for preview and runtime. Run app checks on GitHub Actions. Store deployment secrets in Railway variables.
