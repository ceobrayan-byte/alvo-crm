// Convite e reenvio de acesso do APP ALVO, no modelo de e-mail da ALVO (remetente: suporte).
// - Cliente SEM login: e-mail "acesso liberado" com link de criação de senha (a função do app cria o login ao clicar).
// - Cliente COM login: e-mail "app corrigido" com o passo a passo, sem link de senha.
// Só entram clientes com venda EFETIVADA ligada (portal_sale_map) e e-mail válido do cadastro do CRM.
// Chamado só pelo banco (pg_net) com o segredo do cron. Modos: preview | test | send (não repete quem já recebeu).
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false}});
const FROM = 'ALVO Investimentos <suporte@alvoinvestimentos.com>';
const APP = 'https://www.alvoinvestimentos.com.br/meu-app';
const PORTAL_FN = 'https://isuasjontveqnbxpkbjd.supabase.co/functions/v1/alvo-portal-invite';
const WHATS = 'https://wa.me/5565992663782';
const ORG = 'ORG-000001';
const T_INVITE = 'convite-app', T_FIX = 'acesso-corrigido', T_PREP = 'acesso-em-preparo';
const SUBJ = {prep: 'Seu acesso ao App ALVO está sendo preparado: deixe o app instalado', invite: 'Seu acesso ao App ALVO foi liberado: crie sua senha', fix: 'O App ALVO já está funcionando: acesse com seu e-mail e senha'};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), {status: s, headers: {'Content-Type': 'application/json'}});
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c] || c));
const okEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e || '');

// ---------- identidade (igual ao alvo-mail/templates.ts) ----------
const C = {deep: '#06261F', green: '#0F4A3C', green2: '#1A5E4C', gold: '#C48A2C', gold2: '#E2BE84', ivory: '#F7F4EE', ink: '#16201C', ink2: '#43514A', muted: '#7A867F', line: '#ECE6DB'};
const ASSETS = 'https://crm.alvoinvestimentos.com.br';
const logo = (w = 150) => '<img src="' + ASSETS + '/brand/logo-ivory.png" width="' + w + '" height="' + Math.round(w * 84 / 300) + '" alt="ALVO Investimentos" style="display:block;border:0;outline:none;width:' + w + 'px;height:auto">';
const F = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SERIF = "font-family:Georgia,'Times New Roman',serif";
const p = (t: string) => '<p style="margin:0 0 16px;' + F + ';font-size:16px;line-height:1.75;color:' + C.ink2 + '">' + t + '</p>';
function button(label: string, href: string) {
  return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto"><tr><td align="center" bgcolor="' + C.gold + '" style="border-radius:12px;background:' + C.gold + ';background-image:linear-gradient(135deg,' + C.gold2 + ',' + C.gold + ')">' +
    '<a href="' + esc(href) + '" style="display:inline-block;padding:16px 34px;' + F + ';font-size:15px;font-weight:700;color:' + C.deep + ';text-decoration:none;border-radius:12px;letter-spacing:.3px">' + esc(label) + ' &rarr;</a></td></tr></table>';
}
function steps(title: string, icon: string, list: string[]) {
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 0;border:1px solid ' + C.line + ';border-radius:16px"><tr><td style="padding:18px 18px 8px">' +
    '<div style="' + F + ';font-size:16px;font-weight:700;color:' + C.green + ';margin-bottom:8px">' + icon + ' ' + title + '</div>' +
    list.map((s, i) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px"><tr>' +
      '<td width="38" valign="top"><div style="width:28px;height:28px;line-height:28px;text-align:center;border-radius:50%;background:' + C.deep + ';color:' + C.gold2 + ';' + F + ';font-weight:700;font-size:13px">' + (i + 1) + '</div></td>' +
      '<td valign="middle" style="' + F + ';font-size:15px;line-height:1.55;color:' + C.ink2 + '">' + s + '</td></tr></table>').join('') +
    '</td></tr></table>';
}
const note = (title: string, body: string) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 0"><tr><td style="background:' + C.ivory + ';border-radius:14px;padding:16px 20px;' + F + ';font-size:14.5px;line-height:1.6;color:' + C.ink2 + '"><b style="color:' + C.green + '">' + title + '</b><br>' + body + '</td></tr></table>';
const quote = (q: string) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0"><tr><td style="border-left:4px solid ' + C.gold + ';background:' + C.ivory + ';border-radius:0 14px 14px 0;padding:18px 22px;' + SERIF + ';font-style:italic;font-size:18px;line-height:1.5;color:' + C.green + '">&ldquo;' + esc(q) + '&rdquo;</td></tr></table>';
const b = (t: string) => '<b style="color:' + C.green + '">' + t + '</b>';
const link = '<a href="' + APP + '" style="color:' + C.green + ';font-weight:700">alvoinvestimentos.com.br/meu-app</a>';


