// Opening hours for the demo providers on the next ten weekdays, through the
// API like a provider would add them. Used by scripts/dev-api.sh: the fixtures
// sit on fixed dates in June 2026, so a fresh database has nothing to book.
// Usage: API=http://127.0.0.1:5106 node scripts/seed-demo.mjs
const API = process.env.API ?? 'http://127.0.0.1:5106';
const WEEKDAYS = 10;

async function post(path, body, token) {
  const res = await fetch(API + path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${await res.text()}`);
  return res.json();
}

async function ready() {
  for (let i = 0; i < 120; i++) {
    const ok = await fetch(`${API}/health`).then(
      (r) => r.ok,
      () => false
    );
    if (ok) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`not reachable: ${API}`);
}

await ready();
for (const handle of ['provider1', 'provider2']) {
  const { token, user } = await post('/auth/demo-login', { handle });
  for (let ahead = 0, added = 0; added < WEEKDAYS; ahead++) {
    const day = new Date();
    day.setUTCDate(day.getUTCDate() + ahead);
    if ([0, 6].includes(day.getUTCDay())) continue;
    // 17:00-21:00 UTC: morning in Los Angeles, midday in New York. Starts from
    // today: in an American evening the UTC date is already tomorrow's.
    day.setUTCHours(17, 0, 0, 0);
    if (day.getTime() <= Date.now()) continue;
    const end = new Date(day.getTime() + 4 * 3_600_000);
    await post(
      '/availability',
      {
        startsAt: day.toISOString(),
        endsAt: end.toISOString(),
        timezone: user.timezone,
      },
      token
    );
    added++;
  }
}
console.log(
  `Demo API ready on ${API}: providers have times on the next ${WEEKDAYS} weekdays.`
);
