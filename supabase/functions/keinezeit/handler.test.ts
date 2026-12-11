// Tests für die Freigabe-Funktion mit einer Speicher-Datenbank: npx deno test supabase/functions/keinezeit
import assert from 'node:assert/strict';
import { makeHandler, type DeviceRow, type FullRequestRow, type Mail, type Store } from './handler.ts';

function memoryStore(): Store & { devices: DeviceRow[]; requests: (FullRequestRow & { created_ms: number })[] } {
  const devices: (DeviceRow & { created_at: string })[] = [];
  const requests: (FullRequestRow & { created_ms: number })[] = [];
  let seq = 0;
  const id = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;
  return {
    devices,
    requests,
    async findDevice(i) {
      return devices.find((d) => d.id === i) ?? null;
    },
    async countDevicesSince(email, since) {
      return devices.filter((d) => d.parent_email === email && d.created_at >= since).length;
    },
    async insertDevice(d) {
      const row = { ...d, id: id(), created_at: new Date(clock.t).toISOString() };
      devices.push(row);
      return row.id;
    },
    async recentRequests(deviceId, limit) {
      return requests
        .filter((r) => r.device_id === deviceId)
        .sort((a, b) => b.created_ms - a.created_ms)
        .slice(0, limit);
    },
    async insertRequest(r) {
      const row = {
        ...r,
        id: id(),
        status: 'pending' as const,
        granted_minutes: null,
        created_at: new Date(clock.t).toISOString(),
        created_ms: clock.t,
        decided_at: null,
        delivered_at: null,
      };
      requests.push(row);
      return { id: row.id, created_at: row.created_at };
    },
    async deleteRequest(i) {
      const k = requests.findIndex((r) => r.id === i);
      if (k >= 0) requests.splice(k, 1);
    },
    async findRequest(i) {
      const r = requests.find((x) => x.id === i);
      if (!r) return null;
      return { ...r, child_name: devices.find((d) => d.id === r.device_id)!.child_name };
    },
    async markDelivered(deviceId, ids, at) {
      for (const r of requests) if (r.device_id === deviceId && ids.includes(r.id) && r.status !== 'pending') r.delivered_at = at;
    },
    async decide(i, status, minutes, at) {
      const r = requests.find((x) => x.id === i);
      if (!r || r.status !== 'pending') return false;
      Object.assign(r, { status, granted_minutes: minutes, decided_at: at });
      return true;
    },
  };
}

const clock = { t: Date.parse('2026-12-11T18:00:00Z') };

