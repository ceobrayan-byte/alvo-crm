// Feedback de assembleia (resultado por grupo) para os clientes com cota efetivada em cada grupo,
// com o passo a passo para ver no App ALVO. Mesmo visual e remetente dos modelos do CRM; registra em mail_log.
// Chamado só pelo banco (pg_net) com o segredo do cron. Modos: preview | test | send (não repete por cliente e lote).
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false}});
const FROM = 'ALVO Investimentos <suporte@alvoinvestimentos.com>';
const APP = 'https://www.alvoinvestimentos.com.br/meu-app';
const ORG = 'ORG-000001', TEMPLATE = 'feedback-assembleia';
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), {status: s, headers: {'Content-Type': 'application/json'}});
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c] || c));
const okEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e || '');
const norm = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/^0+/, '');
const br = (d: string) => String(d).slice(0, 10).split('-').reverse().join('/');
const pct = (v: unknown) => v == null || v === '' ? '—' : Number(v).toLocaleString('pt-BR', {maximumFractionDigits: 2}) + '%';
const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];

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


type Asm = {id: string; adm: string; grp: string; held_on: string; min_bid: number | null; max_bid: number | null; summary: string | null; details: any};
type Client = {id: string; name: string; email: string; groups: {adm: string; grp: string; quotas: string[]}[]};

