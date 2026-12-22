import { Clapperboard } from 'lucide-react'
import { browserLocalPersistence, GoogleAuthProvider, onIdTokenChanged, setPersistence, signInWithPopup, signOut } from 'firebase/auth'
import type { Auth, User } from 'firebase/auth'
import { doc, onSnapshot } from 'firebase/firestore'
import type { Firestore } from 'firebase/firestore'
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Role } from '@cockpit/shared'
import { FirestoreRepository } from '../firestore-repository'
import { Button } from './ui/button'

export function AccessScreen({ title, children }: { title: string; children?: ReactNode }) {
  return <main className="access-screen"><section className="card padded form-card">
    <span className="brand-mark"><Clapperboard size={22} /></span>
    <h1>{title}</h1>{children}
  </section></main>
}

function useSession(auth: Auth, db: Firestore, attempt: number) {
  type Session =
    | { state: 'loading' | 'signedOut' | 'unavailable' | 'denied' }
    | { state: 'allowed'; user: User; role: Role }
  const [session, setSession] = useState<Session>({ state: 'loading' })
  useEffect(() => {
    let current = true
    let generation = 0
    let releaseRoles: (() => void) | undefined
    let timeout: ReturnType<typeof setTimeout> | undefined
    const releaseAuth = onIdTokenChanged(auth, user => {
      const sequence = ++generation
      releaseRoles?.()
      clearTimeout(timeout)
      const valid = () => current && sequence === generation
      if (!user) { setSession({ state: 'signedOut' }); return }

      setSession(previous => previous.state === 'allowed' && previous.user.uid === user.uid ? previous : { state: 'loading' })
      timeout = setTimeout(() => { if (valid()) setSession({ state: 'unavailable' }) }, 15000)
      void user.getIdTokenResult().then(token => {
        if (!valid()) return
        if (token.signInProvider !== 'google.com' || token.claims.email_verified !== true ||
          typeof token.claims.email !== 'string') {
          clearTimeout(timeout)
          setSession({ state: 'denied' })
          return
        }
        releaseRoles = onSnapshot(doc(db, 'members', user.uid), { includeMetadataChanges: true }, snapshot => {
          if (!valid() || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return
          clearTimeout(timeout)
          const member = snapshot.data()
          const role = member?.role
          setSession(member?.email === token.claims.email && (role === 'ADMIN' || role === 'CONTENT_MANAGER')
            ? { state: 'allowed', user, role } : { state: 'denied' })
        }, error => {
          if (!valid()) return
          clearTimeout(timeout)
          setSession({ state: error.code === 'permission-denied' ? 'denied' : 'unavailable' })
        })
      }).catch(() => { if (valid()) { clearTimeout(timeout); setSession({ state: 'unavailable' }) } })
    }, () => { if (current) setSession({ state: 'unavailable' }) })
    return () => { current = false; clearTimeout(timeout); releaseRoles?.(); releaseAuth() }
  }, [auth, db, attempt])
  return session
}

export function FirebaseAccess({ auth, db, render }: {
  auth: Auth; db: Firestore; render: (repository: FirestoreRepository, role: Role, user: User, leave: () => Promise<void>) => ReactNode
}) {
  const [attempt, setAttempt] = useState(0)
  const session = useSession(auth, db, attempt)
  const uid = session.state === 'allowed' ? session.user.uid : null
  const repository = useMemo(() => uid ? new FirestoreRepository(db, uid) : null, [db, uid])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const leave = async () => { await signOut(auth); setError('') }
  const signIn = async () => {
    setBusy(true)
    setError('')
    try {
      await setPersistence(auth, browserLocalPersistence)
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      await signInWithPopup(auth, provider)
    } catch (issue) {
      const code = typeof issue === 'object' && issue && 'code' in issue ? issue.code : null
      setError(code === 'auth/popup-blocked' ? 'Allow sign-in pop-ups and try again.' :
        code === 'auth/popup-closed-by-user' ? 'The sign-in window was closed.' : 'Google sign-in failed. Check your connection and Firebase setup, then try again.')
    } finally { setBusy(false) }
  }
  if (session.state === 'allowed' && repository) return render(repository, session.role, session.user, leave)
  if (session.state === 'loading') return <AccessScreen title="Checking access"><p role="status">Connecting to Firebase…</p></AccessScreen>
  if (session.state === 'denied' || session.state === 'unavailable') {
    return <AccessScreen title={session.state === 'denied' ? 'Access denied' : 'Workspace access unavailable'}>
      <p className="muted">{session.state === 'denied' ? 'This Google account hasn’t been authorized for the workspace.' : 'Firebase could not verify your account. Check your connection and try again.'}</p>
      {error && <p role="alert" className="notice error">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setAttempt(value => value + 1)}>Check again</Button>
        <Button onClick={() => void leave().catch(() => setError('Sign-out failed. Try again.'))}>Sign out</Button>
      </div>
    </AccessScreen>
  }
  return <AccessScreen title="Publishing Cockpit">
    <p className="muted">Sign in with an authorized Google account.</p>
    {error && <p role="alert" className="notice error">{error}</p>}
    <Button disabled={busy} onClick={() => void signIn()}>{busy ? 'Signing in…' : 'Sign in with Google'}</Button>
  </AccessScreen>
}
