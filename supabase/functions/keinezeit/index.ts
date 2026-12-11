// Keine Zeit – Supabase Edge Function "keinezeit"
// Eine Funktion für alles: Gerät anmelden, Zeit anfragen (Mail an die Eltern über GMX),
// Eltern-Seite (ansehen / entscheiden) und Abholen der Antwort durch das Handy.
//
// Geheimnisse (npx supabase secrets set ...):
//   SMTP_HOST=mail.gmx.net  SMTP_PORT=465  SMTP_USER=<gmx-adresse>  SMTP_PASS=<gmx-passwort>
//   MAIL_FROM="Keine Zeit <gmx-adresse>"  PARENT_PAGE_URL=https://<deine-seite>.netlify.app/
// SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit.
// Supabase sperrt die Ports 25 und 587, deshalb GMX über Port 465 (SSL).

import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';
import { makeHandler, type FullRequestRow, type Store } from './handler.ts';
import { ApiError } from './logic.ts';

const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new ApiError(500, 'config', `Server nicht eingerichtet (${k} fehlt).`);
  return v;
};

const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

function must<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data;
}

function mustRow<T>(r: { data: unknown; error: unknown }): T {
  if (r.error) throw r.error;
  if (!r.data) throw new Error('Keine Zeile zurückbekommen');
  return r.data as T;
}

const store: Store = {
  async findDevice(id) {
    return must(await sb.from('devices').select('*').eq('id', id).maybeSingle());
  },
  async countDevicesSince(email, since) {
    const r = await sb.from('devices').select('id', { count: 'exact', head: true }).eq('parent_email', email).gte('created_at', since);
    if (r.error) throw r.error;
    return r.count ?? 0;
  },
  async insertDevice(d) {
    return mustRow<{ id: string }>(await sb.from('devices').insert(d).select('id').single()).id;
  },
  async recentRequests(deviceId, limit) {
    return must(
      await sb.from('time_requests').select('*').eq('device_id', deviceId).order('created_at', { ascending: false }).limit(limit),
    ) as FullRequestRow[];
  },
  async insertRequest(r) {
    return mustRow<{ id: string; created_at: string }>(
      await sb.from('time_requests').insert(r).select('id, created_at').single(),
    );
  },
  async deleteRequest(id) {
    must(await sb.from('time_requests').delete().eq('id', id));
  },
  async findRequest(id) {
    const r = must(await sb.from('time_requests').select('*, devices(child_name)').eq('id', id).maybeSingle());
    if (!r) return null;
    const { devices, ...rest } = r as FullRequestRow & { devices: { child_name: string } };
    return { ...rest, child_name: devices.child_name };
  },
  async markDelivered(deviceId, ids, at) {
    must(
      await sb.from('time_requests').update({ delivered_at: at }).eq('device_id', deviceId).in('id', ids).neq('status', 'pending'),
    );
  },
  async decide(id, status, minutes, at) {
    const rows = must(
      await sb
        .from('time_requests')
        .update({ status, granted_minutes: minutes, decided_at: at })
        .eq('id', id)
        .eq('status', 'pending')
        .select('id'),
    );
    return (rows ?? []).length > 0;
  },
};

const transport = nodemailer.createTransport({
  host: Deno.env.get('SMTP_HOST') ?? 'mail.gmx.net',
  port: Number(Deno.env.get('SMTP_PORT') ?? '465'),
  secure: true,
  auth: { user: Deno.env.get('SMTP_USER'), pass: Deno.env.get('SMTP_PASS') },
});

Deno.serve(
  makeHandler({
    store,
    sendMail: async (to, mail) => {
      await transport.sendMail({ from: env('MAIL_FROM'), to, ...mail });
    },
    parentPageUrl: () => env('PARENT_PAGE_URL'),
    log: console.error,
  }),
);
