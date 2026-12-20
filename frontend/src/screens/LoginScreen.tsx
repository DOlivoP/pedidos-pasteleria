import { useEffect, useState, type FormEvent } from 'react'
import { AlertIcon, BackIcon, CashIcon, ChartIcon, ShareIcon, TodayIcon } from '../components/icons'
import { LogoBadge, LogoFull } from '../components/Logo'
import { Field, PasswordInput, PrimaryButton, SecondaryButton, TextInput } from '../components/ui'
import {
  CODE_LENGTH,
  forgetAccount,
  lastLoginMethod,
  MIN_PASSWORD_LENGTH,
  passwordError,
  rememberedAccount,
  type LoginMethod,
  type RememberedAccount,
} from '../services/authService'
import { DEMO_QUERY } from '../services/demo'
import { errorMessage, ServiceError } from '../services/errors'
import { isApiEnabled } from '../services/http'
import { DEMO_PASSWORD } from '../services/mock/users'
import { useBrand, useSession } from '../store/context'
import type { CodeChallenge } from '../types/user'

/** login: entrar. signup: crear cuenta. reset: crear una contraseña nueva con un código. */
type Mode = 'login' | 'signup' | 'reset'

/*
  Entrar, crear una cuenta o crear una contraseña nueva.
  - Entrar: con correo y contraseña, o con un código si la persona lo prefiere o todavía no
    tiene contraseña.
  - Crear cuenta: nombre, pastelería, correo y contraseña. Después llega un código que confirma
    el correo, y con él se crea la cuenta ya con su contraseña.
  - "¿Olvidaste tu contraseña?" es el camino del código, y en el segundo paso pide también la
    contraseña nueva.
  - Si alguien ya entró en este navegador, la entrada muestra su cuenta en lugar del campo del
    correo y solo pide la contraseña o el código. "Usar otra cuenta" la olvida.
*/
export function LoginScreen() {
  const { signedOutReason, requestLoginCode, requestSignupCode } = useSession()
  const { forgetBrand } = useBrand()
  const [mode, setMode] = useState<Mode>('login')
  const [method, setMethod] = useState<LoginMethod>(lastLoginMethod)
  const [remembered, setRemembered] = useState(rememberedAccount)
  const [name, setName] = useState('')
  const [shopName, setShopName] = useState('')
  const [email, setEmail] = useState(() => remembered?.email ?? '')
  // La contraseña de una cuenta nueva: se escribe en el primer paso y se manda con el código.
  const [newPassword, setNewPassword] = useState('')
  const [challenge, setChallenge] = useState<CodeChallenge>()

  const changeMode = (next: Mode) => {
    setMode(next)
    setChallenge(undefined)
    // Al volver de "Crear cuenta" la tarjeta sigue mostrando la cuenta recordada: el correo que se
    // manda tiene que ser el suyo, no el que se escribió en el otro formulario.
    if (next === 'login' && remembered) setEmail(remembered.email)
  }

  // La marca guardada también es de esa cuenta: al olvidarla, la entrada vuelve a la neutral.
  const switchAccount = () => {
    forgetAccount()
    forgetBrand()
    setRemembered(undefined)
    setEmail('')
  }
  const account = remembered ? { account: remembered, onForget: switchAccount } : undefined

  return (
    <div className="flex h-full">
      <BrandPanel />
      <main className="flex h-full min-w-0 flex-1 flex-col overflow-y-auto px-6 pt-12 pb-6 lg:px-10 lg:py-10">
        {/* En el celular el formulario va arriba; en computadora, centrado junto al panel. */}
        <div className="mx-auto flex w-full max-w-[432px] flex-col gap-6 *:shrink-0 lg:my-auto lg:max-w-[400px]">
          <div className="flex justify-center lg:hidden">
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
              signupPassword={newPassword}
              challenge={challenge}
              onResent={setChallenge}
              resend={() => (mode === 'signup' ? requestSignupCode(name, shopName, email) : requestLoginCode(email))}
              onBack={() => setChallenge(undefined)}
            />
          ) : mode === 'login' && method === 'password' ? (
            <PasswordStep
              remembered={account}
              email={email}
              onEmail={setEmail}
              onUseCode={() => setMethod('code')}
              onForgot={() => changeMode('reset')}
              onSignup={() => changeMode('signup')}
            />
          ) : (
            <EmailStep
              remembered={mode === 'login' ? account : undefined}
              mode={mode}
              name={name}
              shopName={shopName}
              email={email}
              password={newPassword}
              onName={setName}
              onShopName={setShopName}
              onEmail={setEmail}
              onPassword={setNewPassword}
              onMode={changeMode}
              onUsePassword={() => setMethod('password')}
              onSent={setChallenge}
            />
          )}
        </div>
      </main>
    </div>
  )
}

