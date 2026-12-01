/* ===== Bloco Financeiro / Comissões (cópia das regras do Floot) ===== */
const FIN={d:null,loading:false,orgFor:null,tab:null,month:null,open:null,sOpen:null,seller:'all',status:'all',q:''};
async function finLoad(force){
  if(FIN.loading||(FIN.d&&!force&&FIN.orgFor===S.orgId))return;
  FIN.loading=true;
  try{FIN.d=await rpc('crm_fin_list',{p_org:S.orgId});FIN.orgFor=S.orgId}catch(e){fail(e)}
  finally{FIN.loading=false;if(S.view==='financeiro')refresh()}
}
const finEv=e=>{const m=/^Parcela (\d+)$/.exec(e.event||'');if(!m)return e.event;const tot=FIN.d.events.filter(x=>x.case_id===e.case_id&&x.kind===e.kind&&/^Parcela /.test(x.event)).length;return`Parcela ${m[1]} de ${tot}`};
const fMon=d=>d?String(d).slice(5,7)+'/'+String(d).slice(0,4):'—';
const fN=v=>Number(v||0);
const fSum=(a,f)=>a.reduce((s,x)=>s+fN(f(x)),0);
const finBd=s=>`<span class="bd ${s==='Prevista'?'mute':'ok'}">${s}</span>`;
const finKey=e=>e.due_month?String(e.due_month).slice(0,7):'sem';
const finKL=k=>k==='sem'?'Sem competência':k.slice(5,7)+'/'+k.slice(0,4);
/* mês de referência: o recebimento cai dia 15; a partir do dia 25 a tela já passa para o mês seguinte */
function finRefMonth(){const d=new Date(Date.now()-4*3600e3);let y=d.getUTCFullYear(),m=d.getUTCMonth();if(d.getUTCDate()>=25){m++;if(m>11){m=0;y++}}return y+'-'+String(m+1).padStart(2,'0')}
const finName=id=>{const u=O().users.find(x=>x.id===id);return u?(u.role==='Proprietário'?'Escritório · '+fname(u.name):u.name):'—'};
function finRows(kind){
  const d=FIN.d;if(!d)return[];const q=nrm(FIN.q);
  return d.events.filter(e=>e.kind===kind&&finKey(e)===FIN.month&&(FIN.seller==='all'||e.seller_user_id===FIN.seller)&&(FIN.status==='all'||e.status===FIN.status)&&(!q||nrm(e.client_name).includes(q)||nrm(e.quota).includes(q)||nrm(e.grp).includes(q)));
}
function finToolbar(kind){
  const ks=[...new Set(FIN.d.events.filter(e=>e.kind===kind).map(finKey).concat([finRefMonth(),FIN.month]))].sort((a,b)=>a==='sem'?1:b==='sem'?-1:a<b?-1:1);
  return`<div class="row wrap"><label class="sm muted" style="display:flex;align-items:center;gap:8px">Competência<select class="in" style="width:150px" data-chg="fin-month" aria-label="Competência">${ks.map(k=>`<option value="${k}" ${FIN.month===k?'selected':''}>${finKL(k)}</option>`).join('')}</select></label>
  ${FIN.d.office?`<select class="in" style="width:220px" data-chg="fin-seller" aria-label="Vendedor">${finSellerOpts(kind)}</select>`:''}
  <select class="in" style="width:160px" data-chg="fin-status" aria-label="Situação"><option value="all">Todas as situações</option>${['Prevista',kind==='ALVO'?'Recebida':'Paga'].map(s=>`<option ${FIN.status===s?'selected':''}>${s}</option>`).join('')}</select>
  <label class="search" style="max-width:280px">${ic('search')}<input class="in" style="border:0;background:transparent;height:34px;padding:0" id="finq" placeholder="Cliente, grupo ou cota" value="${esc(FIN.q)}"></label>
  <button class="btn sm end" data-act="fin-export" data-id="${kind}">${ic('download')}Exportar CSV</button></div>`;
}
function finSellerOpts(kind){
  const by={};FIN.d.events.filter(e=>e.kind===kind&&finKey(e)===FIN.month).forEach(e=>{by[e.seller_user_id]=(by[e.seller_user_id]||0)+1});
  if(FIN.seller!=='all'&&!by[FIN.seller])by[FIN.seller]=0;
  return'<option value="all">Todos os vendedores</option>'+Object.entries(by).sort((a,b)=>finName(a[0]).localeCompare(finName(b[0]))).map(([id,n])=>`<option value="${esc(id)}" ${FIN.seller===id?'selected':''}>${esc(finName(id))} (${n})</option>`).join('');
}
/* repasses: quanto cada vendedor tem a receber na competência escolhida */
function finBySeller(){
  if(!FIN.d.office)return'';
  const by={};FIN.d.events.filter(e=>e.kind==='VENDEDOR'&&finKey(e)===FIN.month).forEach(e=>{const r=by[e.seller_user_id]=by[e.seller_user_id]||{prev:0,real:0};if(e.status==='Prevista')r.prev+=fN(e.amount);else r.real+=fN(e.actual_amount)});
  const rows=Object.entries(by).sort((a,b)=>(b[1].prev+b[1].real)-(a[1].prev+a[1].real));
  if(rows.length<2)return'';
  return`<div class="row wrap" style="gap:6px">${rows.map(([id,r])=>`<button class="chip ${FIN.seller===id?'on':''}" data-act="fin-pick" data-id="${esc(id)}" title="Pago ${fBRL(r.real)}">${esc(finName(id))} · a pagar <b class="num">${fBRL(r.prev)}</b></button>`).join('')}</div>`;
}
function finTable(kind){
  const rows=finRows(kind),off=FIN.d.office,alvo=kind==='ALVO',vcol=kind==='VENDEDOR'&&off;
  const prev=fSum(rows.filter(r=>r.status==='Prevista'),r=>r.amount),real=fSum(rows.filter(r=>r.status!=='Prevista'),r=>r.actual_amount);
  const nc=9+(vcol?1:0);
  const detail=e=>{const all=FIN.d.events.filter(x=>x.case_id===e.case_id&&x.kind===kind).sort((a,b)=>a.seq-b.seq);
    return`<tr class="fin-det"><td colspan="${nc}" style="padding:4px 12px 12px 28px;background:color-mix(in srgb,var(--gold) 6%,transparent)"><table class="tbl fin-sub" style="margin:0"><thead><tr><th>Evento</th><th>Competência</th><th>Previsto</th><th>${alvo?'Recebido':'Pago'}</th><th>Situação</th></tr></thead><tbody>${all.map(x=>`<tr style="${x.id===e.id?'font-weight:600':''}"><td class="sm">${esc(finEv(x))}</td><td class="sm">${fMon(x.due_month)}</td><td class="num">${fBRL(x.amount)}</td><td class="num">${x.status==='Prevista'?'—':fBRL(x.actual_amount)+`<div class="xs muted">${fcDate(x.settled_on)}</div>`}</td><td>${finBd(x.status)}</td></tr>`).join('')}</tbody></table></td></tr>`};
  return finToolbar(kind)+(kind==='VENDEDOR'?finBySeller():'')+`<div class="sm muted">${rows.length} lançamento(s) em ${finKL(FIN.month)} · ${alvo||!off?'a receber':'a pagar'} <b class="num">${fBRL(prev)}</b> · ${alvo||!off?'recebido':'pago'} <b class="num">${fBRL(real)}</b> · clique no cliente para ver todas as parcelas</div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Cliente</th>${vcol?'<th>Vendedor</th>':''}<th>Administradora</th><th>Grupo / cota</th><th>Evento</th><th>Competência</th><th>Previsto</th><th>${alvo?'Recebido':'Pago'}</th><th>Situação</th><th></th></tr></thead><tbody>${rows.map(e=>{const op=FIN.open===e.id;
   return`<tr><td><button class="fin-cli" data-act="fin-open" data-id="${e.id}" aria-expanded="${op}" style="display:flex;align-items:center;gap:4px;font-weight:700;text-align:left"><span style="width:14px;display:inline-block;color:var(--gold)">${op?'▾':'▸'}</span>${esc(e.client_name)}</button></td>${vcol?`<td class="sm">${fcUser(e.seller_user_id)}</td>`:''}<td class="sm">${esc(e.adm||'—')}</td><td class="sm">${esc(e.grp||'—')} / ${esc(e.quota||'—')}</td><td class="sm">${esc(finEv(e))}${e.eligible?' <span class="bd ok" title="Mensalidade confirmada">boleto ok</span>':''}</td><td class="sm">${fMon(e.due_month)}</td><td class="num">${fBRL(e.amount)}</td><td class="num">${e.status==='Prevista'?'—':fBRL(e.actual_amount)+`<div class="xs muted">${fcDate(e.settled_on)}${e.reference?' · '+esc(e.reference):''}</div>`}</td><td>${finBd(e.status)}</td><td>${off?(e.status==='Prevista'?`<button class="btn sm" data-act="fin-settle" data-id="${e.id}">${alvo?'Registrar recebimento':'Marcar pago'}</button>`:`<button class="btn sm ghost" data-act="fin-undo" data-id="${e.id}">Desfazer</button>`):''}</td></tr>${op?detail(e):''}`}).join('')||`<tr><td colspan="${nc}"><div class="empty">${FIN.loading?'Carregando…':'Nenhum lançamento nesta competência.'}</div></td></tr>`}</tbody></table></div>`;
}
function finMens(){
  const d=FIN.d,inst={};d.installments.forEach(i=>{(inst[i.case_id]=inst[i.case_id]||{})[i.n]=i});
  const q=nrm(FIN.q);const cs=d.cases.filter(c=>!q||nrm(c.client_name).includes(q));
  return`<div class="sm muted">Boleto confirmado conta como mensalidade do cliente e gera a previsão da comissão. Não é recebimento da ALVO nem repasse ao vendedor. Confirme na ordem 1 a 12.</div>
  <label class="search" style="max-width:320px">${ic('search')}<input class="in" style="border:0;background:transparent;height:34px;padding:0" id="finq" placeholder="Cliente" value="${esc(FIN.q)}"></label>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Cliente</th><th>Cota</th>${Array.from({length:12},(_,i)=>`<th style="text-align:center">${i+1}</th>`).join('')}</tr></thead><tbody>${cs.map(c=>{const m=inst[c.id]||{};const next=Array.from({length:12},(_,i)=>i+1).find(n=>!(m[n]&&m[n].confirmed));const last=[...Array(12).keys()].map(i=>i+1).filter(n=>m[n]&&m[n].confirmed).pop();
   return`<tr><td><b>${esc(c.client_name)}</b><div class="xs muted">${fcUser(c.seller_user_id)}</div></td><td class="sm">${esc(c.adm||'—')}<div class="xs muted">${esc(c.grp||'—')} / ${esc(c.quota||'—')}</div></td>${Array.from({length:12},(_,i)=>{const n=i+1,ok=m[n]&&m[n].confirmed;
    const pd=m[n]&&m[n].paid_on?`Pago em ${String(m[n].paid_on).split('-').reverse().join('/')} · conta ${fMon(m[n].competence)}`:'Confirmada';return`<td style="text-align:center" title="${esc(ok?pd:'')}">${ok&&m[n].competence?`<div class="xs muted">${fMon(m[n].competence)}</div>`:''}${ok?(d.office&&n===last?`<button class="btn sm ghost" title="Desfazer" data-act="fin-inst" data-id="${c.id}" data-n="${n}" data-on="0">${ic('check')}</button>`:`<span class="bd ok">${ic('check')}</span>`):(d.office&&n===next?`<button class="btn sm" data-act="fin-inst" data-id="${c.id}" data-n="${n}" data-on="1">Confirmar</button>`:'<span class="muted">·</span>')}</td>`}).join('')}</tr>`}).join('')||`<tr><td colspan="14"><div class="empty">Nenhuma venda efetivada.</div></td></tr>`}</tbody></table></div>`;
}
/* Regras e acordos: vendedores (clique no nome para definir o percentual por administradora), níveis e catálogo para conferência */
function finRegras(){
  const d=FIN.d,owner=ROLE()==='Proprietário';
  if(owner){caLoad();if(!CA.d)return'<div class="empty">Carregando…</div>'}
  const useCA=owner&&CA.d&&CA.d.owner;
  const sellers=useCA?CA.d.sellers.filter(s=>s.role!=='PROPRIETARIO'):sellersOf().map(u=>({id:u.id,name:u.name,role:u.role==='Coordenador'?'GESTOR':''}));
  const agr=(sid,p)=>useCA?caAgr(sid,p):d.agreements.filter(a=>a.seller_user_id===sid&&a.platform.toLowerCase()===p.toLowerCase()).pop();
  const base=p=>{const k=d.catalog.find(x=>x.platform.toLowerCase()===p.toLowerCase());return k?k.commission_rate*100:null};
  const pct=v=>v==null?'—':(Number(v)||0).toLocaleString('pt-BR',{maximumFractionDigits:3})+'%';
  const canEdit=useCA||d.admin;
  const list=sellers.map(s=>{const op=FIN.sOpen===s.id,n=CA_PLAT.filter(p=>agr(s.id,p)).length;
    return`<tr><td><button class="fin-cli" data-act="fin-sopen" data-id="${esc(s.id)}" aria-expanded="${op}" style="display:flex;align-items:center;gap:4px;font-weight:700"><span style="width:14px;display:inline-block;color:var(--gold)">${op?'▾':'▸'}</span>${esc(s.name)}</button></td><td class="sm muted">${s.role==='GESTOR'?'Coordenador':'Vendedor'}</td><td class="sm">${n?`<span class="bd gold">${n} acordo(s) próprio(s)</span>`:'<span class="muted">padrão das administradoras</span>'}</td></tr>
    ${op?`<tr><td colspan="3" style="padding:4px 12px 12px 28px;background:color-mix(in srgb,var(--gold) 6%,transparent)"><table class="tbl fin-sub" style="margin:0"><thead><tr><th>Administradora</th><th>Padrão</th><th>Percentual do vendedor</th><th>Observação</th><th></th></tr></thead><tbody>${CA_PLAT.map(p=>{const a=agr(s.id,p);
      return`<tr><td class="sm"><b>${esc(p)}</b></td><td class="num sm muted">${pct(base(p))}</td><td class="num">${a?`<b>${pct(a.percent)}</b>`:'<span class="muted">padrão</span>'}</td><td class="xs muted">${a?esc(a.note||''):''}</td><td>${canEdit?`<button class="btn sm" data-act="${useCA?'ca-agr':'fin-agree1'}" data-id="${esc(s.id)}" data-p="${esc(p)}">Definir</button>`:''}</td></tr>`}).join('')}</tbody></table></td></tr>`:''}`}).join('');
  return`<div class="card"><b class="sm">Acordos individuais de comissão</b><div class="xs muted">Clique no nome do vendedor para ver e definir o percentual dele em cada administradora. Novos percentuais valem para vendas a partir de hoje; a receita da ALVO não muda.</div>
   <div class="tbl-wrap" style="margin-top:8px"><table class="tbl"><tbody>${list||'<tr><td><div class="empty">Nenhum vendedor.</div></td></tr>'}</tbody></table></div></div>
  ${useCA?`<details class="card"><summary class="sm"><b>Níveis do coordenador e dos vendedores (bônus por meta)</b></summary><div class="col" style="gap:12px;margin-top:10px">${caTiers()}</div></details>`:''}
  <details class="card"><summary class="sm"><b>Catálogo de regras das administradoras (${d.catalog.length})</b> <span class="muted">· só para conferência</span></summary><div class="tbl-wrap" style="margin-top:10px"><table class="tbl"><thead><tr><th>Regra</th><th>Administradora</th><th>Produto</th><th>Plano</th><th>Comissão base</th><th>Eventos</th></tr></thead><tbody>${d.catalog.map(k=>`<tr><td><b>${esc(k.id)}</b></td><td>${esc(k.platform)}</td><td class="sm">${esc(k.product)}</td><td class="sm">${esc(k.plan)}</td><td class="num">${(k.commission_rate*100).toFixed(2)}%</td><td class="sm">${k.events.length}</td></tr>`).join('')}</tbody></table></div></details>`;
}
/* coordenação: só totais da equipe (sem comissão de cada vendedor) e a faixa do coordenador */
function finCoord(){const c=FIN.d.coord,pol=c.policy||{},ov=pol.override&&typeof pol.override==='object'?pol.override:{};
  const tiers=(Array.isArray(ov.tiers)&&ov.tiers.length?ov.tiers:pol.tiers||[]).slice().sort((a,b)=>a.attainment-b.attainment),below=Number(ov.below_percent??pol.below_percent??0);
  const pctFor=att=>{let p=below;tiers.forEach(t=>{if(att*100>=Number(t.attainment))p=Number(t.percent)});return p};
  const cycles=[];const add=d=>{const k=dxCycle(d);if(!cycles.some(x=>x.key===k.key))cycles.push(k)};add(new Date());(c.team_sales||[]).forEach(x=>add(dxDay(x.date)));cycles.sort((a,b)=>b.start-a.start);
  const fmtP=v=>String(v).replace('.',',')+'%';
  const rows=cycles.map(k=>{const ss=(c.team_sales||[]).filter(x=>{const t=dxDay(x.date);return t>=k.start&&t<=k.end}),team=ss.reduce((a,x)=>a+Number(x.credit||0),0),others=ss.filter(x=>!x.mine).reduce((a,x)=>a+Number(x.credit||0),0),
    g=(c.team_goals||[]).find(x=>String(x.start).slice(0,10)===k.key),goal=g?Number(g.target):0,att=goal?team/goal:0,p=pctFor(att);return{k,team,others,goal,att,p,val:others*p/100}});
  const cur=rows[0];
  return`<div class="sm muted">Você vê o total de crédito da sua equipe e a sua remuneração de coordenação. A comissão de cada vendedor é individual e não aparece aqui.</div>
  <div class="pskpi"><div class="card"><span class="xs muted">Crédito da equipe no ciclo atual</span><b class="num">${esc(dxM(cur.team))}</b><span class="xs muted">${cur.goal?'meta da equipe '+esc(dxM(cur.goal))+' · '+Math.round(cur.att*100)+'%':'sem meta cadastrada'}</span></div>
   <div class="card"><span class="xs muted">Base da coordenação</span><b class="num">${esc(dxM(cur.others))}</b><span class="xs muted">vendas dos seus vendedores</span></div>
   <div class="card"><span class="xs muted">Sua faixa atual</span><b class="num">${fmtP(cur.p)}</b><span class="xs muted">sobre o crédito dos vendedores</span></div>
   <div class="card"><span class="xs muted">Remuneração estimada no ciclo</span><b class="num">${esc(fBRL(Math.round(cur.val*100)/100))}</b><span class="xs muted">a diferença a mais da coordenação</span></div></div>
  <div class="card"><b class="sm">Faixas da coordenação</b><div class="row wrap" style="gap:8px;margin-top:10px"><span class="bd mute">abaixo de ${tiers.length?tiers[0].attainment:100}% da meta: ${fmtP(below)}</span>${tiers.map(t=>`<span class="bd ${cur.att*100>=t.attainment?'ok':'mute'}">a partir de ${t.attainment}%: ${fmtP(t.percent)}</span>`).join('')}</div><div class="xs muted" style="margin-top:8px">Regra definida pelo proprietário. Valores estimados; o pagamento segue o recebimento da administradora.</div></div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Ciclo</th><th>Crédito da equipe</th><th>Meta da equipe</th><th>Atingimento</th><th>Base (vendedores)</th><th>Faixa</th><th>Remuneração estimada</th></tr></thead><tbody>${rows.map(r=>`<tr><td class="sm">${esc(dxCLabel(r.k))}</td><td class="num">${esc(fBRL(r.team))}</td><td class="num">${r.goal?esc(fBRL(r.goal)):'—'}</td><td class="num">${r.goal?Math.round(r.att*100)+'%':'—'}</td><td class="num">${esc(fBRL(r.others))}</td><td class="num">${fmtP(r.p)}</td><td class="num"><b>${esc(fBRL(Math.round(r.val*100)/100))}</b></td></tr>`).join('')}</tbody></table></div>`}