const stat = (l: string, v: string) => '<td width="33%" valign="top" style="padding:4px"><div style="background:' + C.deep + ';border-radius:12px;padding:12px 8px;text-align:center"><div style="' + F + ';font-size:21px;font-weight:700;color:' + C.gold2 + '">' + v + '</div><div style="' + F + ';font-size:10.5px;letter-spacing:1px;color:#BFD3C9;text-transform:uppercase;margin-top:2px">' + l + '</div></div></td>';
function block(a: Asm, quotas: string[]) {
  const d = a.details || {};
  const livre = d.free == null ? '—' : String(d.free) + (d.freeMinPct != null ? ' · ' + (d.freeMinPct === d.freeMaxPct ? pct(d.freeMinPct) : pct(d.freeMinPct) + ' a ' + pct(d.freeMaxPct)) : '');
  const lines: [string, string][] = [['Lance livre', livre]];
  if (d.limited != null) lines.push(['Lance limitado', String(d.limited) + (d.limitedMinPct != null ? ' · ' + pct(d.limitedMinPct) + ' a ' + pct(d.limitedMaxPct) : '')]);
  if (d.fixed != null) lines.push(['Lance fixo', String(d.fixed) + (Array.isArray(d.fixedPct) && d.fixedPct.length ? ' · ' + d.fixedPct.map(pct).join(' e ') : '')]);
  if (d.freeOffers != null) lines.push(['Ofertas de lance livre', Number(d.freeOffers).toLocaleString('pt-BR')]);
  if (d.fixedOffers != null) lines.push(['Ofertas de lance fixo', Number(d.fixedOffers).toLocaleString('pt-BR')]);
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 0;border:1px solid ' + C.line + ';border-radius:16px"><tr><td style="padding:20px 18px">' +
    '<div style="' + F + ';font-size:11px;letter-spacing:2px;color:' + C.gold + ';font-weight:700">RESULTADO OFICIAL · ' + esc(a.adm.toUpperCase()) + ' · GRUPO ' + esc(a.grp) + ' · ' + br(a.held_on) + '</div>' +
    '<div style="' + F + ';font-size:13.5px;color:' + C.ink2 + ';margin-top:6px">' + (quotas.length > 1 ? 'Suas cotas' : 'Sua cota') + ' neste grupo: <b style="color:' + C.green + '">' + esc(quotas.join(', ')) + '</b></div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0 6px"><tr>' + stat('Sorteio', String(d.draw ?? '—')) + stat('Lances', String(d.bid ?? '—')) + stat('Total', String((Number(d.draw) || 0) + (Number(d.bid) || 0))) + '</tr></table>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px">' + lines.map(([k, v]) => '<tr><td style="' + F + ';font-size:13.5px;color:' + C.muted + ';padding:5px 0;border-bottom:1px solid ' + C.line + '">' + k + '</td><td align="right" style="' + F + ';font-size:13.5px;font-weight:700;color:' + C.green + ';padding:5px 0;border-bottom:1px solid ' + C.line + '">' + esc(v) + '</td></tr>').join('') + '</table>' +
    '</td></tr></table>';
}
function emailFor(c: Client, asms: Asm[]) {
  const first = esc((c.name || '').trim().split(/\s+/)[0] || 'Cliente');
  const mine = asms.map(a => ({a, q: c.groups.find(g => norm(g.adm) === norm(a.adm) && norm(g.grp) === norm(a.grp))})).filter(x => x.q);
  const mes = MESES[Number(mine[0].a.held_on.slice(5, 7)) - 1];
  const subject = mine.length === 1 ? 'Resultado da assembleia de ' + mes + ': ' + mine[0].a.adm + ' · grupo ' + mine[0].a.grp : 'Resultado das assembleias de ' + mes + ' dos seus grupos';
  let content = '<p style="margin:0 0 16px;' + F + ';font-size:17px;color:' + C.ink + '">Olá, <b>' + first + '</b>!</p>' +
    p((mine.length === 1 ? 'A assembleia de ' + mes + ' do seu grupo aconteceu' : 'As assembleias de ' + mes + ' dos seus grupos aconteceram') + ' e o resultado oficial já chegou. Confira o resumo abaixo e veja todos os detalhes no <b>App ALVO</b>.');
  content += mine.map(x => block(x.a, x.q!.quotas)).join('');
  content += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0 0"><tr><td style="background:' + C.ivory + ';border-radius:14px;padding:16px 20px;' + F + ';font-size:14px;line-height:1.6;color:' + C.green + '"><b>A administradora divulga o resultado por grupo.</b> Se a sua cota tiver sido contemplada, a equipe ALVO confirma com a administradora e entra em contato com você para os próximos passos. Enquanto isso, sua cota segue ativa e participando das próximas assembleias.</td></tr></table>';
  content += '<div style="' + F + ';font-size:11px;letter-spacing:2px;color:' + C.gold + ';font-weight:700;margin:28px 0 4px">VEJA TUDO NO APP ALVO</div>' +
    steps('Como encontrar o resultado', '📲', [
      'Abra o ' + b('App ALVO') + ' no celular ou acesse ' + link + '.',
      'Entre com o seu e-mail e senha.',
      'Toque em ' + b('Assembleias') + ' e depois em ' + b('Resultados e histórico') + '.',
      'Ali ficam este resultado, os anteriores do seu grupo e a agenda das próximas assembleias.'
    ]) +
    '<div style="margin:24px 0 4px">' + button('Ver o resultado no App ALVO', APP) + '</div>' +
    note('Ainda não tem o app no celular?', 'Abra o link acima no Safari (iPhone) ou no Chrome (Android) e toque em ' + b('Adicionar à Tela de Início') + ' ou ' + b('Instalar app') + '. Se ainda não tiver acesso, responda este e-mail.') +
    quote('Informação clara é o melhor aliado de uma boa estratégia.') +
    '<p style="margin:26px 0 0;' + F + ';font-size:15px;color:' + C.ink2 + '">Seguimos juntos, um compromisso de cada vez.<br><b style="color:' + C.green + '">Equipe de Relacionamento ALVO</b></p>' +
    '<p style="margin:14px 0 0;' + F + ';font-size:11.5px;line-height:1.5;color:' + C.muted + '">Resultado agregado por grupo, conforme relatório da administradora. Não confirma contemplação individual.</p>';
  const head = mine.length === 1 ? mine[0].a.adm + ' · Grupo ' + mine[0].a.grp + ' · ' + br(mine[0].a.held_on) : mine.map(x => x.a.adm + ' ' + x.a.grp).join(' · ');
  const html = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>' + esc(subject) + '</title></head>' +
    '<body style="margin:0;padding:0;background:#ECE7DC;-webkit-text-size-adjust:100%">' +
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">O resultado oficial da assembleia de ' + mes + ' chegou. Veja o resumo e os detalhes no App ALVO.&#847;&zwnj;&nbsp;</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ECE7DC" style="background:#ECE7DC"><tr><td align="center" style="padding:28px 12px">' +
    '<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:#FFFFFF;border-radius:22px;overflow:hidden;box-shadow:0 18px 50px rgba(6,38,31,.16)">' +
    '<tr><td bgcolor="' + C.deep + '" style="background:' + C.deep + ';background-image:linear-gradient(140deg,' + C.deep + ' 0%,' + C.green + ' 62%,' + C.green2 + ' 100%);padding:26px 36px 0">' +
     '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td>' + logo(140) + '</td><td align="right" style="' + F + ';font-size:10.5px;font-weight:700;letter-spacing:2.4px;color:' + C.gold2 + '">RESULTADO DA ASSEMBLEIA</td></tr></table>' +
     '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:34px 0 34px">' +
      '<div style="width:62px;height:62px;line-height:62px;text-align:center;border-radius:18px;background:rgba(226,190,132,.14);border:1px solid rgba(226,190,132,.45);font-size:30px">📊</div>' +
      '<h1 style="margin:20px 0 0;' + SERIF + ';font-weight:400;font-size:32px;line-height:1.2;color:#FFF9EC">O resultado da sua assembleia chegou!</h1>' +
      '<p style="margin:12px 0 0;' + F + ';font-size:16px;line-height:1.6;color:#CFE2D9">' + esc(head) + '. Confira o resumo e veja tudo no App ALVO.</p>' +
     '</td></tr></table></td></tr>' +
    '<tr><td style="height:5px;line-height:5px;font-size:0;background:' + C.gold + ';background-image:linear-gradient(90deg,' + C.gold + ',' + C.gold2 + ',' + C.gold + ')">&nbsp;</td></tr>' +
    '<tr><td style="padding:34px 36px 36px">' + content + '</td></tr>' +
    '<tr><td bgcolor="' + C.deep + '" style="background:' + C.deep + ';padding:28px 36px">' +
     '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td valign="middle">' + logo(110) + '<div style="' + F + ';font-size:12px;color:' + C.gold2 + ';margin-top:10px;letter-spacing:.5px">Estratégia. Capital. Crescimento.</div></td>' +
     '<td align="right" valign="middle" style="' + F + ';font-size:12px;line-height:1.7;color:#BFD3C9">Atendimento<br><a href="mailto:suporte@alvoinvestimentos.com" style="color:#FFF9EC;text-decoration:none;font-weight:600">suporte@alvoinvestimentos.com</a></td></tr></table>' +
     '<div style="border-top:1px solid rgba(226,190,132,.2);margin-top:18px;padding-top:14px;' + F + ';font-size:11px;line-height:1.6;color:#8FB0A4">Você recebe este e-mail porque possui uma cota acompanhada pela ALVO Investimentos.</div>' +
    '</td></tr></table>' +
    '<div style="' + F + ';font-size:11px;color:#9A9384;margin-top:14px">© ALVO Investimentos</div>' +
    '</td></tr></table></body></html>';
  const text = 'Olá, ' + (c.name || 'Cliente') + '!\n\nO resultado oficial da assembleia de ' + mes + ' chegou.\n\n' +
    mine.map(x => x.a.adm + ' · Grupo ' + x.a.grp + ' · ' + br(x.a.held_on) + ' (sua cota: ' + x.q!.quotas.join(', ') + ')\n' + (x.a.summary || '')).join('\n\n') +
    '\n\nA administradora divulga o resultado por grupo. Se a sua cota tiver sido contemplada, a equipe ALVO entra em contato.\n\n' +
    'Veja no App ALVO: ' + APP + ' > Assembleias > Resultados e histórico.\n\nEquipe de Relacionamento ALVO\nsuporte@alvoinvestimentos.com';
  return {subject, html, text};
}

