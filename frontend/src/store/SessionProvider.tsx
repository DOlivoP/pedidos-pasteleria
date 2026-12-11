import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as authService from '../services/authService'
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

  const expire = useCallback((reason: string) => {
    void authService.logout()
    setState({ status: 'signed-out', signedOutReason: reason })
  }, [])

  const session = useMemo<Session>(
    () => ({
      status: state.status,
      user: state.user,
      signedOutReason: state.signedOutReason,
      requestLoginCode: authService.requestLoginCode,
      requestSignupCode: authService.requestSignupCode,
      verifyCode: async (contact, code) => {
        const { user } = await authService.verifyCode(contact, code)
        setState({ status: 'signed-in', user })
      },
      logout: () => {
        void authService.logout()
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
