-- 25 · Clientes = só quem já formalizou o contrato; Suporte Operacional = só quem comprou e está formalizando.
-- Regra do proprietário (30/11/2026):
--   * Kanban: quem não fechou venda (não mandou dados) fica no Kanban. Nunca no Suporte nem em Clientes.
--   * Suporte Operacional: quem efetivou a compra da carta e ainda está formalizando (documentos, cota na administradora).
--   * Clientes: só quem já concluiu a formalização = caso Efetivado COM regra de comissão e data de venda
--     (mesmo critério do Dashboard, Pós-venda, automações de e-mail e APP ALVO).
-- Origem do problema: a migração do Floot (sql/12, 18/11) trouxe os 38 casos do Suporte e criou 1 cliente para cada um,
-- inclusive para quem nunca fechou venda. Nada é apagado: há cópia em backup_20261130_* e a correção é reversível.

CREATE TABLE IF NOT EXISTS backup_20261130_clients AS SELECT * FROM clients;
CREATE TABLE IF NOT EXISTS backup_20261130_op_cases AS SELECT * FROM op_cases;
ALTER TABLE backup_20261130_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE backup_20261130_op_cases ENABLE ROW LEVEL SECURITY;

-- 1) Casos sem venda (sem administradora, cota, data de venda e documentos) saem do Suporte e voltam ao Kanban.
--    Os leads deles já estão no Kanban (Fechamento/Geladeira, "não fechou"); aqui só se retira o caso criado na migração.
UPDATE op_cases SET returned_at = now(), updated_at = now(),
  history = history || jsonb_build_array(jsonb_build_object('at', now(), 'by', 'Correção (proprietário) 30/11/2026',
    'what', 'Devolvido ao Kanban: venda não fechada. Caso criado na migração do Floot sem cota, data de venda e documentos.'))
WHERE id IN ('SUP-000031', 'SUP-000032', 'SUP-000034', 'SUP-000043')
  AND returned_at IS NULL AND status = 'Documentação pendente' AND admin IS NULL AND quota IS NULL AND sale_date IS NULL AND docs = 'Pendente';

-- 2) Tela Clientes: só clientes com venda efetivada (Efetivado + regra + data de venda).
CREATE OR REPLACE FUNCTION public.crm_customers_list(p_org text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE me text := _require(p_org,'contatos',1); office boolean := perm_level(p_org,'suporte')>=3;
BEGIN
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.name) FROM (
    SELECT cl.id, cl.name, cl.cpf_cnpj, cl.phone, cl.email, cl.owner_user_id, coalesce(cl.metadata->>'notes','') AS notes, cl.metadata->>'birth_date' AS birth_date,
      coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.created_at DESC) FROM op_cases c WHERE c.customer_id=cl.id AND c.organization_id=p_org AND c.returned_at IS NULL AND (office OR c.seller_user_id=me OR can_see_owner(p_org,c.seller_user_id))),'[]'::jsonb) AS cases
    FROM clients cl WHERE cl.organization_id=p_org
      AND EXISTS (SELECT 1 FROM op_cases e WHERE e.customer_id=cl.id AND e.organization_id=p_org AND e.status='Efetivado' AND e.rule_id IS NOT NULL AND e.sale_date IS NOT NULL AND e.returned_at IS NULL)
      AND (office OR cl.owner_user_id=me OR can_see_owner(p_org,cl.owner_user_id)
       OR EXISTS (SELECT 1 FROM op_cases c WHERE c.customer_id=cl.id AND (c.seller_user_id=me OR can_see_owner(p_org,c.seller_user_id))))
  ) x),'[]'::jsonb);
END $function$;