VIEWS['financeiro']=()=>{
  finLoad();const d=FIN.d,o=O();
  if(!d)return`<div class="pg"><div class="pg-h"><div class="grow"><div class="eyebrow">${esc(o.name)}</div><h2>Financeiro Comercial</h2></div></div><div class="empty">Carregando…</div></div>`;
  const tabs=d.office?[['alvo','Receita ALVO'],['vend','Repasses a vendedores'],['mens','Mensalidades'],['regras','Regras e acordos']]:[['vend','Minhas comissões']].concat(d.coord?[['coord','Remuneração da coordenação']]:[]);
  if(!tabs.find(t=>t[0]===FIN.tab))FIN.tab=tabs[0][0];
  if(!FIN.month)FIN.month=finRefMonth();
  const RM=finRefMonth(),inRM=e=>finKey(e)===RM,ml=finKL(RM);
  const lateV=d.events.filter(e=>e.kind==='VENDEDOR'&&e.status==='Prevista'&&e.due_month&&finKey(e)<RM);const A=d.events.filter(e=>e.kind==='ALVO'&&inRM(e)),V=d.events.filter(e=>e.kind==='VENDEDOR'&&inRM(e));
  const kp=d.office?[['ALVO a receber',fBRL(fSum(A.filter(e=>e.status==='Prevista'),e=>e.amount))],['ALVO recebido',fBRL(fSum(A.filter(e=>e.status!=='Prevista'),e=>e.actual_amount))],['Vendedores a pagar',fBRL(fSum(V.filter(e=>e.status==='Prevista'),e=>e.amount)+fSum(lateV,e=>e.amount)),lateV.length?'competência '+ml+' + '+fBRL(fSum(lateV,e=>e.amount))+' em atraso':''],['Vendedores pago',fBRL(fSum(V.filter(e=>e.status!=='Prevista'),e=>e.actual_amount))]]
   :[['A receber',fBRL(fSum(V.filter(e=>e.status==='Prevista'),e=>e.amount))],['Já recebido',fBRL(fSum(V.filter(e=>e.status!=='Prevista'),e=>e.actual_amount))],['Total ainda a receber',fBRL(fSum(d.events.filter(e=>e.kind==='VENDEDOR'&&e.status==='Prevista'),e=>e.amount))],['Vendas efetivadas',d.cases.length]];
  return`<div class="pg"><div class="pg-h"><div class="grow"><div class="eyebrow">${esc(o.name)}</div><h2>${vlabel('financeiro')}</h2></div><button class="btn" data-act="fin-reload">${ic('refresh-cw')}Atualizar</button></div>
   <div class="pskpi">${kp.map(([a,b,sub],i)=>`<div class="card"><span class="xs muted">${a}</span><b class="num">${b}</b><span class="xs muted">${sub||(d.office||i<2?'competência '+ml:'&nbsp;')}</span></div>`).join('')}</div>
   <div class="tabs" role="tablist">${tabs.map(t=>`<button class="${FIN.tab===t[0]?'on':''}" role="tab" aria-selected="${FIN.tab===t[0]}" data-act="fin-tab" data-id="${t[0]}">${t[1]}</button>`).join('')}</div>
   ${FIN.tab==='coord'?finCoord():FIN.tab==='alvo'?finTable('ALVO'):FIN.tab==='vend'?finTable('VENDEDOR'):FIN.tab==='mens'?finMens():finRegras()}</div>`;
};
ACT['fin-tab']=el=>{FIN.tab=el.dataset.id;FIN.status='all';FIN.seller='all';FIN.open=null;refresh()};
ACT['fin-reload']=async()=>{await finLoad(true);toast('Financeiro atualizado',{icon:'refresh-cw'})};
ACT['fin-pick']=el=>{FIN.seller=FIN.seller===el.dataset.id?'all':el.dataset.id;refresh()};
ACT['fin-open']=el=>{FIN.open=FIN.open===el.dataset.id?null:el.dataset.id;refresh()};
ACT['fin-sopen']=el=>{FIN.sOpen=FIN.sOpen===el.dataset.id?null:el.dataset.id;refresh()};
CHG['fin-month']=el=>{FIN.month=el.value;FIN.open=null;refresh()};CHG['fin-seller']=el=>{FIN.seller=el.value;refresh()};CHG['fin-status']=el=>{FIN.status=el.value;refresh()};
document.addEventListener('input',ev=>{if(ev.target.id==='finq'){FIN.q=ev.target.value;const p=ev.target.selectionStart;refresh();const n=$('#finq');if(n){n.focus();n.setSelectionRange(p,p)}}});
ACT['fin-agree1']=el=>{const sid=el.dataset.id,p=el.dataset.p,u=O().users.find(x=>x.id===sid)||{};
  dialog({title:'Percentual do vendedor',sub:`${esc(u.name||'')} · ${esc(p)}`,submit:'Salvar',body:`<label class="fld">Percentual total do vendedor (%)<input class="in num" name="percent" type="number" step="0.01" min="0" max="100" required></label><label class="fld">Observação<input class="in" name="note" maxlength="200"></label><div class="xs muted">Vale para vendas futuras e recalcula as previsões ainda não baixadas desse vendedor nessa administradora.</div>`,
   onSubmit:dlgAsync(async f=>{await rpc('crm_fin_agreement_save',{p_org:S.orgId,p_seller:sid,p_platform:p,p_percent:Number(f.percent),p_note:f.note||null});await finLoad(true);toast('Acordo salvo',{icon:'check'})})})};
