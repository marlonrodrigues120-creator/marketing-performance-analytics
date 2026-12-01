import { useState } from 'react'
import clsx from 'clsx'
import { CheckCircle2, Copy, Download, Loader2, Mail, Plug, RefreshCw, Unplug } from 'lucide-react'
import { useStore } from '../store/AppStore'
import { Badge, Card, Field, toast } from './ui'
import { buildN8nWorkflow, callN8n, newToken } from '../automation/n8n'
import { validEmail } from '../store/auth'

export function N8nConnect() {
  const { settings, updateSettings, can, user } = useStore()
  const i = settings.integrations
  const [url, setUrl] = useState(i.n8nUrl)
  const [to, setTo] = useState(user?.role === 'visitor' ? '' : user?.email ?? '')
  const [busy, setBusy] = useState<null | 'ping' | 'mail'>(null)
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const editable = can('admin')
  const token = i.n8nToken
  const set = (p: Partial<typeof i>) => updateSettings({ integrations: { ...i, ...p } })

  const ensureToken = () => {
    if (token) return token
    const t = newToken()
    set({ n8nToken: t })
    return t
  }
  const download = () => {
    const t = ensureToken()
    const wf = buildN8nWorkflow(t, location.origin)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(wf, null, 2)], { type: 'application/json' }))
    a.download = 'marketing-performance-n8n.json'
    a.click()
    URL.revokeObjectURL(a.href)
    toast.success('Workflow baixado. Importe o arquivo no n8n.')
  }
  const validUrl = /^https:\/\/.+\/webhook\/.+/.test(url.trim())
  const ping = async () => {
    if (!validUrl) return setResult({ ok: false, msg: 'Cole a URL de produção do webhook. Ela começa com https:// e contém /webhook/ (não use a URL de teste /webhook-test/).' })
    setBusy('ping')
    setResult(null)
    const r = await callN8n({ url: url.trim(), token: ensureToken() }, { action: 'ping' })
    setBusy(null)
    if (r.ok) {
      set({ n8nUrl: url.trim(), n8nConnected: true, n8nToken: ensureToken() })
      setResult({ ok: true, msg: 'n8n conectado. As automações passam a enviar e-mails, Slack e webhooks pelo seu n8n.' })
    } else setResult({ ok: false, msg: `Não conectou: ${r.error}.` })
  }
  const testMail = async () => {
    if (!validEmail(to)) return setResult({ ok: false, msg: 'Digite um e-mail válido para o teste.' })
    setBusy('mail')
    setResult(null)
    const r = await callN8n({ url: i.n8nUrl, token }, { action: 'send_email', to: to.trim(), subject: 'Teste — Marketing Performance', body: 'Este é um e-mail de teste enviado pelo Marketing Performance através do seu n8n.\n\nSe você recebeu, as automações de e-mail estão funcionando.' })
    setBusy(null)
    setResult(r.ok ? { ok: true, msg: `E-mail enviado para ${to.trim()}. Confira a caixa de entrada e o spam.` } : { ok: false, msg: `Falhou: ${r.error}. No n8n, abra Executions para ver o detalhe.` })
  }
  const disconnect = () => {
    set({ n8nUrl: '', n8nConnected: false })
    setUrl('')
    setResult(null)
    toast.success('n8n desconectado. As automações voltam a só registrar os envios.')
  }

  return (
    <Card className="lg:col-span-2" title={<span className="flex items-center gap-2"><Plug size={15} /> n8n</span>} subtitle="Conecte o seu n8n para que as automações enviem e-mails, mensagens no Slack e webhooks de verdade" actions={i.n8nConnected ? <Badge tone="green">Conectado</Badge> : <Badge tone="amber">Não conectado</Badge>}>
      <fieldset disabled={!editable}>
        <ol className="space-y-5">
          <Step n={1} title="Baixe o workflow de ações" done={!!token}>
            <p>O arquivo já vem com um token exclusivo seu, que o n8n usa para aceitar apenas chamadas deste app.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" className="btn-secondary btn-sm" onClick={download}><Download size={13} /> Baixar workflow</button>
              {token && <button type="button" className="btn-ghost btn-sm" onClick={() => { navigator.clipboard.writeText(token); toast.success('Token copiado.') }}><Copy size={13} /> Copiar token</button>}
              {token && <button type="button" className="btn-ghost btn-sm" onClick={() => { set({ n8nToken: newToken(), n8nConnected: false }); toast.info('Token novo gerado. Baixe e importe o workflow de novo.') }}><RefreshCw size={13} /> Gerar novo token</button>}
            </div>
          </Step>
          <Step n={2} title="Importe e ative no n8n">
            <ol className="list-disc space-y-1 pl-4">
              <li>No n8n, crie um workflow e use <b>Import from File</b> com o arquivo baixado.</li>
              <li>Abra o nó <b>Enviar e-mail (Gmail)</b> e conecte sua conta Google em <b>Credential</b>.</li>
              <li>Salve e <b>ative</b> o workflow (botão Publish/Active).</li>
            </ol>
          </Step>
          <Step n={3} title="Cole a URL de produção do webhook" done={i.n8nConnected}>
            <p>Abra o nó <b>Recebe ação do app</b> e copie a <b>Production URL</b> (começa com https:// e contém <code>/webhook/</code>).</p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="URL de produção do webhook" />
              <button type="button" className="btn-primary shrink-0" onClick={ping} disabled={busy !== null || !url.trim()}>{busy === 'ping' ? <Loader2 size={14} className="animate-spin" /> : <Plug size={14} />} Testar conexão</button>
            </div>
          </Step>
          <Step n={4} title="Envie um e-mail de teste">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Field label="Destinatário"><input className="input" type="email" value={to} onChange={(e) => setTo(e.target.value)} disabled={!i.n8nConnected} /></Field>
              <button type="button" className="btn-secondary shrink-0 self-end" onClick={testMail} disabled={!i.n8nConnected || busy !== null}>{busy === 'mail' ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />} Enviar teste</button>
            </div>
            <p className="mt-2 text-xs text-slate-500">Depois, nas automações, coloque o seu e-mail no campo <b>Destinatários</b> da ação <b>Enviar e-mail</b>.</p>
          </Step>
        </ol>
        {result && <p role="status" className={clsx('mt-4 rounded-xl px-3.5 py-2.5 text-sm', result.ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200' : 'bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-200')}>{result.msg}</p>}
        {i.n8nConnected && <button type="button" className="btn-ghost btn-sm mt-4 text-bad" onClick={disconnect}><Unplug size={13} /> Desconectar</button>}
        <p className="mt-4 text-xs text-slate-500">A URL e o token ficam salvos apenas neste navegador. As credenciais do Gmail e do Slack ficam no seu n8n, nunca no app.</p>
      </fieldset>
    </Card>
  )
}

function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className={clsx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold', done ? 'bg-good text-white' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300')}>{done ? <CheckCircle2 size={14} /> : n}</span>
      <div className="min-w-0 flex-1 pb-1">
        <div className="text-sm font-medium">{title}</div>
        <div className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{children}</div>
      </div>
    </li>
  )
}
