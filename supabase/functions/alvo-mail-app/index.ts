// Comunicado "App ALVO atualizado": passo a passo para instalar/atualizar o aplicativo.
// Mesmo visual dos modelos do setor de e-mails (templates.ts do alvo-mail), mesmo remetente e registro em mail_log.
// Chamado só pelo banco (pg_net) com o segredo do cron. Modos: preview | test | send (não repete quem já recebeu).
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false}});
const FROM = 'ALVO Investimentos <suporte@alvoinvestimentos.com>';
const APP = 'https://www.alvoinvestimentos.com.br/meu-app';
const WHATS = 'https://wa.me/5565992663782';
const ORG = 'ORG-000001', TEMPLATE = 'app-acesso';
const SUBJECT = 'Seu App ALVO foi atualizado: veja como acessar';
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

function emailFor(name: string) {
  const first = esc((name || '').trim().split(/\s+/)[0] || 'Cliente');
  const content =
    '<p style="margin:0 0 16px;' + F + ';font-size:17px;color:' + C.ink + '">Olá, <b>' + first + '</b>!</p>' +
    p('Atualizamos o <b>App ALVO</b>. Agora as informações da sua cota vêm direto do sistema da ALVO: parcelas confirmadas, agenda e resultados das assembleias, e as suas solicitações de boleto e lance, tudo em um só lugar.') +
    p('Para que tudo funcione no seu celular, siga o passo a passo abaixo. Leva menos de um minuto.') +
    '<div style="margin:22px 0 6px">' + button('Abrir o App ALVO', APP) + '</div>' +
    '<div style="' + F + ';font-size:12.5px;color:' + C.muted + ';text-align:center;margin:8px 0 4px">ou digite no navegador: ' + link + '</div>' +
    '<div style="' + F + ';font-size:11px;letter-spacing:2px;color:' + C.gold + ';font-weight:700;margin:28px 0 4px">JÁ TINHA O APP NO CELULAR? ATUALIZE ASSIM</div>' +
    steps('Atualizar o aplicativo', '🔄', [
      'Feche o App ALVO por completo (arraste-o para fora da lista de apps abertos).',
      'Pressione e segure o ícone antigo da ALVO e toque em ' + b('Remover app') + ' (iPhone) ou ' + b('Desinstalar') + ' (Android). Seus dados não se perdem: ficam guardados na ALVO.',
      'Instale de novo seguindo os passos do seu celular logo abaixo.'
    ]) +
    '<div style="' + F + ';font-size:11px;letter-spacing:2px;color:' + C.gold + ';font-weight:700;margin:28px 0 4px">COMO INSTALAR</div>' +
    steps('iPhone (use o Safari)', '🍎', [
      'Abra o ' + b('Safari') + ' e acesse ' + link + '.',
      'Toque no botão ' + b('Compartilhar') + ' (o quadrado com a seta para cima).',
      'Role as opções e toque em ' + b('Adicionar à Tela de Início') + ' e depois em ' + b('Adicionar') + '.',
      'Abra pelo novo ícone da ALVO e entre com o seu e-mail e senha.'
    ]) +
    steps('Android (use o Chrome)', '🤖', [
      'Abra o ' + b('Chrome') + ' e acesse ' + link + '.',
      'Toque nos ' + b('três pontinhos (⋮)') + ' no canto superior direito.',
      'Toque em ' + b('Instalar app') + ' ou ' + b('Adicionar à tela inicial') + ' e confirme.',
      'Abra pelo novo ícone da ALVO e entre com o seu e-mail e senha.'
    ]) +
    note('No computador', 'Basta acessar ' + link + ' no navegador e entrar com o seu e-mail e senha.') +
    note('Esqueceu a senha?', 'Na tela de entrada, toque em ' + b('Esqueci minha senha') + ', informe o seu e-mail e siga o link que vamos enviar. Confira também a caixa de spam.') +
    note('Ainda não tem acesso ao app?', 'Responda este e-mail ou chame a gente no WhatsApp. A equipe ALVO libera o seu cadastro.') +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0"><tr><td align="center" style="border:1px solid ' + C.line + ';border-radius:16px;padding:24px 18px">' +
      '<div style="' + SERIF + ';font-size:19px;color:' + C.green + ';margin-bottom:16px">Precisa de ajuda para instalar?</div>' +
      button('Falar com o suporte no WhatsApp', WHATS) + '</td></tr></table>' +
    quote('Sua cota na palma da mão, com a ALVO ao seu lado em cada etapa.') +
    '<p style="margin:26px 0 0;' + F + ';font-size:15px;color:' + C.ink2 + '">Seguimos juntos, um compromisso de cada vez.<br><b style="color:' + C.green + '">Equipe de Relacionamento ALVO</b></p>';
  const html = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>' + esc(SUBJECT) + '</title></head>' +
    '<body style="margin:0;padding:0;background:#ECE7DC;-webkit-text-size-adjust:100%">' +
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">Atualize ou instale o App ALVO em menos de um minuto: passo a passo para iPhone e Android.&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ECE7DC" style="background:#ECE7DC"><tr><td align="center" style="padding:28px 12px">' +
    '<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:#FFFFFF;border-radius:22px;overflow:hidden;box-shadow:0 18px 50px rgba(6,38,31,.16)">' +
    '<tr><td bgcolor="' + C.deep + '" style="background:' + C.deep + ';background-image:linear-gradient(140deg,' + C.deep + ' 0%,' + C.green + ' 62%,' + C.green2 + ' 100%);padding:26px 36px 0">' +
     '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td>' + logo(140) + '</td><td align="right" style="' + F + ';font-size:10.5px;font-weight:700;letter-spacing:2.4px;color:' + C.gold2 + '">APP ALVO ATUALIZADO</td></tr></table>' +
     '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:34px 0 34px">' +
      '<div style="width:62px;height:62px;line-height:62px;text-align:center;border-radius:18px;background:rgba(226,190,132,.14);border:1px solid rgba(226,190,132,.45);font-size:30px">📲</div>' +
      '<h1 style="margin:20px 0 0;' + SERIF + ';font-weight:400;font-size:32px;line-height:1.2;color:#FFF9EC">Seu App ALVO está de cara nova</h1>' +
      '<p style="margin:12px 0 0;' + F + ';font-size:16px;line-height:1.6;color:#CFE2D9">Atualize ou instale novamente e acompanhe suas cotas, assembleias e solicitações.</p>' +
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
  const text = 'Olá, ' + (name || 'Cliente') + '!\n\nAtualizamos o App ALVO. Acesse: ' + APP + '\n\n' +
    'JÁ TINHA O APP? Feche o app, remova o ícone antigo (pressione e segure > Remover app/Desinstalar) e instale de novo.\n\n' +
    'iPhone (Safari): abra ' + APP + ' > Compartilhar > Adicionar à Tela de Início > Adicionar. Entre com seu e-mail e senha.\n' +
    'Android (Chrome): abra ' + APP + ' > três pontinhos (⋮) > Instalar app / Adicionar à tela inicial. Entre com seu e-mail e senha.\n' +
    'Computador: acesse o endereço no navegador.\n\nEsqueceu a senha? Toque em "Esqueci minha senha" na tela de entrada.\n' +
    'Ainda não tem acesso? Responda este e-mail ou fale no WhatsApp: ' + WHATS + '\n\nEquipe de Relacionamento ALVO\nsuporte@alvoinvestimentos.com';
  return {html, text};
}