ACT['fin-settle']=el=>{const e=FIN.d.events.find(x=>x.id===el.dataset.id);if(!e)return;const alvo=e.kind==='ALVO',today=new Date(Date.now()-4*3600e3).toISOString().slice(0,10);
  dialog({title:alvo?'Registrar recebimento ALVO':'Marcar repasse como pago',sub:`${e.client_name} · ${e.event}`,submit:'Confirmar',body:`<div class="sm muted">Previsto: <b class="num">${fBRL(e.amount)}</b>${e.eligible?'':' · mensalidade ainda não confirmada'}</div><div class="g" style="grid-template-columns:1fr 1fr"><label class="fld">Valor (R$)<input class="in num" name="amount" type="number" step="0.01" min="0.01" required value="${e.amount}"></label><label class="fld">Data<input class="in" name="date" type="date" required value="${today}"></label></div><label class="fld">Referência (documento, comprovante)<input class="in" name="ref" maxlength="120"></label>`,
   onSubmit:dlgAsync(async f=>{await rpc('crm_fin_settle',{p_org:S.orgId,p_id:e.id,p_action:'settle',p_amount:Number(f.amount),p_date:f.date,p_ref:f.ref||null});await finLoad(true);FC.loaded=false;toast(alvo?'Recebimento registrado':'Repasse registrado',{icon:'check'})})})};
