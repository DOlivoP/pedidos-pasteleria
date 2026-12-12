import { useEffect, useState, type FormEvent } from 'react'
import { AlertIcon, BackIcon } from '../components/icons'
import { LogoFull } from '../components/Logo'
import { Field, PrimaryButton, TextInput } from '../components/ui'
import { CODE_LENGTH } from '../services/authService'
import { errorMessage } from '../services/errors'
import { isApiEnabled } from '../services/http'
import { useSession } from '../store/context'
import type { CodeChallenge } from '../types/user'

type Mode = 'login' | 'signup'

/*
  Entrar o crear una cuenta, en dos pasos:
  1. La persona escribe su correo (y, si la cuenta es nueva, su nombre y el
     de su pastelería).
  2. Escribe el código de 6 números que le llegó.
*/
export function LoginScreen() {
  const { signedOutReason, requestLoginCode, requestSignupCode } = useSession()
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [shopName, setShopName] = useState('')
  const [email, setEmail] = useState('')
  const [challenge, setChallenge] = useState<CodeChallenge>()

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
      ) : (
        <EmailStep
          mode={mode}
          name={name}
          shopName={shopName}
          email={email}
          onName={setName}
          onShopName={setShopName}
          onEmail={setEmail}
          onMode={setMode}
          onSent={setChallenge}
        />
      )}
    </main>
  )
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
  onSent: (challenge: CodeChallenge) => void
}) {
  const { requestLoginCode, requestSignupCode } = useSession()
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const isSignup = mode === 'signup'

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
      <div className="text-center">
        <h1 className="font-heading text-title">{isSignup ? 'Crea tu cuenta' : 'Entra a tu cuenta'}</h1>
        <p className="mt-1 text-ink-muted">Te mandamos un código para entrar. No necesitas contraseña.</p>
      </div>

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

      <Field label="Correo" htmlFor="correo" hint="Ahí te llega el código para entrar." error={error}>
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
        {sending ? 'Mandando el código…' : isSignup ? 'Crear cuenta' : 'Mandar código'}
      </PrimaryButton>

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

      {/* Las cuentas de ejemplo existen en modo muestra y en la API con el perfil dev. */}
      {(!isApiEnabled() || import.meta.env.DEV) && (
        <p className="rounded-md bg-muted px-4 py-3 text-center text-caption text-ink-muted">
          Prueba con <strong className="text-ink">ana@ejemplo.com</strong> (admin) o <strong className="text-ink">luis@ejemplo.com</strong> (del equipo). Los pedidos son de ejemplo.
        </p>
      )}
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
  const { verifyCode } = useSession()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  const waitSeconds = useSecondsUntil(challenge.resendAt)

  async function check(value: string) {
    if (value.length < CODE_LENGTH) return setError(`Escribe los ${CODE_LENGTH} números del código.`)
    setSending(true)
    try {
      // Si es correcto, la sesión se abre y esta pantalla desaparece.
      await verifyCode(email, value)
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
        <h1 className="font-heading text-title">Escribe el código</h1>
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
            // Al completar los 6 números se revisa solo, sin tocar el botón.
            if (digits.length === CODE_LENGTH && !sending) void check(digits)
          }}
          className="text-center text-amount tracking-[0.4em]"
        />
      </Field>

      <PrimaryButton type="submit" disabled={sending}>
        {sending ? 'Revisando…' : mode === 'signup' ? 'Crear cuenta' : 'Entrar'}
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
