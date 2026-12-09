import { useEffect, useMemo, useState, type ReactNode } from 'react'
import * as authService from '../services/authService'
import { errorMessage } from '../services/errors'
import type { User } from '../types/user'
import { SessionContext, type Session } from './context'

type State = { status: Session['status']; user?: User; loginUsers: User[] }

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'checking', loginUsers: [] })

  // Al abrir la app: ¿ya había una sesión en este navegador?
  useEffect(() => {
    let cancelled = false
    Promise.all([authService.getCurrentSession(), authService.getLoginUsers()]).then(
      ([session, loginUsers]) => {
        if (cancelled) return
        setState(session ? { status: 'signed-in', user: session.user, loginUsers } : { status: 'signed-out', loginUsers })
      },
      (error) => {
        console.error('No se pudo revisar la sesión', error)
        if (!cancelled) setState({ status: 'signed-out', loginUsers: [] })
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  const session = useMemo<Session>(
    () => ({
      status: state.status,
      user: state.user,
      loginUsers: state.loginUsers,
      login: async (userId, password) => {
        try {
          const { user } = await authService.login(userId, password)
          setState((s) => ({ ...s, status: 'signed-in', user }))
          return undefined
        } catch (error) {
          return errorMessage(error, 'No se pudo entrar. Intenta otra vez.')
        }
      },
      logout: () => {
        void authService.logout()
        setState((s) => ({ ...s, status: 'signed-out', user: undefined }))
      },
    }),
    [state],
  )

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
}
