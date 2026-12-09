import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User as FirebaseUser } from 'firebase/auth'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { DEMO_PASSWORD, USERS, type User } from '../config'
import { firebase } from '../firebase'
import { SessionContext, type Session } from './context'
import { loadUserId, saveUserId } from './storage'

export function SessionProvider({ children }: { children: ReactNode }) {
  return firebase ? <FirebaseSession>{children}</FirebaseSession> : <DemoSession>{children}</DemoSession>
}

/* ---------- Modo muestra ---------- */

function DemoSession({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | undefined>(() => loadUserId())
  const user = USERS.find((u) => u.id === userId)

  const session = useMemo<Session>(
    () => ({
      mode: 'demo',
      status: user ? 'signed-in' : 'signed-out',
      user,
      login: async (id, password) => {
        if (password.trim() !== DEMO_PASSWORD) return 'Esa contraseña no es. Revisa e intenta otra vez.'
        saveUserId(id)
        setUserId(id)
        return undefined
      },
      logout: () => {
        saveUserId(undefined)
        setUserId(undefined)
      },
    }),
    [user],
  )

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
}

/* ---------- Firebase ---------- */

function toAppUser(fbUser: FirebaseUser): User {
  const email = fbUser.email?.toLowerCase() ?? ''
  return USERS.find((u) => u.email.toLowerCase() === email) ?? { id: email || fbUser.uid, name: fbUser.displayName ?? email, email }
}

function loginErrorMessage(code: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'Esa contraseña no es. Revisa e intenta otra vez.'
    case 'auth/network-request-failed':
      return 'No hay internet. Para entrar la primera vez se necesita conexión.'
    case 'auth/too-many-requests':
      return 'Fueron muchos intentos. Espera unos minutos y vuelve a intentar.'
    default:
      return 'No se pudo entrar. Intenta otra vez.'
  }
}

function FirebaseSession({ children }: { children: ReactNode }) {
  const { auth } = firebase!
  const [state, setState] = useState<{ status: Session['status']; user?: User }>({ status: 'checking' })

  // Firebase recuerda la sesión en el celular: solo se pide la contraseña una vez.
  useEffect(
    () =>
      onAuthStateChanged(auth, (fbUser) => {
        setState(fbUser ? { status: 'signed-in', user: toAppUser(fbUser) } : { status: 'signed-out' })
      }),
    [auth],
  )

  const session = useMemo<Session>(
    () => ({
      mode: 'firebase',
      status: state.status,
      user: state.user,
      login: async (id, password) => {
        const user = USERS.find((u) => u.id === id)
        if (!user) return 'No encontramos a esa persona.'
        try {
          await signInWithEmailAndPassword(auth, user.email, password)
          return undefined
        } catch (error) {
          return loginErrorMessage((error as { code?: string }).code ?? '')
        }
      },
      logout: () => {
        void signOut(auth)
      },
    }),
    [auth, state],
  )

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
}