ACT['fin-undo']=async el=>{if(!confirm('Desfazer esta baixa? O lançamento volta para "Prevista".'))return;await guarded(async()=>{await rpc('crm_fin_settle',{p_org:S.orgId,p_id:el.dataset.id,p_action:'undo',p_amount:null,p_date:null,p_ref:null});await finLoad(true);toast('Baixa desfeita',{icon:'undo-2'})});refresh()};
ACT['fin-inst']=async el=>{const id=el.dataset.id,n=Number(el.dataset.n),on=el.dataset.on==='1',c=FIN.d.cases.find(x=>x.id===id)||{};
  const run=async paid=>{await guarded(async()=>{const r=await rpc('crm_fin_installment2',{p_org:S.orgId,p_case:id,p_n:n,p_confirm:on,p_paid:paid||null});await finLoad(true);
    toast(on?`Parcela ${n} confirmada · comissão do vendedor em ${fMon(r.competence)}`:'Confirmação desfeita',{icon:'check',ms:6000})});refresh()};
  if(!on){if(confirm(`Desfazer a confirmação da parcela ${n}? A comissão do vendedor volta ao mês previsto.`))run(null);return}
  const today=new Date(Date.now()-4*3600e3).toISOString().slice(0,10);
  dialog({title:`Confirmar parcela ${n}`,sub:esc(c.client_name||''),submit:'Confirmar pagamento',body:`<label class="fld">Data em que o cliente pagou<input class="in" type="date" name="paid" required max="${today}" value="${today}"></label>
   <div class="card" style="padding:12px"><div class="xs muted">Regra</div><div class="sm">Todo pagamento conta para o <b>mês seguinte</b> ao do pagamento. Pagou em novembro (dia 1 a 30) → a comissão do vendedor entra em <b>dezembro</b>. O vencimento continua sendo o dia 10: depois disso a parcela aparece como atrasada.</div></div>`,
   onSubmit:f=>{setTimeout(()=>run(f.paid),0)}})};
