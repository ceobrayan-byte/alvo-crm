// Recuperação de senha do APP ALVO, enviada pelo CRM (Resend, remetente suporte) no modelo ALVO.
// Não depende do e-mail padrão do Supabase Auth nem de Redirect URLs: o link leva direto a
// /meu-app/auth/confirm?token_hash=...&type=recovery, que o app valida com verifyOtp.
// Só o servidor do app chama (x-portal-secret = portal_data_secret). Resposta sempre genérica.
// Só envia para quem tem acesso de cliente aprovado (portal_customer_access). Limite: 1 envio a cada 10 min.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false}});
const APP = 'https://www.alvoinvestimentos.com.br/meu-app';
const FROM = 'ALVO Investimentos <suporte@alvoinvestimentos.com>';
const WHATS = 'https://wa.me/5565992663782';
const ORG = 'ORG-000001';
const TEMPLATE = 'recuperar-senha-app';
const ASSETS = 'https://crm.alvoinvestimentos.com.br';
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), {status: s, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}});
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c] || c));
const okEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e || '') && e.length <= 254;
const GENERIC = {ok: true, message: 'Se o e-mail tiver acesso, você receberá as instruções de recuperação.'};
let secret: string | null = null;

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

function emailFor(url: string) {
  const F = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const subject = 'Recupere o acesso ao App ALVO';
  const html = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>' + subject + '</title></head>' +
    '<body style="margin:0;padding:0;background:#ECE7DC"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ECE7DC"><tr><td align="center" style="padding:28px 12px">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#FFFFFF;border-radius:22px;overflow:hidden">' +
    '<tr><td bgcolor="#06261F" style="background:#06261F;padding:26px 34px"><img src="' + ASSETS + '/brand/logo-ivory.png" width="130" alt="ALVO Investimentos" style="display:block;border:0;width:130px;height:auto">' +
    '<h1 style="margin:26px 0 6px;font-family:Georgia,serif;font-weight:400;font-size:28px;color:#FFF9EC">Crie uma nova senha</h1>' +
    '<p style="margin:0;' + F + ';font-size:15px;line-height:1.6;color:#CFE2D9">Recebemos um pedido para recuperar o seu acesso ao App ALVO.</p></td></tr>' +
    '<tr><td style="padding:30px 34px">' +
    '<p style="margin:0 0 20px;' + F + ';font-size:16px;line-height:1.7;color:#43514A">Toque no botão abaixo para escolher uma nova senha. O link vale por 1 hora e só pode ser usado uma vez.</p>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td align="center" bgcolor="#C48A2C" style="border-radius:12px;background:#C48A2C">' +
    '<a href="' + esc(url) + '" style="display:inline-block;padding:16px 34px;' + F + ';font-size:15px;font-weight:700;color:#06261F;text-decoration:none">Criar nova senha &rarr;</a></td></tr></table>' +
    '<p style="margin:24px 0 0;' + F + ';font-size:13.5px;line-height:1.6;color:#7A867F">Não pediu? Ignore este e-mail: sua senha atual continua valendo. Dúvidas? <a href="' + WHATS + '" style="color:#0F4A3C;font-weight:700">Fale com o suporte no WhatsApp</a>.</p>' +
    '</td></tr><tr><td bgcolor="#06261F" style="background:#06261F;padding:20px 34px;' + F + ';font-size:12px;color:#BFD3C9">Equipe de Relacionamento ALVO · suporte@alvoinvestimentos.com</td></tr></table>' +
    '</td></tr></table></body></html>';
  const text = 'Recebemos um pedido para recuperar o seu acesso ao App ALVO.\n\nCrie uma nova senha (link válido por 1 hora, uso único):\n' + url +
    '\n\nNão pediu? Ignore este e-mail.\nAjuda: ' + WHATS + '\n\nEquipe de Relacionamento ALVO';
  return {subject, html, text};
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({error: 'Método não suportado'}, 405);
  if (!secret) { const {data} = await admin.rpc('portal_data_secret'); secret = typeof data === 'string' ? data : null; }
  if (!secret || secret.length < 32 || !same(req.headers.get('x-portal-secret') || '', secret)) return json({error: 'negado'}, 403);
  let b: any; try { b = await req.json(); } catch { return json({error: 'inválido'}, 400); }
  const email = String(b?.email || '').trim().toLowerCase();
  if (!okEmail(email)) return json({error: 'Informe um e-mail válido.'}, 400);
  try {
    const user = await findUser(email);
    if (!user) return json(GENERIC);
    const {count} = await admin.from('portal_customer_access').select('user_id', {count: 'exact', head: true}).eq('user_id', user.id);
    if (!count) return json(GENERIC);
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const {count: recent} = await admin.from('mail_log').select('id', {count: 'exact', head: true})
      .eq('template', TEMPLATE).eq('to_email', email).gte('created_at', since);
    if (recent) return json(GENERIC);
    const l = await admin.auth.admin.generateLink({type: 'recovery', email});
    const th = l.data?.properties?.hashed_token;
    if (l.error || !th) return json({error: 'indisponível'}, 503);
    const m = emailFor(APP + '/auth/confirm?token_hash=' + encodeURIComponent(th) + '&type=recovery');
    const {data: keyData} = await admin.rpc('mail_resend_key');
    const key = String(keyData || '').trim();
    if (!key) return json({error: 'indisponível'}, 503);
    const ins = await admin.from('mail_log').insert({organization_id: ORG, kind: 'cliente', template: TEMPLATE, ref_id: user.id, to_name: email, to_email: email,
      subject: m.subject, body: 'Recuperação de senha do App ALVO', status: 'enviando', sent_by: 'App ALVO'}).select('id').single();
    if (ins.error) return json({error: 'indisponível'}, 503);
    const r = await fetch('https://api.resend.com/emails', {method: 'POST', signal: AbortSignal.timeout(15000),
      headers: {Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': 'alvo-rec-' + ins.data.id},
      body: JSON.stringify({from: FROM, to: [email], subject: m.subject, html: m.html, text: m.text})});
    const res = await r.json().catch(() => ({}));
    await admin.from('mail_log').update(r.ok && res?.id
      ? {status: 'enviado', provider_id: res.id, updated_at: new Date().toISOString()}
      : {status: r.status < 500 ? 'falhou' : 'incerto', error: 'Resend ' + r.status + ': ' + (res?.message || 'erro'), updated_at: new Date().toISOString()}).eq('id', ins.data.id);
    if (!r.ok) return json({error: 'indisponível'}, 503);
    return json(GENERIC);
  } catch {
    return json({error: 'indisponível'}, 503);
  }
});