type Kind = 'invite' | 'fix' | 'prep';
const tplOf = (k: Kind) => k === 'invite' ? T_INVITE : k === 'fix' ? T_FIX : T_PREP;
function emailFor(kind: Kind, name: string, url: string) {
  const first = esc((name || '').trim().split(/\s+/)[0] || 'Cliente');
  const invite = kind === 'invite', prep = kind === 'prep';
  const subject = SUBJ[kind];
  const title = invite ? 'Seu acesso ao App ALVO está liberado' : prep ? 'Seu acesso ao App ALVO está sendo preparado' : 'O App ALVO já está funcionando';
  const sub = invite ? 'Crie sua senha em um clique e acompanhe suas cotas, assembleias e solicitações.' : prep ? 'Deixe o app instalado: assim que sua cota for liberada, é só criar a senha.' : 'Corrigimos uma instabilidade que dificultava o acesso. Entre com o seu e-mail e senha.';
  const cta = invite ? 'Criar minha senha e entrar' : prep ? 'Falar com a equipe ALVO' : 'Abrir o App ALVO';
  const content =
    '<p style="margin:0 0 16px;' + F + ';font-size:17px;color:' + C.ink + '">Olá, <b>' + first + '</b>!</p>' +
    (invite
      ? p('O <b>App ALVO</b> reúne as informações da sua cota em um só lugar: parcelas confirmadas, agenda e resultados das assembleias e as suas solicitações de boleto e lance. Já liberamos o seu acesso. Falta só criar a sua senha.')
      : prep
      ? p('O <b>App ALVO</b> reúne as informações da sua cota em um só lugar: parcelas confirmadas, agenda e resultados das assembleias e as suas solicitações de boleto e lance. O seu acesso será liberado <b>assim que a equipe ALVO concluir o cadastro da sua cota</b>. Nesse momento você recebe outro e-mail, com um link para criar a sua senha.') + p('Enquanto isso, você já pode deixar o app instalado no celular, como mostra o passo a passo abaixo.')
      : p('Tivemos uma instabilidade que estava dificultando a entrada no <b>App ALVO</b>, e ela já foi corrigida. Se você tentou acessar e não conseguiu, pode entrar agora com o seu e-mail e senha.')) +
    '<div style="margin:22px 0 6px">' + button(cta, prep ? WHATS : url) + '</div>' +
    (invite
      ? '<div style="' + F + ';font-size:12.5px;color:' + C.muted + ';text-align:center;margin:8px 0 4px">O link vale por 14 dias e é exclusivo do seu e-mail. Não encaminhe.</div>'
      : prep ? '' : '<div style="' + F + ';font-size:12.5px;color:' + C.muted + ';text-align:center;margin:8px 0 4px">ou digite no navegador: ' + link + '</div>') +
    (invite ? steps('Como entrar pela primeira vez', '🔑', [
        'Toque em ' + b('Criar minha senha e entrar') + '.',
        'Escolha uma senha com ' + b('pelo menos 12 caracteres') + ' e salve.',
        'Pronto: você já vê as suas cotas. Nas próximas vezes, entre com o seu e-mail e essa senha em ' + link + '.'
      ]) : '') +
    '<div style="' + F + ';font-size:11px;letter-spacing:2px;color:' + C.gold + ';font-weight:700;margin:28px 0 4px">INSTALE NO CELULAR (OPCIONAL)</div>' +
    steps('iPhone (use o Safari)', '🍎', [
      'Abra o ' + b('Safari') + ' e acesse ' + link + '.',
      'Toque em ' + b('Compartilhar') + ' (o quadrado com a seta para cima).',
      'Toque em ' + b('Adicionar à Tela de Início') + ' e depois em ' + b('Adicionar') + '.'
    ]) +
    steps('Android (use o Chrome)', '🤖', [
      'Abra o ' + b('Chrome') + ' e acesse ' + link + '.',
      'Toque nos ' + b('três pontinhos (⋮)') + ' no canto superior direito.',
      'Toque em ' + b('Instalar app') + ' ou ' + b('Adicionar à tela inicial') + ' e confirme.'
    ]) +
    (prep ? note('Dúvidas sobre a sua cota?', 'Responda este e-mail ou chame a equipe pelo WhatsApp. Avisamos assim que o seu acesso for liberado.')
      : invite
      ? note('O link não abriu ou expirou?', 'Acesse ' + link + ', toque em ' + b('Esqueci minha senha') + ' e informe este e-mail. Se precisar, responda esta mensagem.')
      : note('Esqueceu a senha?', 'Na tela de entrada, toque em ' + b('Esqueci minha senha') + ', informe o seu e-mail e siga o link que vamos enviar. Confira também a caixa de spam.')) +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0"><tr><td align="center" style="border:1px solid ' + C.line + ';border-radius:16px;padding:24px 18px">' +
      '<div style="' + SERIF + ';font-size:19px;color:' + C.green + ';margin-bottom:16px">Precisa de ajuda?</div>' +
      button('Falar com o suporte no WhatsApp', WHATS) + '</td></tr></table>' +
    quote('Sua cota na palma da mão, com a ALVO ao seu lado em cada etapa.') +
    '<p style="margin:26px 0 0;' + F + ';font-size:15px;color:' + C.ink2 + '">Seguimos juntos, um compromisso de cada vez.<br><b style="color:' + C.green + '">Equipe de Relacionamento ALVO</b></p>';
  const html = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>' + esc(subject) + '</title></head>' +
    '<body style="margin:0;padding:0;background:#ECE7DC;-webkit-text-size-adjust:100%">' +
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">' + esc(sub) + '&#847;&zwnj;&nbsp;</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ECE7DC" style="background:#ECE7DC"><tr><td align="center" style="padding:28px 12px">' +
    '<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:#FFFFFF;border-radius:22px;overflow:hidden;box-shadow:0 18px 50px rgba(6,38,31,.16)">' +
    '<tr><td bgcolor="' + C.deep + '" style="background:' + C.deep + ';background-image:linear-gradient(140deg,' + C.deep + ' 0%,' + C.green + ' 62%,' + C.green2 + ' 100%);padding:26px 36px 0">' +
     '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td>' + logo(140) + '</td><td align="right" style="' + F + ';font-size:10.5px;font-weight:700;letter-spacing:2.4px;color:' + C.gold2 + '">' + (invite ? 'ACESSO LIBERADO' : 'APP ALVO') + '</td></tr></table>' +
     '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:34px 0 34px">' +
      '<div style="width:62px;height:62px;line-height:62px;text-align:center;border-radius:18px;background:rgba(226,190,132,.14);border:1px solid rgba(226,190,132,.45);font-size:30px">' + (invite ? '🔑' : '📲') + '</div>' +
      '<h1 style="margin:20px 0 0;' + SERIF + ';font-weight:400;font-size:32px;line-height:1.2;color:#FFF9EC">' + esc(title) + '</h1>' +
      '<p style="margin:12px 0 0;' + F + ';font-size:16px;line-height:1.6;color:#CFE2D9">' + esc(sub) + '</p>' +
     '</td></tr></table></td></tr>' +
    '<tr><td style="height:5px;line-height:5px;font-size:0;background:' + C.gold + ';background-image:linear-gradient(90deg,' + C.gold + ',' + C.gold2 + ',' + C.gold + ')">&nbsp;</td></tr>' +
    '<tr><td style="padding:34px 36px 36px">' + content + '</td></tr>' +
    '<tr><td bgcolor="' + C.deep + '" style="background:' + C.deep + ';padding:28px 36px">' +
     '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td valign="middle">' + logo(110) + '<div style="' + F + ';font-size:12px;color:' + C.gold2 + ';margin-top:10px;letter-spacing:.5px">Estratégia. Capital. Crescimento.</div></td>' +
     '<td align="right" valign="middle" style="' + F + ';font-size:12px;line-height:1.7;color:#BFD3C9">Atendimento<br><a href="mailto:suporte@alvoinvestimentos.com" style="color:#FFF9EC;text-decoration:none;font-weight:600">suporte@alvoinvestimentos.com</a></td></tr></table>' +
     '<div style="border-top:1px solid rgba(226,190,132,.2);margin-top:18px;padding-top:14px;' + F + ';font-size:11px;line-height:1.6;color:#8FB0A4">Você recebe este e-mail porque é cliente da ALVO Investimentos.</div>' +
    '</td></tr></table>' +
    '<div style="' + F + ';font-size:11px;color:#9A9384;margin-top:14px">© ALVO Investimentos</div>' +
    '</td></tr></table></body></html>';
  const text = 'Olá, ' + (name || 'Cliente') + '!\n\n' + (prep
      ? 'Seu acesso ao App ALVO está sendo preparado. Assim que a equipe concluir o cadastro da sua cota, você recebe outro e-mail com o link para criar a senha. Enquanto isso, já pode deixar o app instalado: ' + APP + '\n'
      : invite
      ? 'Seu acesso ao App ALVO foi liberado. Crie sua senha (link válido por 14 dias, exclusivo do seu e-mail):\n' + url + '\n\nDepois, entre sempre em ' + APP + ' com o seu e-mail e essa senha.\n'
      : 'Corrigimos uma instabilidade que dificultava o acesso ao App ALVO. Entre com o seu e-mail e senha: ' + APP + '\nEsqueceu a senha? Toque em "Esqueci minha senha" na tela de entrada.\n') +
    '\nInstalar no celular: iPhone (Safari) > Compartilhar > Adicionar à Tela de Início. Android (Chrome) > três pontinhos > Instalar app.\n' +
    'Ajuda: ' + WHATS + '\n\nEquipe de Relacionamento ALVO\nsuporte@alvoinvestimentos.com';
  return {subject, html, text};
}