const BRAND_POINTS = [
  { Icon: TodayIcon, text: 'Registra cada pedido con su fecha de entrega.' },
  { Icon: CashIcon, text: 'Anota los pagos y ve cuánto te falta cobrar.' },
  { Icon: ChartIcon, text: 'Revisa las estadísticas de tus ventas.' },
  { Icon: ShareIcon, text: 'Comparte el link de tu catálogo para que tus clientes hagan su pedido.' },
]

/**
 * El panel del color de la pastelería que acompaña a la entrada en computadora. Dice en
 * qué ayuda la app, para quien llega sin conocerla. En el celular no se muestra.
 */
function BrandPanel() {
  const { brand } = useBrand()
  return (
    <aside
      aria-label="Qué puedes hacer aquí"
      className="hidden w-[420px] shrink-0 flex-col justify-center gap-7 overflow-y-auto bg-primary p-12 text-white lg:flex xl:w-[520px] xl:p-14"
    >
      <div className="flex items-center gap-3">
        <span className="rounded-md bg-surface p-0.5">
          <LogoBadge />
        </span>
        <span className="font-heading text-section">{brand.name}</span>
      </div>
      <p className="font-heading text-[32px] leading-[40px] font-bold xl:text-[36px] xl:leading-[44px]">Lleva el control de tus pedidos y tus ventas.</p>
      <ul className="flex flex-col gap-3.5">
        {BRAND_POINTS.map(({ Icon, text }) => (
          <li key={text} className="flex items-center gap-3 text-[16px] leading-[22px] font-medium">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-md bg-white/15">
              <Icon size={20} />
            </span>
            {text}
          </li>
        ))}
      </ul>
      <p className="mt-6 text-caption">
        Diseño y desarrollo:{' '}
        <a href="https://danielolivo-omega.vercel.app/" target="_blank" rel="noopener noreferrer" className="font-bold text-white underline underline-offset-2">
          Daniel Olivo
        </a>
      </p>
    </aside>
  )
}

/**
 * Abre la demo pública. Es un enlace normal, y no navigate, porque la demo necesita recargar la
 * página (ver services/demo.ts). También explica la espera del servidor, que la demo no tiene.
 */
function DemoLink() {
  return (
    <div className="flex flex-col gap-2 rounded-md bg-muted px-4 py-4 text-center">
      <p className="text-label font-normal text-ink-muted">¿Solo quieres ver cómo funciona?</p>
      <a
        href={`/${DEMO_QUERY}`}
        className="flex h-12 items-center justify-center rounded-md border-[1.5px] border-line-strong bg-surface font-bold text-ink no-underline"
      >
        Ver la demo
      </a>
      <p className="text-caption text-ink-muted">Abre al instante, con pedidos de ejemplo y sin crear una cuenta.</p>
      {isApiEnabled() && (
        <p className="text-caption text-ink-muted">
          Con una cuenta, la primera carga puede tardar alrededor de un minuto: el servidor es gratuito y se apaga cuando nadie lo usa.
        </p>
      )}
    </div>
  )
}

/** Las cuentas de ejemplo existen en modo muestra y en la API con el perfil dev. */
function DemoAccounts({ withPassword }: { withPassword: boolean }) {
  if (isApiEnabled() && !import.meta.env.DEV) return null
  return (
    <p className="rounded-md bg-muted px-4 py-3 text-center text-caption text-ink-muted">
      Cuentas de ejemplo: <strong className="text-ink">ana@ejemplo.com</strong> (admin) y <strong className="text-ink">luis@ejemplo.com</strong> (del equipo)
      {withPassword && (
        <>
          , con la contraseña <strong className="text-ink">{DEMO_PASSWORD}</strong>
        </>
      )}
      .
    </p>
  )
}

/** "¿Es tu primera vez aquí? Registra tu pastelería" o "¿Ya tienes cuenta? Entrar". */
function SwitchAccountMode({ toSignup, onClick }: { toSignup: boolean; onClick: () => void }) {
  return (
    <p className="text-center text-ink-muted">
      {toSignup ? '¿Es tu primera vez aquí?' : '¿Ya tienes cuenta?'}{' '}
      <button type="button" onClick={onClick} className="font-bold text-primary-ink underline underline-offset-2">
        {toSignup ? 'Registra tu pastelería' : 'Entrar'}
      </button>
    </p>
  )
}

