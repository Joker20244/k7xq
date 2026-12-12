const enc = new TextEncoder();

async function sha256hex(s) {
  const b = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type,x-joker-device,x-joker-nonce,x-joker-ts',
  'Access-Control-Max-Age': '86400'
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...CORS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}

async function deviceOk(req, env) {
  if (!env.ORDERS) return { ok: false, res: json({ ok: false, error: 'no_store' }, 500) };
  const stored = await env.ORDERS.get('device:verifier');
  if (!stored) return { ok: false, res: json({ ok: false, error: 'no_device' }, 409) };
  const d = req.headers.get('x-joker-device') || '';
  if (d.length < 24) return { ok: false, res: json({ ok: false, error: 'no_device_key' }, 401) };
  const v = await sha256hex(d);
  if (v !== stored) return { ok: false, res: json({ ok: false, error: 'bad_device' }, 401) };
  return { ok: true };
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    if (url.pathname === '/health') {
      return json({ ok: true, service: 'joker-orders', at: new Date().toISOString(), store: !!env.ORDERS });
    }

    if (req.method === 'POST' && url.pathname === '/setup') {
      if (!env.ORDERS) return json({ ok: false, error: 'no_store' }, 500);
      let data;
      try { data = JSON.parse(await req.text()); } catch (e) { return json({ ok: false, error: 'bad_json' }, 400); }
      const d = String(data.device || '').trim();
      if (d.length < 24) return json({ ok: false, error: 'weak_device' }, 400);
      const verifier = await sha256hex(d);
      const existing = await env.ORDERS.get('device:verifier');
      if (existing && existing !== verifier) {
        return json({ ok: false, error: 'already_registered', fingerprint: existing.slice(0, 12) }, 409);
      }
      await env.ORDERS.put('device:verifier', verifier);
      return json({ ok: true, fingerprint: verifier.slice(0, 12) });
    }

    if (req.method === 'POST' && url.pathname === '/order') {
      const auth = await deviceOk(req, env);
      if (!auth.ok) return auth.res;
      const ts = Number(req.headers.get('x-joker-ts') || 0);
      if (!ts || Math.abs(Date.now() - ts) > 180000) return json({ ok: false, error: 'stale' }, 401);
      const nonce = (req.headers.get('x-joker-nonce') || '').slice(0, 60);
      if (nonce) {
        const seen = await env.ORDERS.get('nonce:' + nonce);
        if (seen) return json({ ok: false, error: 'replay' }, 409);
        await env.ORDERS.put('nonce:' + nonce, '1', { expirationTtl: 900 });
      }
      let data;
      try { data = JSON.parse(await req.text()); } catch (e) { return json({ ok: false, error: 'bad_json' }, 400); }
      const text = String(data.text || '').slice(0, 1200).trim();
      if (!text) return json({ ok: false, error: 'empty' }, 400);
      const now = Date.now();
      const id = 'ord-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 7);
      const rec = {
        id,
        at: new Date(now).toISOString(),
        text,
        agent: String(data.agent || '').slice(0, 40),
        ua: (req.headers.get('user-agent') || '').slice(0, 120)
      };
      await env.ORDERS.put('order:' + id, JSON.stringify(rec));
      if (env.RESEND_KEY) {
        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { authorization: 'Bearer ' + env.RESEND_KEY, 'content-type': 'application/json' },
            body: JSON.stringify({
              from: 'Joker Orders <onboarding@resend.dev>',
              to: ['17yh2h@mail.instinct.com'],
              subject: 'ORDER|k7xq|' + id,
              text: 'امر جديد من شركة جوكر\n\n' + text + '\n\n' + rec.at + '\n' + id
            })
          });
        } catch (e) {}
      }
      if (env.FEED_TOKEN) {
        try {
          await fetch('https://api.github.com/repos/Joker20244/k7xq/issues/1/comments', {
            method: 'POST',
            headers: {
              authorization: 'Bearer ' + env.FEED_TOKEN,
              accept: 'application/vnd.github+json',
              'user-agent': 'joker-orders',
              'content-type': 'application/json'
            },
            body: JSON.stringify({ body: 'ORDER|k7xq|' + id + '\n' + text })
          });
        } catch (e) {}
      }
      return json({ ok: true, id, at: rec.at });
    }

    if (req.method === 'GET' && url.pathname === '/receipt') {
      const auth = await deviceOk(req, env);
      if (!auth.ok) return auth.res;
      const id = url.searchParams.get('id') || '';
      if (!id) return json({ ok: false, error: 'no_id' }, 400);
      const raw = await env.ORDERS.get('order:' + id);
      if (!raw) return json({ ok: false, error: 'not_found' }, 404);
      return json({ ok: true, order: JSON.parse(raw) });
    }

    return json({ ok: false, error: 'not_found' }, 404);
  }
};