async function resendKey() { const {data} = await admin.rpc('mail_resend_key'); return String(data || '').trim(); }

// todos os clientes do CRM com e-mail válido, um envio por e-mail
async function audience() {
  const {data, error} = await admin.from('clients').select('id,name,email,created_at').eq('organization_id', ORG).order('created_at');
  if (error) throw error;
  const seen = new Set<string>(), out: {id: string; name: string; email: string}[] = [];
  let invalid = 0;
  for (const c of data || []) {
    const e = String(c.email || '').trim().toLowerCase();
    if (!okEmail(e)) { invalid++; continue; }
    if (seen.has(e)) continue;
    seen.add(e); out.push({id: c.id, name: c.name || 'Cliente', email: e});
  }
  return {list: out, invalid, total: (data || []).length};
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({error: 'Método não suportado'}, 405);
  const {data: sec} = await admin.rpc('mail_cron_secret');
  if (!sec || req.headers.get('x-cron-secret') !== sec) return json({error: 'negado'}, 403);
  let input: any; try { input = await req.json(); } catch { return json({error: 'inválido'}, 400); }
  try {
    const aud = await audience();
    if (input.mode === 'preview') return json({ok: true, subject: SUBJECT, recipients: aud.list.length, clients: aud.total, invalid: aud.invalid, html: emailFor(aud.list[0]?.name || 'Cliente').html});
    const key = await resendKey();
    if (!key) throw new Error('Chave do Resend não configurada');
    let targets = aud.list;
    if (input.mode === 'test') {
      const to = String(input.to || '').trim().toLowerCase();
      if (!okEmail(to)) throw new Error('E-mail de teste inválido');
      targets = [{id: 'teste', name: String(input.name || 'Cliente ALVO'), email: to}];
    } else if (input.mode === 'send') {
      const {data: done} = await admin.from('mail_log').select('to_email').eq('organization_id', ORG).eq('template', TEMPLATE).eq('kind', 'cliente').in('status', ['enviando', 'enviado', 'entregue', 'aberto', 'incerto']);
      const already = new Set((done || []).map((r: any) => String(r.to_email).toLowerCase()));
      targets = aud.list.filter(c => !already.has(c.email));
    } else return json({error: 'Modo inválido'}, 400);
    if (!targets.length) return json({ok: true, sent: 0, message: 'Todos os clientes já receberam este comunicado.'});
    let sent = 0;
    const failed: string[] = [];
    for (let i = 0; i < targets.length; i += 100) {
      const part = targets.slice(i, i + 100);
      const ins = await admin.from('mail_log').insert(part.map(c => ({organization_id: ORG, kind: 'cliente', template: input.mode === 'test' ? 'teste-' + TEMPLATE : TEMPLATE, ref_id: c.id, to_name: c.name, to_email: c.email,
        subject: SUBJECT, body: 'Comunicado: App ALVO atualizado (passo a passo de instalação)', status: 'enviando', sent_by: 'Suporte ALVO'}))).select('id');
      if (ins.error) throw ins.error;
      const ids = ins.data.map((r: any) => r.id);
      const r = await fetch('https://api.resend.com/emails/batch', {method: 'POST', signal: AbortSignal.timeout(20000),
        headers: {Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': 'alvo-app-' + ids[0]},
        body: JSON.stringify(part.map(c => { const m = emailFor(c.name); return {from: FROM, to: [c.email], subject: SUBJECT, html: m.html, text: m.text}; }))});
      const res = await r.json().catch(() => ({}));
      if (!r.ok) {
        await admin.from('mail_log').update({status: r.status < 500 ? 'falhou' : 'incerto', error: 'Resend ' + r.status + ': ' + (res?.message || 'erro'), updated_at: new Date().toISOString()}).in('id', ids);
        failed.push(...part.map(c => c.email)); continue;
      }
      const data = Array.isArray(res?.data) ? res.data : [];
      for (let k = 0; k < ids.length; k++) {
        const id = data[k]?.id;
        await admin.from('mail_log').update(id ? {status: 'enviado', provider_id: id, updated_at: new Date().toISOString()} : {status: 'incerto', error: 'Resend não confirmou', updated_at: new Date().toISOString()}).eq('id', ids[k]);
        if (id) sent++; else failed.push(part[k].email);
      }
    }
    return json({ok: true, sent, failed: failed.length, recipients: targets.length});
  } catch (e) {
    return json({error: (e as Error).message || 'Falha no envio'}, 500);
  }
});