type Target = {email: string; name: string; saleRefs: string[]; ids: string[]};
async function targets(exclude: string[]) {
  const {data: cs, error} = await admin.from('op_cases').select('id,customer_id').eq('organization_id', ORG).eq('status', 'Efetivado');
  if (error) throw error;
  const {data: map, error: e2} = await admin.from('portal_sale_map').select('sale_ref,case_id');
  if (e2) throw e2;
  const ref = new Map((map || []).map((m: any) => [m.case_id, m.sale_ref]));
  const byCustomer = new Map<string, string[]>();
  for (const c of cs || []) { const r = ref.get(c.id); if (r && c.customer_id) byCustomer.set(c.customer_id, [...(byCustomer.get(c.customer_id) || []), r]); }
  const ids = [...byCustomer.keys()];
  const {data: cls, error: e3} = ids.length ? await admin.from('clients').select('id,name,email').in('id', ids) : {data: [], error: null};
  if (e3) throw e3;
  const out = new Map<string, Target>();
  for (const k of cls || []) {
    const e = String(k.email || '').trim().toLowerCase();
    if (!okEmail(e) || exclude.includes(e)) continue;
    const t = out.get(e) || {email: e, name: k.name || 'Cliente', saleRefs: [], ids: []};
    t.saleRefs.push(...(byCustomer.get(k.id) || [])); t.ids.push(k.id); out.set(e, t);
  }
  const sales = [...out.values()].map(t => ({...t, saleRefs: [...new Set(t.saleRefs)].sort()}));
  const {data: rest, error: e4} = await admin.from('clients').select('id,name,email').eq('organization_id', ORG);
  if (e4) throw e4;
  const prepMap = new Map<string, Target>();
  for (const k of rest || []) {
    const e = String(k.email || '').trim().toLowerCase();
    if (!okEmail(e) || exclude.includes(e) || out.has(e) || prepMap.has(e)) continue;
    prepMap.set(e, {email: e, name: k.name || 'Cliente', saleRefs: [], ids: [k.id]});
  }
  return {sales, prep: [...prepMap.values()]};
}
async function portal(action: 'check' | 'invite', items: {email: string; saleRefs: string[]}[]) {
  const {data: sec} = await admin.rpc('portal_hook_secret');
  const r = await fetch(PORTAL_FN, {method: 'POST', signal: AbortSignal.timeout(50000), headers: {'Content-Type': 'application/json', 'x-invite-secret': String(sec || '')}, body: JSON.stringify({action, items})});
  const b = await r.json().catch(() => ({}));
  if (!r.ok || !b?.ok) throw new Error('App indisponível (' + r.status + '): ' + (b?.error || 'erro'));
  return b.items as {email: string; status: string; url?: string}[];
}

