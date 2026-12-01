import { useState, type FormEvent, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { ArrowLeft, BellRing, FileText, TrendingUp, Eye, EyeOff, KeyRound, Lock, Mail, User, UserRound } from 'lucide-react'
import { useStore } from '../store/AppStore'
import { normEmail, passwordIssues, requestReset, resetPassword, validEmail } from '../store/auth'
import { callN8n } from '../automation/n8n'
import { Logo } from '../components/Logo'

type Mode = 'login' | 'signup' | 'forgot' | 'reset'

export default function Login() {
  const { user, login, signup, enterAsVisitor, settings } = useStore()
  const nav = useNavigate()
  const loc = useLocation() as { state?: { from?: string }; search?: string }
  const [mode, setMode] = useState<Mode>(() => (new URLSearchParams(loc.search ?? '').get('mode') === 'signup' ? 'signup' : 'login'))
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [shownCode, setShownCode] = useState<string | null>(null)
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  if (user) return <Navigate to={loc.state?.from ?? '/'} replace />

  const go = (m: Mode) => {
    setMode(m)
    setError(null)
    setInfo(null)
    setPassword('')
  }
  const issues = passwordIssues(password)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (mode !== 'reset' && !validEmail(email)) return setError('Digite um e-mail válido, como voce@empresa.com.')
    if (mode === 'signup' && name.trim().length < 2) return setError('Digite seu nome.')
    if ((mode === 'signup' || mode === 'reset') && issues.length) return setError(`A senha precisa ter ${issues.join(', ')}.`)
    if (mode === 'reset' && code.length !== 6) return setError('Digite os 6 dígitos do código.')
    if (mode === 'login' && !password) return setError('Digite sua senha.')
    setLoading(true)
    try {
      if (mode === 'login') {
        const err = await login(email, password)
        if (err) setError(err)
        else nav(loc.state?.from ?? '/', { replace: true })
      } else if (mode === 'signup') {
        const err = await signup(name, email, password)
        if (err) setError(err)
        else nav('/', { replace: true })
      } else if (mode === 'forgot') {
        const c = requestReset(email)
        if (!c) {
          setError('Não há conta com este e-mail neste navegador. As contas ficam salvas no navegador em que foram criadas: use o mesmo navegador ou crie uma conta aqui.')
          return
        }
        const n8n = settings.integrations
        let sent = false
        if (n8n.n8nConnected && n8n.n8nUrl && n8n.n8nToken) {
          const r = await callN8n({ url: n8n.n8nUrl, token: n8n.n8nToken }, { action: 'send_email', to: normEmail(email), subject: `Seu código: ${c} — Marketing Performance`, body: `Seu código para redefinir a senha é ${c}.\n\nEle vale por 15 minutos. Se você não pediu a redefinição, ignore este e-mail.` })
          sent = r.ok
        }
        setShownCode(sent ? null : c)
        setMode('reset')
        setInfo(sent ? `Enviamos um código de 6 dígitos para ${normEmail(email)}. Confira também o spam.` : null)
      } else {
        await resetPassword(email, code, password)
        setInfo('Senha redefinida. Entre com a nova senha.')
        setMode('login')
        setPassword('')
        setCode('')
        setShownCode(null)
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const visitor = () => {
    enterAsVisitor()
    nav('/', { replace: true })
  }

  const title = { login: 'Entrar', signup: 'Criar conta', forgot: 'Redefinir senha', reset: 'Defina uma nova senha' }[mode]
  const subtitle = {
    login: 'Acompanhe investimento, retorno e funil das suas campanhas.',
    signup: 'Leva menos de um minuto. Seus dados ficam salvos neste navegador.',
    forgot: 'Informe o e-mail da conta para receber um código de 6 dígitos.',
    reset: shownCode ? "Use o código abaixo e defina a nova senha." : `Digite o código enviado para ${normEmail(email)} e a nova senha.`,
  }[mode]

  return (
    <div className="grid min-h-screen bg-white dark:bg-navy-950 lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-navy-900 px-14 py-12 text-white lg:flex lg:flex-col">
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-brand-500/20 blur-[120px]" />
        <div className="relative flex items-center gap-2.5">
          <Logo />
          <span className="text-[15px] font-semibold tracking-tight">Marketing Performance</span>
        </div>
        <div className="relative my-auto max-w-[540px]">
          <h2 className="text-[2.4rem] font-semibold leading-[1.12] tracking-[-0.03em]">Saiba onde cada real do marketing vira resultado.</h2>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-slate-400">Campanhas, canais e funil em um só lugar. Quando algo sai da meta, você fica sabendo antes de perder verba.</p>
          <ActivityFeed />
        </div>
        <ul className="relative grid grid-cols-3 gap-6 border-t border-white/10 pt-6 text-[13px] text-slate-400">
          <li><span className="block font-medium text-white">Todos os canais</span>Google, Meta, LinkedIn e mais</li>
          <li><span className="block font-medium text-white">Alertas por e-mail</span>CAC, ROAS e metas de leads</li>
          <li><span className="block font-medium text-white">Simulador</span>Teste cenários de verba</li>
        </ul>
      </aside>

      <main className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-[400px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <Logo />
            <span className="text-[15px] font-semibold tracking-tight">Marketing Performance</span>
          </div>
          {(mode === 'forgot' || mode === 'reset') && (
            <button type="button" onClick={() => go('login')} className="mb-6 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 dark:hover:text-white">
              <ArrowLeft size={15} /> Voltar para entrar
            </button>
          )}
          <h1 className="text-[28px] font-semibold tracking-[-0.02em]">{title}</h1>
          <p className="mt-1.5 text-[15px] text-slate-500 dark:text-slate-400">{subtitle}</p>

          {(mode === 'login' || mode === 'signup') && (
            <div className="mt-7 grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-white/5" role="tablist">
              {(['login', 'signup'] as const).map((m) => (
                <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => go(m)} className={clsx('rounded-lg py-2 text-sm font-medium transition', mode === m ? 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400')}>
                  {m === 'login' ? 'Entrar' : 'Criar conta'}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            {mode === 'signup' && <Input icon={<User size={16} />} label="Nome" value={name} onChange={setName} autoComplete="name" />}
            {mode !== 'reset' && <Input icon={<Mail size={16} />} label="E-mail" type="email" value={email} onChange={(v) => { setEmail(v); setError(null) }} autoComplete="email" />}
            {mode === 'reset' && (
              <>
                {shownCode && (
                  <div className="rounded-xl border border-brand-200 bg-brand-50 p-3.5 text-sm text-brand-900 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-100">
                    Seu código: <span className="ml-1 text-lg font-semibold tracking-[0.2em] tabular">{shownCode}</span>
                    <p className="mt-1 text-xs opacity-80">O envio por e-mail não está disponível neste navegador (conecte o n8n em Configurações → Integrações), então o código aparece aqui.</p>
                  </div>
                )}
                <Input icon={<KeyRound size={16} />} label="Código de 6 dígitos" value={code} onChange={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" />
              </>
            )}
            {mode !== 'forgot' && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="pw" className="text-sm font-medium text-slate-700 dark:text-slate-300">{mode === 'reset' ? 'Nova senha' : 'Senha'}</label>
                  {mode === 'login' && <button type="button" onClick={() => go('forgot')} className="text-sm font-medium text-brand-600 hover:text-brand-700 dark:text-brand-300">Esqueceu a senha?</button>}
                </div>
                <div className="relative">
                  <Lock size={16} className="pointer-events-none absolute left-3.5 top-3.5 text-slate-400" />
                  <input id="pw" className="input h-11 pl-10 pr-11 text-[15px]" type={showPw ? 'text' : 'password'} value={password} onChange={(e) => { setPassword(e.target.value); setError(null) }} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
                  <button type="button" onClick={() => setShowPw((s) => !s)} className="absolute right-2 top-1.5 rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200" aria-label={showPw ? 'Ocultar senha' : 'Mostrar senha'}>
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {(mode === 'signup' || mode === 'reset') && password && (
                  <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {([['8 caracteres', password.length >= 8], ['uma letra', /[A-Za-z]/.test(password)], ['um número', /\d/.test(password)]] as const).map(([l, ok]) => (
                      <li key={l} className={ok ? 'text-good-ink dark:text-good' : 'text-slate-400'}>{ok ? '✓' : '○'} {l}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
            {info && <p role="status" className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">{info}</p>}
            <button className="btn-primary h-11 w-full text-[15px]" disabled={loading}>
              {loading ? 'Aguarde…' : { login: 'Entrar', signup: 'Criar conta', forgot: 'Enviar código', reset: 'Salvar nova senha' }[mode]}
            </button>
          </form>

          {(mode === 'login' || mode === 'signup') && (
            <>
              <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" /> ou <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
              </div>
              <button type="button" onClick={visitor} className="btn-secondary h-11 w-full text-[15px]">
                <UserRound size={16} /> Entrar como visitante
              </button>
              <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">Explore todas as telas sem cadastro.</p>
            </>
          )}
        </div>
      </main>
    </div>
  )
}

function ActivityFeed() {
  const items = [
    { icon: BellRing, tone: 'bg-red-500/15 text-red-300', title: 'CAC acima do limite', text: 'Google Search chegou a R$ 430. Aviso enviado por e-mail.', time: 'agora' },
    { icon: TrendingUp, tone: 'bg-emerald-500/15 text-emerald-300', title: 'Meta de leads batida', text: 'LinkedIn Ads passou de 1.200 leads no mês.', time: '2 h' },
    { icon: FileText, tone: 'bg-brand-500/20 text-brand-200', title: 'Relatório semanal enviado', text: 'Resumo de investimento, receita e ROI para a equipe.', time: 'seg, 8:00' },
  ]
  return (
    <ul className="mt-10 space-y-3" aria-hidden="true">
      {items.map((it, i) => (
        <li
          key={it.title}
          className="flex items-start gap-3.5 rounded-xl bg-white/[0.04] p-4 ring-1 ring-white/10 backdrop-blur"
          style={{ marginLeft: i * 28, opacity: 1 - i * 0.18 }}
        >
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${it.tone}`}><it.icon size={17} /></span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-medium">{it.title}</span>
              <span className="shrink-0 text-[11px] text-slate-500">{it.time}</span>
            </div>
            <p className="mt-0.5 text-[13px] leading-snug text-slate-400">{it.text}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

function Input({ icon, label, value, onChange, type = 'text', ...rest }: { icon: ReactNode; label: string; value: string; onChange: (v: string) => void; type?: string; autoComplete?: string; placeholder?: string; inputMode?: 'numeric' }) {
  const id = 'f-' + label.toLowerCase().replace(/\W+/g, '-')
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-3.5 text-slate-400">{icon}</span>
        <input id={id} className="input h-11 pl-10 text-[15px]" type={type} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
      </div>
    </div>
  )
}
