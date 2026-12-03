// Convite do APP ALVO (agora no banco do CRM): o cliente recebe por e-mail um link com token aleatório
// (só o hash fica no banco). Ao clicar, a função cria o login (se ainda não existe), liga às cotas
// (portal_customer_access) e leva o cliente à tela de criar senha. Nenhuma senha trafega por e-mail.
//
// GET  ?t=<token>            clique no convite → redireciona ao app
// POST (x-invite-secret)     {action:'check'|'invite', items:[{email, saleRefs[]}]} → só o CRM chama
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false}});
const APP = 'https://www.alvoinvestimentos.com.br/meu-app';
const SELF = URL_ + '/functions/v1/alvo-portal-invite';
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), {status: s, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}});
const go = (to: string) => new Response(null, {status: 302, headers: {Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'}});
const hex = (u: Uint8Array) => [...u].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
const okEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e || '') && e.length <= 254;
function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}
async function findUser(email: string) {
  for (let page = 1; page <= 20; page++) {
    const l = await admin.auth.admin.listUsers({page, perPage: 200});
    if (l.error) throw l.error;
    const u = l.data.users.find(x => (x.email || '').toLowerCase() === email);
    if (u) return u;
    if (l.data.users.length < 200) break;
  }
  return null;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === 'GET') {
    const t = url.searchParams.get('t') || '';
    const retry = APP + '/recuperar-senha?expirado=1';
    if (!/^[a-f0-9]{48}$/.test(t)) return go(retry);
    try {
      const {data} = await admin.rpc('portal_invite_consume', {p_hash: await sha256(t)});
      if (!data?.ok) return go(retry);
      const email = String(data.email).toLowerCase();
      let user = await findUser(email);
      if (!user) {
        const c = await admin.auth.admin.createUser({email, email_confirm: true});
        if (c.error || !c.data.user) return go(retry);
        user = c.data.user;
      }
      const linked = await admin.rpc('portal_invite_link', {p_user: user.id, p_refs: data.saleRefs});
      if (linked.error) return go(retry);
      const l = await admin.auth.admin.generateLink({type: 'recovery', email});
      const th = l.data?.properties?.hashed_token;
      if (l.error || !th) return go(retry);
      return go(APP + '/auth/confirm?token_hash=' + encodeURIComponent(th) + '&type=recovery');
    } catch {
      return go(retry);
    }
  }
  if (req.method !== 'POST') return json({error: 'Método não suportado'}, 405);
  const {data: sec} = await admin.rpc('portal_hook_secret');
  if (!sec || !same(req.headers.get('x-invite-secret') || '', String(sec))) return json({error: 'negado'}, 403);
  let b: any; try { b = await req.json(); } catch { return json({error: 'inválido'}, 400); }
  const items = Array.isArray(b?.items) ? b.items : [];
  if (!items.length || items.length > 60 || !['check', 'invite'].includes(b?.action)) return json({error: 'inválido'}, 400);
  const out: unknown[] = [];
  try {
    for (const it of items) {
      const email = String(it?.email || '').trim().toLowerCase();
      const refs: string[] = Array.isArray(it?.saleRefs) ? it.saleRefs.map(String) : [];
      if (!okEmail(email) || !refs.length || refs.length > 20 || refs.some(r => !/^VEN-[0-9]{6}$/.test(r))) { out.push({email, status: 'invalid'}); continue; }
      const user = await findUser(email);
      if (user && user.last_sign_in_at) { out.push({email, status: 'has_login'}); continue; }
      if (b.action === 'check') { out.push({email, status: 'invite'}); continue; }
      const token = hex(crypto.getRandomValues(new Uint8Array(24)));
      const st = await admin.rpc('portal_invite_store', {p_hash: await sha256(token), p_email: email, p_refs: refs, p_days: 14});
      if (st.error) { out.push({email, status: 'error'}); continue; }
      out.push({email, status: 'invite', url: SELF + '?t=' + token});
    }
    return json({ok: true, items: out});
  } catch {
    return json({error: 'indisponível'}, 503);
  }
});