-- 3) APP ALVO: só mostra e aceita solicitação de cota efetivada de verdade (mesmo critério).
CREATE OR REPLACE FUNCTION portal_customer_data(p_sale_refs text[]) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE cl text[] := _portal_client_ids(p_sale_refs); res jsonb;
BEGIN
  IF cl IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'sem_vinculo'); END IF;
  WITH cs AS (
    SELECT c.*, m.sale_ref FROM op_cases c LEFT JOIN portal_sale_map m ON m.case_id = c.id
    WHERE c.customer_id = ANY (cl) AND c.status = 'Efetivado' AND c.rule_id IS NOT NULL AND c.sale_date IS NOT NULL AND c.returned_at IS NULL AND c.organization_id = 'ORG-000001'
  ), gs AS (SELECT DISTINCT lower(trim(admin)) a, lower(trim(grp)) g FROM cs)
  SELECT jsonb_build_object(
    'ok', true, 'source', 'CRM_ALVO', 'generatedAt', now(),
    'client', (SELECT jsonb_build_object('name', k.name, 'phone', k.phone, 'email', k.email, 'cpfMask', _portal_cpf_mask(k.cpf_cnpj))
               FROM clients k WHERE k.id = ANY (cl) ORDER BY k.created_at LIMIT 1),
    'quotas', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', cs.id, 'saleRef', cs.sale_ref, 'product', cs.product, 'administrator', cs.admin, 'group', cs.grp,
        'quota', cs.quota, 'credit', cs.credit, 'term', cs.term, 'saleDate', cs.sale_date, 'updatedAt', cs.updated_at,
        'paid', coalesce((SELECT jsonb_agg(jsonb_build_object('n', i.n, 'competence', i.competence, 'paidOn', i.paid_on) ORDER BY i.n)
                          FROM fin_installments i WHERE i.case_id = cs.id AND i.confirmed), '[]'::jsonb)
      ) ORDER BY cs.sale_date, cs.id) FROM cs), '[]'::jsonb),
    'assemblies', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', a.id, 'administrator', a.adm, 'group', a.grp, 'date', a.held_on, 'origin', a.origin,
        'status', coalesce(a.details->>'status', 'Resultado publicado pela ALVO'),
        'source', coalesce(a.details->>'source', a.evidence), 'summary', a.summary, 'minBid', a.min_bid,
        'draw', coalesce((a.details->>'draw')::int, nullif(cardinality(a.draw_quotas), 0)),
        'bid', coalesce((a.details->>'bid')::int, nullif(jsonb_array_length(a.bids), 0)),
        'scope', a.details->>'scope') ORDER BY a.held_on DESC)
      FROM assemblies a JOIN gs ON gs.a = lower(trim(a.adm)) AND gs.g = lower(trim(a.grp))
      WHERE a.organization_id = 'ORG-000001'), '[]'::jsonb),
    'schedule', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', s.id, 'administrator', s.adm, 'group', s.grp, 'date', s.held_on, 'time', s.time_local,
        'status', s.status, 'confirmed', s.confirmed, 'source', s.source) ORDER BY s.held_on)
      FROM assembly_schedule s JOIN gs ON gs.a = lower(trim(s.adm)) AND gs.g = lower(trim(s.grp))
      WHERE s.organization_id = 'ORG-000001' AND s.held_on >= current_date - 45), '[]'::jsonb),
    'requests', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', r.id, 'protocol', r.protocol, 'kind', r.kind, 'status', r.status, 'payload', r.payload,
        'reason', r.reason, 'note', r.note, 'caseId', r.case_id, 'createdAt', r.created_at, 'updatedAt', r.updated_at) ORDER BY r.created_at DESC)
      FROM portal_requests r WHERE r.case_id IN (SELECT id FROM cs)), '[]'::jsonb)
  ) INTO res;
  RETURN res;
END $$;

