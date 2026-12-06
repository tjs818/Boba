import process from 'node:process';
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('serves the health contract and phone menu shell', async (testContext) => {
  let server;
  try {
    const { createApp } = await import('../src/server/app.ts');
    const { connectDatabase } = await import('../src/server/db.ts');
    const db = connectDatabase(process.env.DATABASE_URL);
    testContext.after(() => db.end());
    server = await new Promise((resolve, reject) => {
      const listener = createApp(db).listen(0, '127.0.0.1', () =>
        resolve(listener),
      );
      listener.once('error', reject);
    });
    const base = 'http://127.0.0.1:' + server.address().port;
    const health = await fetch(base + '/healthz');
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true });
    const menu = await fetch(base);
    assert.equal(menu.status, 200);
    assert.equal(menu.headers.get('x-content-type-options'), 'nosniff');
    assert.match(
      menu.headers.get('content-security-policy') ?? '',
      /frame-ancestors 'none'/,
    );
    const catalog = await fetch(base + '/api/menu');
    assert.equal(catalog.status, 200);
    const { drinks, toppings } = await catalog.json();
    assert.equal(drinks.length, 5);
    assert.equal(toppings.length, 3);
    const staff = await fetch(base + '/api/staff/orders?status=submitted');
    assert.equal(staff.status, 401);
    assert.match(await menu.text(), /<meta\s+name="viewport"/);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
  }
});