/** La cuenta que ya entró en este navegador, con la forma de olvidarla. */
type RememberedProps = { account: RememberedAccount; onForget: () => void }

/**
 * "Continuar como": ocupa el lugar del campo del correo. El correo va también en un campo oculto
 * para que el gestor de contraseñas del navegador sepa de qué cuenta es la contraseña.
 */
function RememberedAccountCard({ account, onForget }: RememberedProps) {
  const { brand } = useBrand()
  return (
    <div className="flex flex-col gap-1">
      <span className="text-label">Continuar como</span>
      <div className="flex items-center gap-3 rounded-md border-[1.5px] border-line bg-surface p-3">
        <LogoBadge />
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold">{account.name}</div>
          <div className="truncate text-caption text-ink-muted">{brand.name}</div>
          <div className="truncate text-caption text-ink-muted">{account.email}</div>
        </div>
      </div>
      <input type="email" name="username" autoComplete="username" value={account.email} readOnly hidden />
      <button type="button" onClick={onForget} className="h-11 self-end px-2 font-bold text-primary-ink underline underline-offset-2">
        Usar otra cuenta
      </button>
    </div>
  )
}

function PasswordStep({
  remembered,
  email,
  onEmail,
  onUseCode,
  onForgot,
  onSignup,
}: {
  remembered: RememberedProps | undefined
  email: string
  onEmail: (value: string) => void
  onUseCode: () => void
  onForgot: () => void
  onSignup: () => void
}) {
  const { loginWithPassword } = useSession()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [wrongPassword, setWrongPassword] = useState(false)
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
      setWrongPassword(err instanceof ServiceError && err.code === 'unauthorized')
      setSending(false)
    }
  }

  const clearError = () => {
    setError('')
    setWrongPassword(false)
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <h1 className="text-center font-heading text-title">Entra a tu cuenta</h1>

      {remembered ? (
        <RememberedAccountCard {...remembered} />
      ) : (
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
            onChange={(e) => (onEmail(e.target.value), clearError())}
          />
        </Field>
      )}

      <div className="flex flex-col gap-1">
        <Field label="Contraseña" htmlFor="contrasena" error={error}>
          <PasswordInput
            id="contrasena"
            // Con la cuenta ya puesta, lo único que falta escribir es la contraseña.
            autoFocus={Boolean(remembered)}
            autoComplete="current-password"
            invalid={Boolean(error)}
            value={password}
            onChange={(e) => (setPassword(e.target.value), clearError())}
          />
        </Field>
        {/* Las cuentas creadas antes de la contraseña, y las que agrega un admin, todavía no tienen una. */}
        {wrongPassword && <p className="text-caption text-ink-muted">¿Todavía no tienes contraseña? Entra con un código y créala en Ajustes.</p>}
      </div>

      <PrimaryButton type="submit" disabled={sending}>
        {sending ? 'Entrando…' : 'Entrar'}
      </PrimaryButton>

      <button type="button" onClick={onForgot} className="-mt-2 h-11 self-center px-2 font-bold text-primary-ink underline underline-offset-2">
        ¿Olvidaste tu contraseña?
      </button>

      <div className="flex items-center gap-3 text-caption text-ink-muted" aria-hidden="true">
        <span className="h-px grow bg-line" />o<span className="h-px grow bg-line" />
      </div>

      <SecondaryButton type="button" onClick={onUseCode} className="w-full">
        Entrar con un código por correo
      </SecondaryButton>

      <SwitchAccountMode toSignup onClick={onSignup} />

      <DemoLink />

      {!remembered && <DemoAccounts withPassword />}
    </form>
  )
}

const EMAIL_STEP_TEXT: Record<Mode, { title: string; intro: string; button: string }> = {
  login: { title: 'Entra con un código', intro: 'Te mandamos un código de 6 números a tu correo.', button: 'Mandar código' },
  signup: { title: 'Crea tu cuenta', intro: 'Te mandamos un código para confirmar tu correo.', button: 'Crear cuenta' },
  reset: {
    title: 'Crea una contraseña nueva',
    intro: 'Te mandamos un código para confirmar que el correo es tuyo. Después escribes la contraseña nueva.',
    button: 'Mandar código',
  },
}