CREATE OR REPLACE FUNCTION portal_create_request(p_sale_refs text[], p_case_id text, p_kind text, p_payload jsonb, p_email text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cl text[] := _portal_client_ids(p_sale_refs); c op_cases; r portal_requests; amt numeric; pct numeric; pl jsonb := '{}'; what text; extra text := '';
BEGIN
  IF cl IS NULL THEN RAISE EXCEPTION 'Cliente sem vínculo aprovado' USING ERRCODE = '42501'; END IF;
  SELECT * INTO c FROM op_cases WHERE id = p_case_id AND customer_id = ANY (cl) AND status = 'Efetivado' AND rule_id IS NOT NULL AND sale_date IS NOT NULL AND returned_at IS NULL AND organization_id = 'ORG-000001';
  IF NOT FOUND THEN RAISE EXCEPTION 'Cota não encontrada para este cliente' USING ERRCODE = '42501'; END IF;
  IF p_kind NOT IN ('boleto', 'lance') THEN RAISE EXCEPTION 'Tipo de solicitação inválido'; END IF;
  IF p_kind = 'lance' THEN
    amt := (p_payload->>'amount')::numeric; pct := (p_payload->>'percent')::numeric;
    IF amt IS NULL OR pct IS NULL OR amt <= 0 OR pct <= 0 OR pct > 100 OR amt > c.credit
       OR abs(amt - c.credit * pct / 100) > greatest(0.02, c.credit * 0.0000005 + 0.01) THEN
      RAISE EXCEPTION 'Valor e percentual do lance inconsistentes';
    END IF;
    IF coalesce(p_payload->>'mode', '') <> 'Recursos próprios' THEN RAISE EXCEPTION 'Modalidade ainda não homologada'; END IF;
    pl := jsonb_build_object('amount', amt, 'percent', pct, 'mode', 'Recursos próprios',
      'assemblyId', left(coalesce(p_payload->>'assemblyId', ''), 80), 'assemblyDate', left(coalesce(p_payload->>'assemblyDate', ''), 10));
  END IF;
  SELECT * INTO r FROM portal_requests WHERE case_id = c.id AND kind = p_kind AND status IN ('Recebida', 'Em atendimento', 'Em análise') ORDER BY created_at DESC LIMIT 1;
  IF FOUND THEN RETURN jsonb_build_object('ok', true, 'duplicate', true, 'request', to_jsonb(r)); END IF;
  INSERT INTO portal_requests (id, organization_id, protocol, kind, status, payload, sale_ref, client_ref, email, quota, case_id, created_at, updated_at)
  SELECT gen_random_uuid(), 'ORG-000001',
    'ALV-' || to_char(now() AT TIME ZONE 'America/Cuiaba', 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
    p_kind, 'Recebida', pl, m.sale_ref, c.customer_id, left(lower(trim(coalesce(p_email, ''))), 254),
    jsonb_build_object('administrator', c.admin, 'group', c.grp, 'quota', c.quota, 'holderName', c.client_name, 'credit', c.credit),
    c.id, now(), now()
  FROM (SELECT (SELECT sale_ref FROM portal_sale_map WHERE case_id = c.id LIMIT 1) AS sale_ref) m
  RETURNING * INTO r;
  what := CASE p_kind WHEN 'boleto' THEN 'segunda via de boleto' ELSE 'oferta de lance' END;
  IF p_kind = 'lance' THEN extra := ' de ' || to_char(amt, 'FM"R$ "999G999G990D00') || ' (' || replace(pct::text, '.', ',') || '%)'; END IF;
  INSERT INTO notifications (organization_id, user_id, kind, target_view, dedupe_key, body)
  SELECT 'ORG-000001', ms.user_id, 'portal', 'app-clientes', 'portal:' || r.id || ':' || ms.user_id,
    'APP ALVO: ' || coalesce(c.client_name, 'Cliente') || ' pediu ' || what || extra || ' · protocolo ' || r.protocol || '.'
  FROM memberships ms WHERE ms.organization_id = 'ORG-000001' AND ms.status = 'ATIVO' AND ms.role_key IN ('PROPRIETARIO', 'ADMINISTRADOR', 'SUPORTE')
  ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('ok', true, 'duplicate', false, 'request', to_jsonb(r));
END $$;

DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY array['portal_customer_data(text[])', 'portal_create_request(text[],text,text,jsonb,text)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP; END $$;
