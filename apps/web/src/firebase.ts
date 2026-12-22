import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'

const mode = import.meta.env.VITE_COCKPIT_MODE ?? (import.meta.env.DEV ? 'demo' : 'firebase')
export const demoMode = import.meta.env.DEV && mode === 'demo'
const emulatorMode = import.meta.env.DEV && mode === 'emulator'

export function firebaseServices() {
  if (mode !== 'firebase' && !emulatorMode) throw new Error('This build requires Firebase configuration.')
  const config = emulatorMode ? {
    apiKey: 'demo-cockpit-key',
    authDomain: 'demo-cockpit.firebaseapp.com',
    projectId: 'demo-cockpit',
    appId: '1:123456789:web:0123456789abcdef',
  } : {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim(),
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim(),
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim(),
    appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim(),
  }
  if (!emulatorMode && (!/^AIza[\w-]{35}$/.test(config.apiKey ?? '') ||
    !/^[a-z\d][a-z\d.-]+\.[a-z]+$/i.test(config.authDomain ?? '') ||
    !/^[a-z][a-z\d-]{4,28}[a-z\d]$/.test(config.projectId ?? '') ||
    !/^1:\d+:web:[a-f\d]+$/i.test(config.appId ?? ''))) {
    throw new Error('Firebase web configuration is missing or invalid.')
  }
  const app = initializeApp(config)
  const auth = getAuth(app)
  const db = getFirestore(app)
  if (emulatorMode) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099')
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }
  return { auth, db }
}
