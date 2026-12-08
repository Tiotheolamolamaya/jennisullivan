// Jenni Sullivan — site Worker
// Serves the static site, and handles the contact form at POST /api/contact
// by emailing the lead straight to Jenni through Cloudflare Email Service.
// No n8n, no third-party email account, no API keys.

const TO = 'jennisulli8@gmail.com';             // must be a verified destination in Email Routing
const FROM = 'website@jennisullivan.org';       // any address on the domain
const SITE_ID = 'jenni-sullivan-household-transitions';
const ALLOWED_ORIGINS = ['https://jennisullivan.org', 'https://www.jennisullivan.org'];

const LABELS = {
  downsizing: 'Downsizing',
  moving: 'Moving / relocation',
  estate: 'Estate organizing',
  selling: 'Preparing a home to sell',
  decluttering: 'Decluttering',
  referral_partner: 'Referral partner',
  other: 'Other'
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/contact') return handleContact(request, env);
    return env.ASSETS.fetch(request);
  }
};

async function handleContact(request, env) {
  if (request.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);

  // Only accept submissions sent from Jenni's own pages
  const origin = request.headers.get('Origin') || '';
  if (!ALLOWED_ORIGINS.includes(origin)) return json({ ok: false, error: 'forbidden' }, 403);

  const size = Number(request.headers.get('Content-Length') || 0);
  if (size > 20000) return json({ ok: false, error: 'too_large' }, 413);

  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'bad_json' }, 400); }

  const lead = body && body.lead ? body.lead : {};
  const ctx = body && body.context ? body.context : {};
  const clean = (v, n) => String(v ?? '').trim().slice(0, n);

  const name = clean(lead.name, 120);
  const phone = clean(lead.phone, 40);
  const digits = phone.replace(/\D/g, '').slice(-10);
  const email = clean(lead.email, 160).toLowerCase();
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const type = LABELS[lead.transition_type] ? lead.transition_type : 'other';
  const message = clean(lead.message, 4000);
  const isPartner = body.is_referral_partner === true || type === 'referral_partner';

  if (body.site !== SITE_ID || !name || digits.length !== 10) {
    return json({ ok: false, error: 'invalid' }, 400);
  }

  const utm = ctx.utm && typeof ctx.utm === 'object' ? ctx.utm : {};
  const source = [utm.utm_source, utm.utm_medium, utm.utm_campaign].filter(Boolean).join(' / ')
    || clean(ctx.referrer, 300) || 'direct';
  const pageUrl = clean(ctx.page_url, 500);
  const when = new Date().toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' });

  const subject = `${isPartner ? '[Referral partner] ' : ''}New inquiry: ${name} — ${LABELS[type]}`;

  const text = [
    'New website inquiry',
    '',
    `Name: ${name}`,
    `Phone: ${phone}`,
    `Email: ${email || '—'}`,
    `Looking for: ${LABELS[type]}`,
    `Referral partner: ${isPartner ? 'Yes' : 'No'}`,
    '',
    'Message:',
    message || '—',
    '',
    `Received: ${when} ET`,
    `Came from: ${source}`,
    pageUrl ? `Page: ${pageUrl}` : ''
  ].join('\n');

  const e = esc;
  const html = `
<div style="font-family:Georgia,serif;color:#2A3F36;max-width:560px">
  <p style="font-size:18px;margin:0 0 12px"><strong>New website inquiry</strong></p>
  <table style="font-family:Arial,sans-serif;font-size:15px;border-collapse:collapse">
    <tr><td style="padding:4px 12px 4px 0;color:#5E7468">Name</td><td>${e(name)}</td></tr>
    <tr><td style="padding:4px 12px 4px 0;color:#5E7468">Phone</td><td><a href="tel:+1${digits}">${e(phone)}</a></td></tr>
    <tr><td style="padding:4px 12px 4px 0;color:#5E7468">Email</td><td>${emailOk ? `<a href="mailto:${e(email)}">${e(email)}</a>` : '—'}</td></tr>
    <tr><td style="padding:4px 12px 4px 0;color:#5E7468">Looking for</td><td>${e(LABELS[type])}</td></tr>
    <tr><td style="padding:4px 12px 4px 0;color:#5E7468">Referral partner</td><td>${isPartner ? 'Yes' : 'No'}</td></tr>
  </table>
  <p style="font-family:Arial,sans-serif;font-size:15px;margin:16px 0 4px;color:#5E7468">Message</p>
  <p style="font-family:Arial,sans-serif;font-size:15px;margin:0;white-space:pre-wrap">${e(message) || '—'}</p>
  <p style="font-family:Arial,sans-serif;font-size:12px;color:#5E7468;margin-top:20px">
    Received ${e(when)} ET · Came from: ${e(source)}${pageUrl ? ` · ${e(pageUrl)}` : ''}<br>
    ${emailOk ? 'Hit Reply to answer them directly.' : 'No email given — call or text them back.'}
  </p>
</div>`;

  try {
    await env.EMAIL.send({
      to: TO,
      from: { email: FROM, name: 'Jenni Sullivan Website' },
      ...(emailOk ? { replyTo: { email, name } } : {}),
      subject,
      text,
      html
    });
  } catch (err) {
    console.error('contact email failed', err && err.code, err && err.message);
    return json({ ok: false, error: 'send_failed' }, 502);
  }

  return json({ ok: true });
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });
}