function setup(opts: { failMail?: boolean } = {}) {
  const store = memoryStore();
  const mails: { to: string; mail: Mail }[] = [];
  const handler = makeHandler({
    store,
    sendMail: async (to, mail) => {
      if (opts.failMail) throw new Error('smtp down');
      mails.push({ to, mail });
    },
    parentPageUrl: () => 'https://eltern.example/',
    now: () => clock.t,
  });
  const call = async (body: Record<string, unknown>) => {
    const res = await handler(new Request('https://x/', { method: 'POST', body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json() };
  };
  return { store, mails, call };
}

const tonight = () => new Date(clock.t + 4 * 3600_000).toISOString();

function linkParts(text: string) {
  const m = text.match(/#r=([^&\s]+)&t=([^\s]+)/);
  assert.ok(m, 'Link fehlt in der Mail');
  return { requestId: decodeURIComponent(m[1]), token: decodeURIComponent(m[2]) };
}

Deno.test('kompletter Ablauf: anmelden, anfragen, Eltern geben 45 Min., Handy holt ab', async () => {
  clock.t = Date.parse('2026-12-11T18:00:00Z');
  const { call, mails, store } = setup();
  const reg = await call({ action: 'register', parentEmail: ' Mama@GMX.de ', childName: 'Lena' });
  assert.equal(reg.status, 200);
  const dev = { deviceId: reg.body.deviceId, deviceSecret: reg.body.deviceSecret };
  assert.equal(store.devices[0].parent_email, 'mama@gmx.de');
  assert.notEqual(store.devices[0].secret_hash, dev.deviceSecret); // nur Hash gespeichert

  const req = await call({ action: 'request', ...dev, wantedMinutes: 30, message: 'Hausaufgaben-Video', expiresAt: tonight() });
  assert.equal(req.status, 200);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'mama@gmx.de');
  assert.match(mails[0].mail.subject, /Lena bittet um 30 Min\./);
  assert.match(mails[0].mail.html, /Hausaufgaben-Video/);
  const link = linkParts(mails[0].mail.text);

  let st = await call({ action: 'status', ...dev });
  assert.equal(st.body.pending.wantedMinutes, 30);
  assert.deepEqual(st.body.answers, []);

  const view = await call({ action: 'view', ...link });
  assert.equal(view.body.childName, 'Lena');
  assert.equal(view.body.status, 'pending');

  const wrong = await call({ action: 'decide', requestId: link.requestId, token: 'falsch', minutes: 45 });
  assert.equal(wrong.status, 404);

  const ok = await call({ action: 'decide', ...link, minutes: 45 });
  assert.equal(ok.status, 200);
  const twice = await call({ action: 'decide', ...link, minutes: 120 });
  assert.equal(twice.status, 409);

  st = await call({ action: 'status', ...dev });
  assert.equal(st.body.pending, null);
  assert.deepEqual(st.body.answers.map((a: { approved: boolean; minutes: number }) => [a.approved, a.minutes]), [[true, 45]]);

  await call({ action: 'ack', ...dev, ids: [st.body.answers[0].id] });
  st = await call({ action: 'status', ...dev });
  assert.deepEqual(st.body.answers, []); // nur einmal abholen
});

Deno.test('Ablehnen kommt als Antwort ohne Minuten an', async () => {
  const { call, mails } = setup();
  const reg = await call({ action: 'register', parentEmail: 'papa@gmx.de', childName: 'Tom' });
  const dev = { deviceId: reg.body.deviceId, deviceSecret: reg.body.deviceSecret };
  await call({ action: 'request', ...dev, wantedMinutes: 15, expiresAt: tonight() });
  const link = linkParts(mails[0].mail.text);
  assert.equal((await call({ action: 'decide', ...link, deny: true })).status, 200);
  const st = await call({ action: 'status', ...dev });
  assert.deepEqual(st.body.answers.map((a: { approved: boolean; minutes: number }) => [a.approved, a.minutes]), [[false, 0]]);
});

Deno.test('Schutz: falscher Geräte-Schlüssel, Spam-Pause, ungültige Werte, Ablauf', async () => {
  clock.t = Date.parse('2026-12-11T18:00:00Z');
  const { call, mails } = setup();
  assert.equal((await call({ action: 'register', parentEmail: 'kein-mail' })).status, 400);
  const reg = await call({ action: 'register', parentEmail: 'mama@gmx.de', childName: '' });
  const dev = { deviceId: reg.body.deviceId, deviceSecret: reg.body.deviceSecret };
  assert.equal((await call({ action: 'request', deviceId: dev.deviceId, deviceSecret: 'x', wantedMinutes: 30, expiresAt: tonight() })).status, 401);
  assert.equal((await call({ action: 'request', ...dev, wantedMinutes: 33, expiresAt: tonight() })).status, 400);
  assert.equal((await call({ action: 'request', ...dev, wantedMinutes: 30, expiresAt: '2020-01-01' })).status, 400);

  assert.equal((await call({ action: 'request', ...dev, wantedMinutes: 30, expiresAt: tonight() })).status, 200);
  assert.match(mails[0].mail.subject, /^Dein Kind bittet/);
  const again = await call({ action: 'request', ...dev, wantedMinutes: 30, expiresAt: tonight() });
  assert.equal(again.status, 429); // erst nach 10 Minuten wieder
  clock.t += 11 * 60_000;
  assert.equal((await call({ action: 'request', ...dev, wantedMinutes: 30, expiresAt: tonight() })).status, 200);

  // Nach Ablauf kann nicht mehr entschieden werden
  const link = linkParts(mails[1].mail.text);
  clock.t += 5 * 3600_000;
  const late = await call({ action: 'decide', ...link, minutes: 30 });
  assert.equal(late.status, 410);
  assert.equal((await call({ action: 'view', ...link })).body.expired, true);

  assert.equal((await call({ action: 'gibtsnicht' })).status, 400);
  assert.equal((await call({ action: 'constructor' })).status, 400);
});

Deno.test('Mailversand schlägt fehl: Anfrage wird nicht gespeichert', async () => {
  const { call, store } = setup({ failMail: true });
  const reg = await call({ action: 'register', parentEmail: 'mama@gmx.de', childName: 'Lena' });
  const res = await call({
    action: 'request',
    deviceId: reg.body.deviceId,
    deviceSecret: reg.body.deviceSecret,
    wantedMinutes: 30,
    expiresAt: tonight(),
  });
  assert.equal(res.status, 502);
  assert.equal(store.requests.length, 0);
});

Deno.test('Mail: Name wird sicher eingesetzt', async () => {
  const { call, mails } = setup();
  const reg = await call({ action: 'register', parentEmail: 'mama@gmx.de', childName: '<b>Lena</b>' });
  await call({ action: 'request', deviceId: reg.body.deviceId, deviceSecret: reg.body.deviceSecret, wantedMinutes: 60, message: '<script>x</script>', expiresAt: tonight() });
  assert.ok(!mails[0].mail.html.includes('<b>Lena'));
  assert.ok(!mails[0].mail.html.includes('<script>'));
  assert.match(mails[0].mail.subject, /1 Std\./);
});
