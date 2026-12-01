import type { Dispatch } from './engine'

/**
 * Conexão direta app → n8n (sem backend). O app envia cada ação externa
 * (e-mail, Slack, webhook) para um webhook do n8n do próprio usuário; o n8n
 * valida o token e executa o envio com as credenciais guardadas nele.
 * URL e token ficam só no navegador do usuário (Configurações), nunca no código.
 */
export interface N8nConfig {
  url: string
  token: string
}

export function newToken() {
  const b = crypto.getRandomValues(new Uint8Array(24))
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

export async function callN8n(cfg: N8nConfig, body: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
  let res: Response
  try {
    res = await fetch(cfg.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: cfg.token, ...body }),
      signal: AbortSignal.timeout(20000),
    })
  } catch (e) {
    const msg = (e as Error).name === 'TimeoutError' ? 'o n8n não respondeu em 20 s' : 'não foi possível chamar o webhook (confira a URL de produção, se o workflow está ativo e se o CORS permite este site)'
    return { ok: false, error: msg }
  }
  let data: { ok?: boolean; error?: string } = {}
  try {
    data = await res.json()
  } catch {
    /* resposta sem JSON */
  }
  if (res.status === 401) return { ok: false, error: 'token recusado pelo n8n — gere o workflow de novo ou confira o token' }
  if (res.status === 404) return { ok: false, error: 'webhook não encontrado — ative o workflow no n8n e use a URL de produção' }
  if (!res.ok || data.ok === false) return { ok: false, error: data.error ?? `n8n respondeu HTTP ${res.status}` }
  return { ok: true }
}

export const dispatchPayload = (d: Dispatch, meta: { workflow: string; executionId: string }) => {
  const { nodeId: _n, ...rest } = d // eslint-disable-line @typescript-eslint/no-unused-vars
  return { ...rest, ...meta }
}

/** Workflow do n8n que recebe as ações do app. O token gerado vai embutido no nó de validação. */
export function buildN8nWorkflow(token: string, origin: string) {
  const id = (n: string) => `mpa-${n}`
  const rule = (value: string, key: string) => ({
    conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ id: id('r-' + value), leftValue: '={{ $json.body.action }}', rightValue: value, operator: { type: 'string', operation: 'equals' } }], combinator: 'and' },
    renameOutput: true,
    outputKey: key,
  })
  const respond = (name: string, code: number, body: string, pos: [number, number]) => ({ id: id(name), name, type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.1, position: pos, parameters: { respondWith: 'json', responseBody: body, options: { responseCode: code } } })
  const nodes = [
    { id: id('webhook'), name: 'Recebe ação do app', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 300], webhookId: 'mpa-acoes', parameters: { httpMethod: 'POST', path: 'mpa-acoes', responseMode: 'responseNode', options: { allowedOrigins: origin } } },
    { id: id('token'), name: 'Token válido?', type: 'n8n-nodes-base.if', typeVersion: 2, position: [220, 300], parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ id: id('cond-token'), leftValue: '={{ $json.body.token }}', rightValue: token, operator: { type: 'string', operation: 'equals' } }], combinator: 'and' }, options: {} } },
    respond('Recusar', 401, '={{ { "ok": false, "error": "token inválido" } }}', [440, 480]),
    { id: id('switch'), name: 'Tipo de ação', type: 'n8n-nodes-base.switch', typeVersion: 3.2, position: [440, 260], parameters: { rules: { values: [rule('send_email', 'E-mail'), rule('slack', 'Slack'), rule('webhook', 'Webhook'), rule('ping', 'Teste')] }, options: { fallbackOutput: 'extra' } } },
    { id: id('gmail'), name: 'Enviar e-mail (Gmail)', type: 'n8n-nodes-base.gmail', typeVersion: 2.1, position: [700, 60], parameters: { sendTo: '={{ $json.body.to }}', subject: '={{ $json.body.subject }}', emailType: 'text', message: '={{ $json.body.body }}', options: { appendAttribution: false } } },
    respond('Slack não configurado', 501, '={{ { "ok": false, "error": "Slack ainda não configurado no n8n: troque este nó por um nó do Slack com a sua credencial" } }}', [700, 220]),
    { id: id('http'), name: 'Enviar webhook', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [700, 380], parameters: { method: 'POST', url: '={{ $json.body.url }}', sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.body.payload) }}', options: { timeout: 15000 } } },
    respond('Responder OK', 200, '={{ { "ok": true } }}', [960, 220]),
    respond('Teste OK', 200, '={{ { "ok": true, "message": "n8n conectado" } }}', [700, 540]),
    respond('Ação desconhecida', 400, '={{ { "ok": false, "error": "ação não suportada" } }}', [700, 680]),
  ]
  const to = (node: string) => [{ node, type: 'main', index: 0 }]
  const connections = {
    'Recebe ação do app': { main: [to('Token válido?')] },
    'Token válido?': { main: [to('Tipo de ação'), to('Recusar')] },
    'Tipo de ação': { main: [to('Enviar e-mail (Gmail)'), to('Slack não configurado'), to('Enviar webhook'), to('Teste OK'), to('Ação desconhecida')] },
    'Enviar e-mail (Gmail)': { main: [to('Responder OK')] },
    'Enviar webhook': { main: [to('Responder OK')] },
  }
  return { name: 'Marketing Performance — Ações do app', nodes, connections, active: false, settings: { executionOrder: 'v1' }, pinData: {} }
}