const finRuleOpts=sel=>{const by={};(FIN.d?.catalog||[]).forEach(k=>(by[k.platform]=by[k.platform]||[]).push(k));return'<option value="">— sem regra —</option>'+Object.entries(by).map(([p,a])=>`<optgroup label="${esc(p)}">${a.map(k=>`<option value="${esc(k.id)}" ${sel===k.id?'selected':''}>${esc(k.id)} · ${esc(k.product)} · ${esc(k.plan)}</option>`).join('')}</optgroup>`).join('')};
ACT['fin-rule']=async el=>{await finLoad();const c=FIN.d.cases.find(x=>x.id===el.dataset.id);if(!c)return;
  dialog({title:'Regra de comissão',sub:c.client_name,submit:'Salvar e recalcular',wide:true,body:`<label class="fld">Regra<select class="in" name="rule_id">${finRuleOpts(c.rule_id)}</select></label><label class="fld">Taxa de administração Canopus (%) — só para regras CAN-*<input class="in num" name="admin_rate" type="number" step="0.01" min="0.01" max="100" placeholder="20" value="${c.admin_rate||''}"></label><div class="xs muted">Recalcula somente lançamentos ainda previstos. Baixas já registradas são preservadas.</div>`,
   onSubmit:dlgAsync(async f=>{await rpc('crm_case_rule',{p_org:S.orgId,p_case:c.id,p_rule:f.rule_id||null,p_admin_rate:f.admin_rate?Number(f.admin_rate):null});await finLoad(true);FC.loaded=false;toast('Regra aplicada',{icon:'check'})})})};