async function sendBatch(items: {to: string; name: string; ref: string; kind: string; template: string; m: {subject: string; html: string; text: string}}[]) {
  const {data: keyData} = await admin.rpc('mail_resend_key');
  const key = String(keyData || '').trim();
  if (!key) throw new Error('Chave do Resend não configurada');
  let sent = 0; const failed: string[] = [];
  for (let i = 0; i < items.length; i += 50) {
    const part = items.slice(i, i + 50);
    const ins = await admin.from('mail_log').insert(part.map(o => ({organization_id: ORG, kind: o.kind, template: o.template, ref_id: o.ref, to_name: o.name, to_email: o.to, subject: o.m.subject,
      body: o.template.endsWith(T_INVITE) ? 'Convite: criar senha do App ALVO' : o.template.endsWith(T_PREP) ? 'App ALVO: acesso em preparo e como instalar' : 'App ALVO corrigido: acesse com e-mail e senha', status: 'enviando', sent_by: 'Suporte ALVO'}))).select('id');
    if (ins.error) throw ins.error;
    const ids = ins.data.map((r: any) => r.id);
    const r = await fetch('https://api.resend.com/emails/batch', {method: 'POST', signal: AbortSignal.timeout(20000),
      headers: {Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': 'alvo-conv-' + ids[0]},
      body: JSON.stringify(part.map(o => ({from: FROM, to: [o.to], subject: o.m.subject, html: o.m.html, text: o.m.text})))});
    const res = await r.json().catch(() => ({}));
    if (!r.ok) {
      await admin.from('mail_log').update({status: r.status < 500 ? 'falhou' : 'incerto', error: 'Resend ' + r.status + ': ' + (res?.message || 'erro'), updated_at: new Date().toISOString()}).in('id', ids);
      failed.push(...part.map(o => o.to)); continue;
    }
    const data = Array.isArray(res?.data) ? res.data : [];
    for (let k = 0; k < ids.length; k++) {
      const id = data[k]?.id;
      await admin.from('mail_log').update(id ? {status: 'enviado', provider_id: id, updated_at: new Date().toISOString()} : {status: 'incerto', error: 'Resend não confirmou', updated_at: new Date().toISOString()}).eq('id', ids[k]);
      if (id) sent++; else failed.push(part[k].to);
    }
  }
  return {sent, failed: failed.length, recipients: items.length};
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({error: 'Método não suportado'}, 405);
  const {data: sec} = await admin.rpc('mail_cron_secret');
  if (!sec || req.headers.get('x-cron-secret') !== sec) return json({error: 'negado'}, 403);
  let input: any; try { input = await req.json(); } catch { return json({error: 'inválido'}, 400); }
  try {
    if (input.mode === 'test') {
      const to = String(input.to || '').trim().toLowerCase();
      const refs: string[] = Array.isArray(input.saleRefs) ? input.saleRefs.map(String) : [];
      if (!okEmail(to) || !refs.length) throw new Error('Informe e-mail e vendas de teste');
      const kind: Kind = input.kind === 'fix' ? 'fix' : 'invite';
      const it = kind === 'invite' ? (await portal('invite', [{email: to, saleRefs: refs}]))[0] : {url: APP, status: 'fix'};
      const m = emailFor(kind, String(input.name || 'Cliente ALVO'), it.url || APP);
      const res = await sendBatch([{to, name: 'teste', ref: 'teste', kind: 'cliente', template: 'teste-' + tplOf(kind), m}]);
      return json({ok: true, test: true, status: it.status, url: input.showUrl ? it.url : undefined, ...res});
    }
    const exclude: string[] = Array.isArray(input.exclude) ? input.exclude.map((x: string) => String(x).toLowerCase()) : [];
    const {sales: all, prep: prepList} = await targets(exclude);
    const {data: done} = await admin.from('mail_log').select('to_email,template').eq('organization_id', ORG).eq('kind', 'cliente').in('template', [T_INVITE, T_FIX, T_PREP]).in('status', ['enviando', 'enviado', 'entregue', 'aberto', 'incerto']);
    const sentTo = new Set((done || []).map((r: any) => String(r.to_email).toLowerCase() + '|' + r.template));
    const checks = all.length ? await portal('check', all.map(t => ({email: t.email, saleRefs: t.saleRefs}))) : [];
    const statusOf = new Map(checks.map(c => [c.email, c.status]));
    const plan = [...all.map(t => ({...t, status: statusOf.get(t.email), kind: (statusOf.get(t.email) === 'has_login' ? 'fix' : 'invite') as Kind}))
      .filter(t => t.status === 'has_login' || t.status === 'invite'),
      ...prepList.map(t => ({...t, status: 'prep', kind: 'prep' as Kind}))];
    const pending = plan.filter(t => !sentTo.has(t.email + '|' + tplOf(t.kind)));
    if (input.mode === 'preview') return json({ok: true, total: plan.length, pending: pending.length,
      invite: pending.filter(t => t.kind === 'invite').map(t => ({email: t.email, name: t.name, sales: t.saleRefs})),
      fix: pending.filter(t => t.kind === 'fix').map(t => ({email: t.email, name: t.name, sales: t.saleRefs})),
      prep: pending.filter(t => t.kind === 'prep').map(t => ({email: t.email, name: t.name}))});
    if (input.mode !== 'send') return json({error: 'Modo inválido'}, 400);
    if (!pending.length) return json({ok: true, sent: 0, message: 'Todos já receberam.'});
    const inv = pending.filter(t => t.kind === 'invite');
    const urls = new Map((inv.length ? await portal('invite', inv.map(t => ({email: t.email, saleRefs: t.saleRefs}))) : []).map(i => [i.email, i.url]));
    const items = pending.filter(t => t.kind !== 'invite' || urls.get(t.email)).map(t => ({to: t.email, name: t.name, ref: t.ids[0], kind: 'cliente', template: tplOf(t.kind), m: emailFor(t.kind, t.name, t.kind === 'invite' ? urls.get(t.email)! : APP)}));
    return json({ok: true, ...(await sendBatch(items)), skipped: pending.length - items.length});
  } catch (e) {
    return json({error: (e as Error).message || 'Falha no envio'}, 500);
  }
});