function EmailStep({
  remembered,
  mode,
  name,
  shopName,
  email,
  password,
  onName,
  onShopName,
  onEmail,
  onPassword,
  onMode,
  onUsePassword,
  onSent,
}: {
  /** Solo al entrar: al crear una cuenta o una contraseña nueva se escribe el correo. */
  remembered: RememberedProps | undefined
  mode: Mode
  name: string
  shopName: string
  email: string
  password: string
  onName: (value: string) => void
  onShopName: (value: string) => void
  onEmail: (value: string) => void
  onPassword: (value: string) => void
  onMode: (mode: Mode) => void
  onUsePassword: () => void
  onSent: (challenge: CodeChallenge) => void
}) {
  const { requestLoginCode, requestSignupCode } = useSession()
  const [error, setError] = useState('')
  const [passwordProblem, setPasswordProblem] = useState('')
  const [sending, setSending] = useState(false)
  const isSignup = mode === 'signup'
  const text = EMAIL_STEP_TEXT[mode]

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (isSignup && !name.trim()) return setError('Escribe tu nombre.')
    if (isSignup && !shopName.trim()) return setError('Escribe el nombre de tu pastelería.')
    if (!email.trim()) return setError('Escribe tu correo.')
    // La contraseña se revisa antes de mandar el código, para no hacer esperar un correo en balde.
    if (isSignup) {
      const problem = passwordError(password)
      if (problem) return setPasswordProblem(problem)
    }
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

      {remembered ? (
        <>
          <RememberedAccountCard {...remembered} />
          {error && (
            <p role="alert" className="-mt-3 text-caption text-unpaid">
              {error}
            </p>
          )}
        </>
      ) : (
        <Field label="Correo" htmlFor="correo" hint="Ahí te llega el código." error={error}>
          <TextInput
            id="correo"
            type="email"
            inputMode="email"
            autoComplete={isSignup ? 'username' : 'email'}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            invalid={Boolean(error)}
            value={email}
            onChange={(e) => (onEmail(e.target.value), setError(''))}
          />
        </Field>
      )}

      {isSignup && (
        <Field label="Contraseña" htmlFor="contrasena-cuenta" hint={`Al menos ${MIN_PASSWORD_LENGTH} caracteres.`} error={passwordProblem}>
          <PasswordInput
            id="contrasena-cuenta"
            autoComplete="new-password"
            invalid={Boolean(passwordProblem)}
            value={password}
            onChange={(e) => (onPassword(e.target.value), setPasswordProblem(''))}
          />
        </Field>
      )}

      <PrimaryButton type="submit" disabled={sending}>
        {sending ? 'Mandando el código…' : text.button}
      </PrimaryButton>

      {mode === 'login' && (
        <SecondaryButton type="button" onClick={onUsePassword} className="w-full">
          Entrar con contraseña
        </SecondaryButton>
      )}

      {mode !== 'reset' && (
        <SwitchAccountMode
          toSignup={!isSignup}
          onClick={() => {
            onMode(isSignup ? 'login' : 'signup')
            setError('')
            setPasswordProblem('')
          }}
        />
      )}

      {mode === 'login' && <DemoLink />}

      {mode !== 'signup' && !remembered && <DemoAccounts withPassword={false} />}
    </form>
  )
}

function CodeStep({
  mode,
  email,
  signupPassword,
  challenge,
  resend,
  onResent,
  onBack,
}: {
  mode: Mode
  email: string
  /** La contraseña que se escribió al crear la cuenta. Solo cuenta en mode "signup". */
  signupPassword: string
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
      // Si todo es correcto, la sesión se abre y esta pantalla desaparece. Una cuenta nueva se
      // crea con su contraseña: la API lo hace en la misma petición que revisa el código.
      if (isReset) await setPassword(email, value, password)
      else if (mode === 'signup') await setPassword(email, value, signupPassword)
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

  const title = isReset ? 'Código y contraseña nueva' : mode === 'signup' ? 'Confirma tu correo' : 'Escribe el código'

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
        {mode === 'signup' ? 'Cambiar mis datos' : 'Cambiar correo'}
      </button>

      <div className="text-center">
        <h1 className="font-heading text-title">{title}</h1>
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
        <Field label="Contraseña nueva" htmlFor="contrasena-nueva" hint={`Al menos ${MIN_PASSWORD_LENGTH} caracteres.`} error={passwordProblem}>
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
