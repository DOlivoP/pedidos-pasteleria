import { useEffect, useState, type FormEvent } from 'react'
import { AlertIcon, BackIcon } from '../components/icons'
import { LogoFull } from '../components/Logo'
import { Field, PasswordInput, PrimaryButton, TextInput } from '../components/ui'
import { CODE_LENGTH, lastLoginMethod, passwordError, type LoginMethod } from '../services/authService'
import { errorMessage } from '../services/errors'
import { isApiEnabled } from '../services/http'
import { DEMO_PASSWORD } from '../services/mock/users'
import { useSession } from '../store/context'
import type { CodeChallenge } from '../types/user'

/** login: entrar. signup: crear cuenta. reset: crear una contraseña nueva con un código. */
type Mode = 'login' | 'signup' | 'reset'

/*
  Entrar, crear una cuenta o crear una contraseña nueva.
  - Con contraseña: correo y contraseña, en un paso.
  - Con código: la persona escribe su correo (y, si la cuenta es nueva, su nombre y el de su
    pastelería), y después el código de 6 números que le llegó.
  - "¿Olvidaste tu contraseña?" es el mismo camino del código, y en el segundo paso pide
    también la contraseña nueva.
*/
export function LoginScreen() {
  const { signedOutReason, requestLoginCode, requestSignupCode } = useSession()
  const [mode, setMode] = useState<Mode>('login')
  const [method, setMethod] = useState<LoginMethod>(lastLoginMethod)
  const [name, setName] = useState('')
  const [shopName, setShopName] = useState('')
  const [email, setEmail] = useState('')
  const [challenge, setChallenge] = useState<CodeChallenge>()

  const changeMode = (next: Mode) => {
    setMode(next)
    setChallenge(undefined)
  }

  return (
    <main className="flex h-full flex-col gap-6 overflow-y-auto px-6 pt-12 pb-6 *:shrink-0">
      <div className="flex justify-center">
        <LogoFull />
      </div>

      {signedOutReason && !challenge && (
        <p role="alert" className="flex items-start gap-2 rounded-md bg-deposit-soft px-4 py-3 text-label font-normal text-deposit">
          <AlertIcon size={18} className="mt-0.5 shrink-0" />
          {signedOutReason}
        </p>
      )}

      {challenge ? (
        <CodeStep
          mode={mode}
          email={email}
          challenge={challenge}
          onResent={setChallenge}
          resend={() => (mode === 'signup' ? requestSignupCode(name, shopName, email) : requestLoginCode(email))}
          onBack={() => setChallenge(undefined)}
        />
      ) : mode === 'login' && method === 'password' ? (
        <PasswordStep email={email} onEmail={setEmail} onMethod={setMethod} onForgot={() => changeMode('reset')} onSignup={() => changeMode('signup')} />
      ) : (
        <EmailStep
          mode={mode}
          name={name}
          shopName={shopName}
          email={email}
          onName={setName}
          onShopName={setShopName}
          onEmail={setEmail}
          onMode={changeMode}
          onMethod={setMethod}
          onSent={setChallenge}
        />
      )}
    </main>
  )
}

