import assert from 'node:assert/strict';
import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import process from 'node:process';
import { test } from 'node:test';
import { createApp } from '../src/server/app.ts';
import { connectDatabase, migrate } from '../src/server/db.ts';

function credential(role) {
  const password = randomBytes(32).toString('base64url');
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  const encoded = salt.toString('hex') + ':' + hash.toString('hex');
  process.env['BOBA_' + role.toUpperCase() + '_HASH'] =
    ' ' + encoded.toUpperCase() + ' ';
  return { role, password };
}

test('authorizes counter writes and preserves the original order across retries and edits', async () => {
  const staff = credential('staff');
  const owner = credential('owner');
  const db = connectDatabase(process.env.DATABASE_URL);
  await migrate(db);
  const server = await new Promise((resolve) => {
    const listener = createApp(db).listen(0, '127.0.0.1', () =>
      resolve(listener),
    );
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  process.env.RAILWAY_ENVIRONMENT = 'production';
  process.env.BOBA_ORIGIN = origin;
  const request = (
    path,
    { method = 'GET', body, cookie, key, source = origin } = {},
  ) => {
    const headers = { Origin: source };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    if (key) headers['Idempotency-Key'] = key;
    return fetch(origin + '/api/' + path, {
      method,
      headers,
      body: JSON.stringify(body),
    });
  };
  const signIn = async (body) => {
    const response = await request('session', { method: 'POST', body });
    assert.equal(response.status, 200);
    const cookie = response.headers.get('set-cookie');
    for (const flag of ['Secure', 'HttpOnly', 'SameSite=Strict', 'Path=/']) {
      assert.ok(cookie.includes(flag));
    }
    return cookie.split(';')[0];
  };
  const cups = [
    {
      drinkId: 'classic',
      size: 'Large',
      sugar: 'Less sugar',
      ice: 'Less ice',
      toppingIds: ['pearls', 'coffee'],
    },
    {
      drinkId: 'brown-sugar',
      size: 'Regular',
      sugar: 'Regular sugar',
      ice: 'Regular ice',
      toppingIds: [],
    },
  ];
  try {
    const staffCookie = await signIn(staff);
    const ownerCookie = await signIn(owner);
    const catalog = await (await request('menu')).json();
    const original = catalog.drinks.find((drink) => drink.id === 'classic');
    const edit = async (changes) =>
      request('owner/drinks/classic', {
        method: 'PATCH',
        cookie: ownerCookie,
        body: { ...original, ...changes },
      });
    assert.equal(
      (
        await request('owner/drinks/classic', {
          method: 'PATCH',
          cookie: staffCookie,
          body: original,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request('owner/drinks/classic', {
          method: 'PATCH',
          body: original,
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await request('quotes', {
          method: 'POST',
          body: { cups },
          source: 'https://other.invalid',
        })
      ).status,
      403,
    );
    const review = await (
      await request('quotes', { method: 'POST', body: { cups } })
    ).json();
    assert.deepEqual(
      review.lines.map((item) => item.total),
      [1490, 990],
    );
    assert.equal(review.total, 2480);
    const submit = (token, key, selections = cups) =>
      request('orders', {
        method: 'POST',
        key,
        body: { token, cups: selections },
      });

    try {
      assert.equal((await edit({ large: 1290 })).status, 200);
      const stale = await submit(review.token, randomUUID());
      assert.equal(stale.status, 409);
      assert.equal((await stale.json()).quote.total, 2580);
      assert.equal((await edit({ available: false })).status, 200);
      const soldOut = await submit(review.token, randomUUID());
      assert.equal(soldOut.status, 409);
      assert.equal((await soldOut.json()).quote.lines[0].available, false);
      assert.equal((await edit({})).status, 200);
      const key = randomUUID();
      const attempts = await Promise.all([
        submit(review.token, key),
        submit(review.token, key),
      ]);
      assert.deepEqual(
        attempts.map((response) => response.status).sort(),
        [200, 201],
      );
      const [saved, duplicate] = await Promise.all(
        attempts.map((response) => response.json()),
      );
      assert.deepEqual(duplicate, saved);
      assert.equal(
        (await submit(review.token, key, cups.slice(1))).status,
        409,
      );

      assert.equal((await edit({ name: 'New name', large: 1390 })).status, 200);
      await migrate(db);
      const changed = await (await request('menu')).json();
      assert.equal(
        changed.drinks.find((drink) => drink.id === 'classic').name,
        'New name',
      );
      assert.deepEqual(await (await submit(review.token, key)).json(), saved);
      const queue = await (
        await request('staff/orders', { cookie: staffCookie })
      ).json();
      assert.equal(
        queue.filter((order) => order.number === saved.number).length,
        1,
      );
      const path = 'staff/orders/' + saved.number;
      assert.deepEqual(
        await (await request(path, { cookie: staffCookie })).json(),
        saved,
      );
      const collect = (handedOff) =>
        request(path + '/collect', {
          method: 'POST',
          cookie: staffCookie,
          body: { paymentReceived: true, handedOff },
        });
      assert.equal((await collect(false)).status, 422);
      const collected = await Promise.all([collect(true), collect(true)]);
      assert.ok(collected.every((response) => response.ok));
      const [first, second] = await Promise.all(
        collected.map((response) => response.json()),
      );
      assert.ok(first.collectedAt);
      assert.deepEqual(first, second);
      const remaining = await (
        await request('staff/orders', { cookie: staffCookie })
      ).json();
      assert.equal(
        remaining.some((order) => order.number === saved.number),
        false,
      );
      assert.deepEqual(
        await (await request(path, { cookie: staffCookie })).json(),
        first,
      );
      assert.equal(
        (await request('session', { method: 'DELETE', cookie: staffCookie }))
          .status,
        204,
      );
      assert.equal(
        (await request('staff/orders', { cookie: staffCookie })).status,
        401,
      );
    } finally {
      await edit({});
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await db.end();
  }
});

test('limits failed sign-ins independently for each counter role', async () => {
  const staff = credential('staff');
  const owner = credential('owner');
  const db = connectDatabase(process.env.DATABASE_URL);
  const server = await new Promise((resolve) => {
    const listener = createApp(db).listen(0, '127.0.0.1', () =>
      resolve(listener),
    );
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  process.env.RAILWAY_ENVIRONMENT = 'production';
  process.env.BOBA_ORIGIN = origin;
  const signIn = async (body) => {
    const response = await fetch(origin + '/api/session', {
      method: 'POST',
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
        'X-Real-IP': '192.0.2.10',
      },
      body: JSON.stringify(body),
    });
    await response.arrayBuffer();
    return response.status;
  };
  const invalidStaff = { ...staff, password: randomBytes(32).toString('hex') };
  const invalidOwner = { ...owner, password: invalidStaff.password };
  try {
    assert.equal(await signIn(invalidStaff), 401);
    for (let attempt = 0; attempt < 6; attempt++) {
      assert.equal(await signIn(staff), 200);
    }
    const failures = await Promise.all(
      Array.from({ length: 5 }, () => signIn(invalidStaff)),
    );
    assert.deepEqual(failures.sort(), [401, 401, 401, 401, 429]);
    assert.equal(await signIn(staff), 429);
    assert.equal(await signIn(owner), 200);
    for (let attempt = 0; attempt < 5; attempt++) {
      assert.equal(await signIn(invalidOwner), 401);
    }
    assert.equal(await signIn(owner), 429);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await db.end();
  }
});
