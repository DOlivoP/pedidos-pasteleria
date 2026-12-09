import { initializeApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from 'firebase/firestore'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export type FirebaseServices = { auth: Auth; db: Firestore }

function connect(): FirebaseServices | null {
  // Sin datos de Firebase la app funciona en "modo muestra".
  if (!config.apiKey || !config.projectId) return null
  const app = initializeApp(config)
  return {
    auth: getAuth(app),
    // La copia local hace que la app funcione sin internet: guarda en el celular
    // y sube los cambios en cuanto regresa la conexión.
    db: initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }),
  }
}

export const firebase = connect()