async function load(ids: string[]) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 30) throw new Error('Informe as assembleias');
  const {data: asms, error} = await admin.from('assemblies').select('id,adm,grp,held_on,min_bid,max_bid,summary,details').eq('organization_id', ORG).in('id', ids);
  if (error) throw error;
  if (!asms?.length || asms.length !== new Set(ids).size) throw new Error('Assembleia não encontrada');
  const {data: cases, error: e2} = await admin.from('op_cases').select('customer_id,admin,grp,quota').eq('organization_id', ORG).eq('status', 'Efetivado').not('rule_id', 'is', null).not('sale_date', 'is', null).is('returned_at', null);
  if (e2) throw e2;
  const keys = new Set((asms as Asm[]).map(a => norm(a.adm) + '|' + norm(a.grp)));
  const rel = (cases || []).filter((c: any) => c.customer_id && keys.has(norm(c.admin) + '|' + norm(c.grp)));
  const ids2 = [...new Set(rel.map((c: any) => c.customer_id))];
  const {data: cls, error: e3} = ids2.length ? await admin.from('clients').select('id,name,email').in('id', ids2) : {data: [], error: null};
  if (e3) throw e3;
  const byEmail = new Map<string, Client>();
  let invalid = 0;
  for (const k of cls || []) {
    const e = String(k.email || '').trim().toLowerCase();
    if (!okEmail(e)) { invalid++; continue; }
    const c = byEmail.get(e) || {id: k.id, name: k.name || 'Cliente', email: e, groups: []};
    for (const r of rel.filter((x: any) => x.customer_id === k.id)) {
      let g = c.groups.find(g => norm(g.adm) === norm(r.admin) && norm(g.grp) === norm(r.grp));
      if (!g) { g = {adm: r.admin, grp: r.grp, quotas: []}; c.groups.push(g); }
      if (!g.quotas.includes(r.quota)) g.quotas.push(r.quota);
    }
    byEmail.set(e, c);
  }
  return {asms: asms as Asm[], clients: [...byEmail.values()], invalid};
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({error: 'Método não suportado'}, 405);
  const {data: sec} = await admin.rpc('mail_cron_secret');
  if (!sec || req.headers.get('x-cron-secret') !== sec) return json({error: 'negado'}, 403);
  let input: any; try { input = await req.json(); } catch { return json({error: 'inválido'}, 400); }
  try {
    const {asms, clients, invalid} = await load(input.ids);
    const batch = 'lote:' + [...input.ids].sort().join(',');
    if (input.mode === 'preview') {
      const multi = clients.find(c => c.groups.length > 1) || clients[0];
      return json({ok: true, recipients: clients.length, invalid,
        perGroup: asms.map(a => ({adm: a.adm, grp: a.grp, date: a.held_on, clients: clients.filter(c => c.groups.some(g => norm(g.adm) === norm(a.adm) && norm(g.grp) === norm(a.grp))).length})),
        sample: clients.slice(0, 1).concat(multi ? [multi] : []).map(c => ({first: c.name.split(' ')[0], groups: c.groups, subject: emailFor(c, asms).subject})),
        html: multi ? emailFor(multi, asms).html : null});
    }
    const {data: keyData} = await admin.rpc('mail_resend_key');
    const key = String(keyData || '').trim();
    if (!key) throw new Error('Chave do Resend não configurada');
    let targets = clients;
    if (input.mode === 'test') {
      const to = String(input.to || '').trim().toLowerCase();
      if (!okEmail(to)) throw new Error('E-mail de teste inválido');
      const base = clients.find(c => c.groups.length > 1) || clients[0];
      targets = [{...base, id: 'teste', email: to}];
    } else if (input.mode === 'send') {
      const {data: done} = await admin.from('mail_log').select('to_email').eq('organization_id', ORG).eq('template', TEMPLATE).eq('body', batch).in('status', ['enviando', 'enviado', 'entregue', 'aberto', 'incerto']);
      const already = new Set((done || []).map((r: any) => String(r.to_email).toLowerCase()));
      targets = clients.filter(c => !already.has(c.email));
    } else return json({error: 'Modo inválido'}, 400);
    if (!targets.length) return json({ok: true, sent: 0, message: 'Todos já receberam este lote.'});
    const ins = await admin.from('mail_log').insert(targets.map(c => ({organization_id: ORG, kind: 'cliente', template: input.mode === 'test' ? 'teste-' + TEMPLATE : TEMPLATE, ref_id: c.id, to_name: c.name, to_email: c.email,
      subject: emailFor(c, asms).subject, body: batch, event_date: asms.map(a => a.held_on).sort()[0], status: 'enviando', sent_by: 'Suporte ALVO'}))).select('id');
    if (ins.error) throw ins.error;
    const ids = ins.data.map((r: any) => r.id);
    const r = await fetch('https://api.resend.com/emails/batch', {method: 'POST', signal: AbortSignal.timeout(20000),
      headers: {Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': 'alvo-fb-' + ids[0]},
      body: JSON.stringify(targets.map(c => { const m = emailFor(c, asms); return {from: FROM, to: [c.email], subject: m.subject, html: m.html, text: m.text}; }))});
    const res = await r.json().catch(() => ({}));
    let sent = 0;
    if (!r.ok) {
      await admin.from('mail_log').update({status: r.status < 500 ? 'falhou' : 'incerto', error: 'Resend ' + r.status + ': ' + (res?.message || 'erro'), updated_at: new Date().toISOString()}).in('id', ids);
      return json({error: 'Resend ' + r.status + ': ' + (res?.message || 'erro')}, 502);
    }
    const data = Array.isArray(res?.data) ? res.data : [];
    const okEmails = new Set<string>();
    for (let k = 0; k < ids.length; k++) {
      const id = data[k]?.id;
      await admin.from('mail_log').update(id ? {status: 'enviado', provider_id: id, updated_at: new Date().toISOString()} : {status: 'incerto', error: 'Resend não confirmou', updated_at: new Date().toISOString()}).eq('id', ids[k]);
      if (id) { sent++; okEmails.add(targets[k].email); }
    }
    if (input.mode === 'send') for (const a of asms) {
      const n = clients.filter(c => okEmails.has(c.email) && c.groups.some(g => norm(g.adm) === norm(a.adm) && norm(g.grp) === norm(a.grp))).length;
      const {data: cur} = await admin.from('assemblies').select('sent').eq('id', a.id).single();
      await admin.from('assemblies').update({sent: (cur?.sent || 0) + n}).eq('id', a.id);
    }
    return json({ok: true, sent, recipients: targets.length});
  } catch (e) {
    return json({error: (e as Error).message || 'Falha no envio'}, 500);
  }
});
