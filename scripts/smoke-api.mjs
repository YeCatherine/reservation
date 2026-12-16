// Walks the main booking path against a running API. Used by scripts/smoke.sh.
// Usage: API=http://127.0.0.1:5106 node scripts/smoke-api.mjs
const API = process.env.API ?? 'http://127.0.0.1:5106';
let failures = 0;

async function call(method, path, { token, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

function check(name, ok, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) failures++;
}

const signIn = async (handle) =>
  (await call('POST', '/auth/demo-login', { body: { handle } })).body.token;

const health = await call('GET', '/health');
check('health', health.status === 200 && health.body.status === 'ok');

const anonymous = await call('GET', '/me');
check('signed-out request refused', anonymous.status === 401);

const provider = await signIn('provider1');
const client = await signIn('client1');
const otherClient = await signIn('client2');
check('demo sign-in', Boolean(provider && client && otherClient));

// A fresh window tomorrow, so the smoke test never depends on the fixture dates.
const day = new Date(Date.now() + 24 * 3_600_000);
day.setUTCHours(17, 0, 0, 0);
const window = await call('POST', '/availability', {
  token: provider,
  body: {
    startsAt: day.toISOString(),
    endsAt: new Date(day.getTime() + 3_600_000).toISOString(),
    timezone: 'America/Los_Angeles',
  },
});
check(
  'provider publishes a window',
  window.status === 201,
  `status ${window.status}`
);

const providers = await call('GET', '/providers', { token: client });
const providerId = providers.body.find((p) => p.handle === 'provider1')?.id;
const to = new Date(day.getTime() + 3_600_000).toISOString();
const slots = await call(
  'GET',
  `/providers/${providerId}/slots?from=${encodeURIComponent(day.toISOString())}&to=${encodeURIComponent(to)}`,
  { token: client }
);
const free = slots.body.filter((s) => s.status === 'free');
check('client sees the new slots', free.length === 4, `${free.length} free`);

const key = `smoke-${Date.now()}`;
const hold = await call('POST', '/reservations', {
  token: client,
  body: { slotId: free[0].id, idempotencyKey: key },
});
check(
  'client holds a slot',
  hold.status === 201 && hold.body.status === 'held'
);

const retry = await call('POST', '/reservations', {
  token: client,
  body: { slotId: free[0].id, idempotencyKey: key },
});
check(
  'retry returns the same hold',
  retry.status === 200 && retry.body.id === hold.body.id
);

const rival = await call('POST', '/reservations', {
  token: otherClient,
  body: { slotId: free[0].id, idempotencyKey: `${key}-rival` },
});
check('second client is refused', rival.status === 409);

const confirmed = await call('POST', `/reservations/${hold.body.id}/confirm`, {
  token: client,
});
check(
  'client confirms',
  confirmed.status === 200 && confirmed.body.status === 'confirmed'
);

const notOwner = await call('POST', `/reservations/${hold.body.id}/cancel`, {
  token: otherClient,
});
check('another client cannot cancel it', notOwner.status === 404);

const cancelled = await call('POST', `/reservations/${hold.body.id}/cancel`, {
  token: client,
});
check(
  'client cancels',
  cancelled.status === 200 && cancelled.body.status === 'cancelled'
);

console.log(failures ? `${failures} check(s) failed` : 'smoke passed');
process.exit(failures ? 1 : 0);
