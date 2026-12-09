import { useState } from 'react'
import { LogoFull } from '../components/Logo'
import { PrimaryButton } from '../components/ui'
import { useSession } from '../store/context'

export function LoginScreen() {
  const { login, loginUsers } = useSession()
  const [userId, setUserId] = useState(loginUsers[0]?.id ?? '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const user = loginUsers.find((u) => u.id === userId) ?? loginUsers[0]

  if (!user) {
    return (
      <main className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
        <p role="alert">No pudimos cargar la pantalla de entrada.</p>
        <PrimaryButton onClick={() => window.location.reload()}>Intentar de nuevo</PrimaryButton>
      </main>
    )
  }

  return (
    <main className="flex h-full flex-col gap-6 overflow-y-auto px-6 pt-14 pb-6">
      <div className="flex justify-center">
        <LogoFull />
      </div>

      <form
        className="flex flex-col gap-6"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!password) {
            setError('Escribe tu contraseña.')
            return
          }
          setSending(true)
          const message = await login(user.id, password)
          // Si entró bien, esta pantalla desaparece; solo se actualiza si hubo error.
          if (message) {
            setError(message)
            setSending(false)
          }
        }}
      >
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 w-full text-center font-titulos text-titulo-pantalla">¿Quién eres?</legend>
          <div className="flex gap-3">
            {loginUsers.map((u) => {
              const selected = u.id === userId
              return (
                <button
                  key={u.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setUserId(u.id)
                    setError('')
                  }}
                  className={`flex flex-1 basis-0 flex-col items-center gap-2 rounded-lg px-2 py-4 font-bold text-tinta ${selected ? 'border-2 border-rosa-fuerte bg-rosa-suave' : 'border-[1.5px] border-borde-control bg-superficie'}`}
                >
                  <span className="inline-flex size-12 items-center justify-center rounded-pill border border-borde bg-superficie font-titulos text-[22px] font-semibold text-dorado-oscuro">
                    {u.name.charAt(0)}
                  </span>
                  {u.name}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="flex flex-col gap-1">
          <label htmlFor="clave" className="text-etiqueta">
            Contraseña de {user.name}
          </label>
          <div className={`flex h-13 items-center rounded-md border-[1.5px] bg-superficie pr-1 pl-4 ${error ? 'border-sin-pago' : 'border-borde-control'}`}>
            <input
              id="clave"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setError('')
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby="clave-nota"
              className="h-12 min-w-0 grow bg-transparent text-tinta outline-none"
            />
            <button type="button" onClick={() => setShowPassword((v) => !v)} className="h-12 px-3 text-etiqueta text-dorado-oscuro">
              {showPassword ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>
          <div id="clave-nota" className={`text-detalle ${error ? 'font-bold text-sin-pago' : 'text-tinta-suave'}`} role={error ? 'alert' : undefined}>
            {error || 'Solo se pide una vez en este celular.'}
          </div>
        </div>

        <PrimaryButton type="submit" disabled={sending}>
          {sending ? 'Entrando…' : 'Entrar'}
        </PrimaryButton>
      </form>

      {/* TODO backend: quitar este aviso cuando el inicio de sesión sea real. */}
      <p className="text-center text-detalle text-tinta-suave">Modo muestra: los pedidos son de ejemplo.</p>
    </main>
  )
}