/** Contraseña o código. Solo aparece al entrar; crear cuenta siempre es con código. */
function MethodChoice({ value, onChange }: { value: LoginMethod; onChange: (method: LoginMethod) => void }) {
  const options: { value: LoginMethod; label: string }[] = [
    { value: 'password', label: 'Con contraseña' },
    { value: 'code', label: 'Con código' },
  ]
  return (
    <div role="radiogroup" aria-label="Cómo quieres entrar" className="flex gap-1 rounded-md bg-muted p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`h-10 flex-1 basis-0 rounded-sm text-label ${o.value === value ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Las cuentas de ejemplo existen en modo muestra y en la API con el perfil dev. */
function DemoAccounts({ withPassword }: { withPassword: boolean }) {
  if (isApiEnabled() && !import.meta.env.DEV) return null
  return (
    <p className="rounded-md bg-muted px-4 py-3 text-center text-caption text-ink-muted">
      Prueba con <strong className="text-ink">ana@ejemplo.com</strong> (admin) o <strong className="text-ink">luis@ejemplo.com</strong> (del equipo)
      {withPassword && (
        <>
          , con la contraseña <strong className="text-ink">{DEMO_PASSWORD}</strong>
        </>
      )}
      . Los pedidos son de ejemplo.
    </p>
  )
}

function PasswordStep({
  email,
  onEmail,
  onMethod,
  onForgot,
  onSignup,
}: {
  email: string
  onEmail: (value: string) => void
  onMethod: (method: LoginMethod) => void
  onForgot: () => void
  onSignup: () => void
}) {
  const { loginWithPassword } = useSession()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!email.trim()) return setError('Escribe tu correo.')
    if (!password) return setError('Escribe tu contraseña.')
    setSending(true)
    try {
      // Si es correcta, la sesión se abre y esta pantalla desaparece.
      await loginWithPassword(email, password)
    } catch (err) {
      setError(errorMessage(err, 'No pudimos entrar. Intenta otra vez.'))
      setSending(false)
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <div className="text-center">
        <h1 className="font-heading text-title">Entra a tu cuenta</h1>
      </div>

      <MethodChoice value="password" onChange={onMethod} />

      <Field label="Correo" htmlFor="correo">
        <TextInput
          id="correo"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={email}
          onChange={(e) => (onEmail(e.target.value), setError(''))}
        />
      </Field>

      <Field label="Contraseña" htmlFor="contrasena" error={error}>
        <PasswordInput
          id="contrasena"
          autoComplete="current-password"
          invalid={Boolean(error)}
          value={password}
          onChange={(e) => (setPassword(e.target.value), setError(''))}
        />
      </Field>

      <PrimaryButton type="submit" disabled={sending}>
        {sending ? 'Entrando…' : 'Entrar'}
      </PrimaryButton>

      <div className="flex flex-col items-center gap-1 text-center text-ink-muted">
        <button type="button" onClick={onForgot} className="h-11 px-2 font-bold text-primary-ink underline underline-offset-2">
          ¿Olvidaste tu contraseña?
        </button>
        <p>
          ¿Todavía no tienes cuenta?{' '}
          <button type="button" onClick={onSignup} className="font-bold text-primary-ink underline underline-offset-2">
            Crear una
          </button>
        </p>
      </div>

      <DemoAccounts withPassword />
    </form>
  )
}

const EMAIL_STEP_TEXT: Record<Mode, { title: string; intro: string; button: string }> = {
  login: { title: 'Entra a tu cuenta', intro: 'Te mandamos un código para entrar.', button: 'Mandar código' },
  signup: { title: 'Crea tu cuenta', intro: 'Te mandamos un código para confirmar tu correo.', button: 'Crear cuenta' },
  reset: {
    title: 'Crea una contraseña nueva',
    intro: 'Te mandamos un código para confirmar que el correo es tuyo. Después escribes la contraseña nueva.',
    button: 'Mandar código',
  },
}

function EmailStep({
  mode,
  name,
  shopName,
  email,
  onName,
  onShopName,
  onEmail,
  onMode,
  onMethod,
  onSent,
}: {
  mode: Mode
  name: string
  shopName: string
  email: string
  onName: (value: string) => void
  onShopName: (value: string) => void
  onEmail: (value: string) => void
  onMode: (mode: Mode) => void
  onMethod: (method: LoginMethod) => void
  onSent: (challenge: CodeChallenge) => void
}) {
  const { requestLoginCode, requestSignupCode } = useSession()
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const isSignup = mode === 'signup'
  const text = EMAIL_STEP_TEXT[mode]

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (isSignup && !name.trim()) return setError('Escribe tu nombre.')
    if (isSignup && !shopName.trim()) return setError('Escribe el nombre de tu pastelería.')
    if (!email.trim()) return setError('Escribe tu correo.')
    setSending(true)
    try {
      onSent(isSignup ? await requestSignupCode(name, shopName, email) : await requestLoginCode(email))
    } catch (err) {
      setError(errorMessage(err, 'No pudimos mandar el código. Intenta otra vez.'))
      setSending(false)
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      {mode === 'reset' && (
        <button
          type="button"
          onClick={() => onMode('login')}
          className="-mt-2 -ml-2 inline-flex h-11 items-center gap-1 self-start px-2 text-label text-primary-ink"
        >
          <BackIcon size={20} />
          Volver a entrar
        </button>
      )}

      <div className="text-center">
        <h1 className="font-heading text-title">{text.title}</h1>
        <p className="mt-1 text-ink-muted">{text.intro}</p>
      </div>

      {mode === 'login' && <MethodChoice value="code" onChange={onMethod} />}

      {isSignup && (
        <Field label="Tu nombre" htmlFor="nombre">
          <TextInput id="nombre" autoComplete="name" value={name} onChange={(e) => (onName(e.target.value), setError(''))} />
        </Field>
      )}

      {isSignup && (
        <Field label="Nombre de la pastelería" htmlFor="pasteleria" hint="Así se llamará el link para tus clientes.">
          <TextInput
            id="pasteleria"
            autoComplete="organization"
            value={shopName}
            onChange={(e) => (onShopName(e.target.value), setError(''))}
          />
        </Field>
      )}

      <Field label="Correo" htmlFor="correo" hint="Ahí te llega el código." error={error}>
        <TextInput
          id="correo"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          invalid={Boolean(error)}
          value={email}
          onChange={(e) => (onEmail(e.target.value), setError(''))}
        />
      </Field>

      <PrimaryButton type="submit" disabled={sending}>
        {sending ? 'Mandando el código…' : text.button}
      </PrimaryButton>

      {mode !== 'reset' && (
        <p className="text-center text-ink-muted">
          {isSignup ? '¿Ya tienes cuenta?' : '¿Todavía no tienes cuenta?'}{' '}
          <button
            type="button"
            onClick={() => {
              onMode(isSignup ? 'login' : 'signup')
              setError('')
            }}
            className="font-bold text-primary-ink underline underline-offset-2"
          >
            {isSignup ? 'Entrar' : 'Crear una'}
          </button>
        </p>
      )}

      {mode !== 'signup' && <DemoAccounts withPassword={false} />}
    </form>
  )
}

function CodeStep({
  mode,
  email,
  challenge,
  resend,
  onResent,
  onBack,
}: {
  mode: Mode
  email: string
  challenge: CodeChallenge
  resend: () => Promise<CodeChallenge>
  onResent: (challenge: CodeChallenge) => void
  onBack: () => void
}) {
  const { verifyCode, setPassword } = useSession()
  const [code, setCode] = useState('')
  const [password, setNewPassword] = useState('')
  const [error, setError] = useState('')
  const [passwordProblem, setPasswordProblem] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  const waitSeconds = useSecondsUntil(challenge.resendAt)
  const isReset = mode === 'reset'

  async function check(value: string) {
    if (value.length < CODE_LENGTH) return setError(`Escribe los ${CODE_LENGTH} números del código.`)
    if (isReset) {
      const problem = passwordError(password)
      if (problem) return setPasswordProblem(problem)
    }
    setSending(true)
    try {
      // Si todo es correcto, la sesión se abre y esta pantalla desaparece.
      if (isReset) await setPassword(email, value, password)
      else await verifyCode(email, value)
    } catch (err) {
      setError(errorMessage(err, 'No pudimos revisar el código. Intenta otra vez.'))
      setCode('')
      setSending(false)
    }
  }

  async function askAgain() {
    setError('')
    setNotice('')
    try {
      onResent(await resend())
      setCode('')
      setNotice('Te mandamos un código nuevo.')
    } catch (err) {
      setError(errorMessage(err, 'No pudimos mandar otro código. Intenta otra vez.'))
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void check(code)
      }}
      className="flex flex-col gap-5"
    >
      <button type="button" onClick={onBack} className="-mt-2 -ml-2 inline-flex h-11 items-center gap-1 self-start px-2 text-label text-primary-ink">
        <BackIcon size={20} />
        Cambiar correo
      </button>

      <div className="text-center">
        <h1 className="font-heading text-title">{isReset ? 'Código y contraseña nueva' : 'Escribe el código'}</h1>
        <p className="mt-1 text-ink-muted">
          Lo mandamos a <strong className="text-ink">{challenge.sentTo}</strong>. Vence en 10 minutos. Si no lo ves, revisa la carpeta de spam.
        </p>
      </div>

      {/* Solo llega en modo muestra o con la API en el perfil dev. En producción el código viaja únicamente en el correo. */}
      {challenge.demoCode && (
        <p role="status" className="rounded-md bg-primary-soft px-4 py-3 text-center text-label font-normal text-primary-ink">
          Modo de prueba. Tu código es{' '}
          <strong className="font-bold tracking-widest">{challenge.demoCode}</strong>
        </p>
      )}

      <Field label="Código de 6 números" htmlFor="codigo" error={error}>
        <TextInput
          id="codigo"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={CODE_LENGTH}
          invalid={Boolean(error)}
          value={code}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH)
            setCode(digits)
            setError('')
            // Al completar los 6 números se revisa solo, sin tocar el botón. Con contraseña nueva
            // no: falta escribirla.
            if (!isReset && digits.length === CODE_LENGTH && !sending) void check(digits)
          }}
          className="text-center text-amount tracking-[0.4em]"
        />
      </Field>

      {isReset && (
        <Field label="Contraseña nueva" htmlFor="contrasena-nueva" hint="Al menos 8 caracteres." error={passwordProblem}>
          <PasswordInput
            id="contrasena-nueva"
            autoComplete="new-password"
            invalid={Boolean(passwordProblem)}
            value={password}
            onChange={(e) => (setNewPassword(e.target.value), setPasswordProblem(''))}
          />
        </Field>
      )}

      <PrimaryButton type="submit" disabled={sending}>
        {sending ? 'Revisando…' : isReset ? 'Guardar y entrar' : mode === 'signup' ? 'Crear cuenta' : 'Entrar'}
      </PrimaryButton>

      <div className="text-center" aria-live="polite">
        {notice && <p className="mb-1 text-label font-normal text-paid">{notice}</p>}
        {waitSeconds > 0 ? (
          <p className="text-ink-muted">Puedes pedir otro código en {waitSeconds} s</p>
        ) : (
          <button type="button" onClick={askAgain} className="h-11 px-2 font-bold text-primary-ink underline underline-offset-2">
            Mandar otro código
          </button>
        )}
      </div>
    </form>
  )
}

/** Segundos que faltan para una hora, actualizados cada segundo. */
function useSecondsUntil(target: Date): number {
  const [now, setNow] = useState(() => Date.now())
  const targetMs = target.getTime()
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [targetMs])
  return Math.max(0, Math.ceil((targetMs - now) / 1000))
}