ACT['fin-agree']=()=>{
  dialog({title:'Acordo individual de comissão',sub:'Percentual total do vendedor numa administradora',submit:'Salvar acordo',body:`<label class="fld">Vendedor<select class="in" name="seller">${fOwnerOpts()}</select></label><label class="fld">Administradora<select class="in" name="platform">${['Canopus','CNP','Porto','Servopa'].map(x=>`<option>${x}</option>`).join('')}</select></label><label class="fld">Percentual total (%)<input class="in num" name="percent" type="number" step="0.01" min="0" max="100" required></label><label class="fld">Observação<input class="in" name="note" maxlength="200"></label><div class="xs muted">Vale para vendas futuras e recalcula as previsões ainda não baixadas desse vendedor nessa administradora.</div>`,
   onSubmit:dlgAsync(async f=>{await rpc('crm_fin_agreement_save',{p_org:S.orgId,p_seller:f.seller,p_platform:f.platform,p_percent:Number(f.percent),p_note:f.note||null});await finLoad(true);toast('Acordo salvo',{icon:'check'})})})};
ACT['fin-export']=el=>{const kind=el.dataset.id,rows=finRows(kind);
  const h=['cliente','vendedor','administradora','grupo','cota','regra','evento','competencia','previsto','situacao','valor_baixa','data_baixa','referencia'];
  const lines=[h.join(';')].concat(rows.map(e=>[e.client_name,fcUser(e.seller_user_id).replace(/&[a-z#0-9]+;/g,''),e.adm,e.grp,e.quota,e.rule_id,e.event,fMon(e.due_month),String(e.amount).replace('.',','),e.status,e.actual_amount==null?'':String(e.actual_amount).replace('.',','),e.settled_on||'',e.reference||''].map(csvEsc).join(';')));
  const b=new Blob(['﻿'+lines.join('\n')],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=`comissoes-${kind==='ALVO'?'alvo':'vendedores'}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
