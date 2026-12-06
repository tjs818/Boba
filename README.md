# Boba

Boba accepts bubble tea orders from a phone. Payment and collection take place at the stall counter.

- The public menu is at `/` and the staff and owner counter is at `/counter`.
- `src/server/index.ts` starts Express. `src/server/routes.ts` implements the catalog, session, checkout and counter APIs. `src/client/` contains the browser app and styles.
- `src/server/db.ts` owns the initial PostgreSQL migration and starter seed. `scripts/migrate.ts` runs the migration. Seeding preserves subsequent owner edits.
- `tests/*.test.ts` are Vitest tests, `tests/*.test.mjs` are Node integration tests, and `tests/*.spec.ts` are Playwright tests.
- Develop directly on GitHub `main`. The Boba CI workflow runs lint, Prettier, TypeScript, integration and browser checks, with a disposable PostgreSQL service. Railway deploys from the same GitHub branch and checks `/healthz`.

## Production setup

1. In Railway, reference the Postgres service's private `DATABASE_URL` from the Boba service. The production site's HTTPS origin comes from `RAILWAY_PUBLIC_DOMAIN`. Set `BOBA_ORIGIN` to the public HTTPS origin if using a custom domain.
2. Choose distinct strong staff and owner passwords. Provision `BOBA_STAFF_HASH` and `BOBA_OWNER_HASH` as sealed Railway variables. Each value is a 16-byte random salt followed by a colon and a 64-byte scrypt result, both lowercase hex. Use Node's default scrypt parameters. Enter passwords via hidden input in your credential tool and keep them in your password manager. Keep the hashes and connection string out of files, chat and logs. Ordering stays paused on Railway until both hashes are configured.
3. Sign in as Owner and set the stall's HTTPS photo URLs and confirm trial prices. Use the production homepage URL in the QR code and shared link.
4. Open the customer menu and counter on separate devices. Confirm a trial order, verify the itemisation and total on both devices, then mark it collected after payment and handoff. Capture screenshots and record the deployed commit and Actions run. Compare QR and walk-up payment times during the trial.

Use the owner role to edit the catalog and the staff role for normal fulfilment. Session cookies expire after eight hours. To revoke active sessions after credential rotation, clear the session table using the private database administration path.

### Create a Railway password hash on macOS

Run the command twice, once per role. It prompts with hidden input and copies only the salted hash to the clipboard. Paste it directly into that role's sealed Railway variable and then clear the clipboard.

```bash
python3 -c 'import getpass, hashlib, secrets; p = getpass.getpass("Counter password: "); s = secrets.token_bytes(16); print(s.hex() + ":" + hashlib.scrypt(p.encode(), salt=s, n=16384, r=8, p=1, dklen=64).hex(), end="")' | pbcopy
```

Before pasting, verify the clipboard format without printing its contents:

```bash
pbpaste | python3 -c 'import re, sys; print("Hash format OK" if re.fullmatch(r"[0-9a-fA-F]{32}:[0-9a-fA-F]{128}", sys.stdin.read().strip()) else "Clipboard does not contain a Boba hash")'
```

Sign in at the counter with the original password you entered into the generator. Paste the generated hash only into the matching Railway variable.

Clear the clipboard with `pbcopy </dev/null` after pasting the hash.
