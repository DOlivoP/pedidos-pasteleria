import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as authService from '../services/authService'
import { isDemo, leaveDemo } from '../services/demo'
import type { SessionUser } from '../types/user'
import { SessionContext, type Session } from './context'

type State = { status: Session['status']; user?: SessionUser; signedOutReason?: string }

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'checking' })

  // Al abrir la app: ¿ya había una sesión en este navegador?
  useEffect(() => {
    let cancelled = false
    authService.getCurrentSession().then(
      (session) => {
        if (cancelled) return
        setState(session ? { status: 'signed-in', user: session.user } : { status: 'signed-out' })
      },
      (error) => {
        console.error('No se pudo revisar la sesión', error)
        if (!cancelled) setState({ status: 'signed-out' })
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  // Cada vez que alguien entra (o cambia su nombre), la entrada de este navegador lo recuerda
  // para ofrecerle "Continuar como" la próxima vez.
  const { user } = state
  useEffect(() => {
    if (user) authService.rememberAccount(user)
  }, [user])

  const expire = useCallback((reason: string) => {
    void authService.logout()
    // La demo no tiene entrada propia: al terminar la sesión se regresa a la app real.
    if (isDemo()) return leaveDemo()
    setState({ status: 'signed-out', signedOutReason: reason })
  }, [])

  const session = useMemo<Session>(
    () => ({
      status: state.status,
      user: state.user,
      signedOutReason: state.signedOutReason,
      requestLoginCode: authService.requestLoginCode,
      requestSignupCode: authService.requestSignupCode,
      verifyCode: async (email, code) => {
        const { user } = await authService.verifyCode(email, code)
        authService.rememberLoginMethod('code')
        setState({ status: 'signed-in', user })
      },
      loginWithPassword: async (email, password) => {
        const { user } = await authService.loginWithPassword(email, password)
        authService.rememberLoginMethod('password')
        setState({ status: 'signed-in', user })
      },
      setPassword: async (email, code, password) => {
        const { user } = await authService.setPassword(email, code, password)
        // Quien acaba de crear su contraseña la va a querer usar la próxima vez.
        authService.rememberLoginMethod('password')
        setState({ status: 'signed-in', user })
      },
      logout: () => {
        void authService.logout()
        if (isDemo()) return leaveDemo()
        setState({ status: 'signed-out' })
      },
      expire,
      refreshUser: async () => {
        const fresh = await authService.getCurrentSession()
        setState(fresh ? { status: 'signed-in', user: fresh.user } : { status: 'signed-out' })
      },
    }),
    [state, expire],
  )

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
}
