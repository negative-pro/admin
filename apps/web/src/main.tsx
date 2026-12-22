import { Activity, CalendarDays, ChevronDown, ChevronRight, CircleAlert, Clapperboard, LayoutDashboard, LibraryBig, Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings2, Sun, Upload, X } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Role, TimeZone } from '@cockpit/shared'
import { LocalRepository, actorNames } from './repository'
import type { ContentRepository, Snapshot } from './repository'
import { demoMode, firebaseServices } from './firebase'
import { AccessScreen, FirebaseAccess } from './components/FirebaseAccess'
import { Dashboard } from './components/Dashboard'
import { ContentTable } from './components/ContentTable'
import { ActivityList, Calendar, Details, Problems, Settings } from './components/Pages'
import { Editor, errorMessage } from './components/Editor'
import { Heading } from './components/common'
import { Button } from './components/ui/button'
import './styles.css'

const navigation = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/library', label: 'Content library', icon: LibraryBig },
  { path: '/upload', label: 'Upload content', icon: Upload },
  { path: '/calendar', label: 'Publishing calendar', icon: CalendarDays },
  { path: '/problems', label: 'Problems', icon: CircleAlert },
  { path: '/activity', label: 'Activity history', icon: Activity },
  { path: '/settings', label: 'Settings', icon: Settings2 },
]
function readPreference(key: string) {
  try { return localStorage.getItem(`cockpit:${key}`) } catch { return null }
}
function usePreference<T extends string>(key: string, initial: T, options: readonly T[]) {
  const [value, setValue] = useState<T>(() => options.find(option => option === readPreference(key)) ?? initial)
  const update = (next: T) => {
    setValue(next)
    try { localStorage.setItem(`cockpit:${key}`, next) } catch { /* The preference remains available for this session. */ }
  }
  return [value, update] as const
}

const route = () => location.hash.slice(1) || '/'
function DemoApp() {
  const [role, onRole] = usePreference<Role>('role', 'ADMIN', ['ADMIN', 'CONTENT_MANAGER'])
  const [zone, onZone] = usePreference<TimeZone>('zone', 'Europe/Berlin', ['Europe/Berlin', 'Asia/Beirut'])
  const [theme, onTheme] = usePreference<'light' | 'dark'>('theme', 'light', ['light', 'dark'])
  const [repository] = useState(() => new LocalRepository(localStorage))
  return <App repository={repository} role={role} demo={{ zone, theme, onRole, onZone, onTheme }} />
}

function App({ repository, role, email, leave, demo }: {
  repository: ContentRepository; role: Role; email?: string | null; leave?: () => Promise<void>;
  demo?: { zone: TimeZone; theme: 'light' | 'dark'; onRole: (role: Role) => void; onZone: (zone: TimeZone) => void; onTheme: (theme: 'light' | 'dark') => void }
}) {
  const [hash, setHash] = useState(route)
  const [state, setState] = useState<{ data: Snapshot | null; error: string }>({ data: null, error: '' })
  const [attempt, setAttempt] = useState(0)
  const [preferenceBusy, setPreferenceBusy] = useState(false)
  const [accountError, setAccountError] = useState('')
  const theme = demo?.theme ?? state.data?.preferences?.theme ?? 'light'
  const zone = demo?.zone ?? state.data?.preferences?.timeZone ?? state.data?.workspaceSettings?.defaultTimeZone ?? 'Europe/Berlin'
  const setTheme = (next: 'light' | 'dark') => {
    if (demo) demo.onTheme(next)
    else void updatePreference({ theme: next })
  }
  const setZone = (next: TimeZone | null) => {
    if (demo && next) demo.onZone(next)
    else void updatePreference({ timeZone: next })
  }
  async function updatePreference(changes: Parameters<NonNullable<ContentRepository['savePreferences']>>[0]) {
    setPreferenceBusy(true)
    setAccountError('')
    try { await repository.savePreferences?.(changes) }
    catch (issue) { setAccountError(errorMessage(issue)) }
    finally { setPreferenceBusy(false) }
  }
  const [collapsed, setCollapsed] = usePreference<'yes' | 'no'>('sidebar', 'no', ['yes', 'no'])
  const [mobile, setMobile] = useState(false)
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    const changed = () => { setHash(route()); setMobile(false); window.scrollTo(0, 0); main.current?.focus() }
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        search.current?.focus()
      }
      if (event.key === 'Escape') setMobile(false)
    }
    window.addEventListener('hashchange', changed)
    window.addEventListener('keydown', shortcut)
    return () => {
      window.removeEventListener('hashchange', changed)
      window.removeEventListener('keydown', shortcut)
    }
  }, [])
  useEffect(() => {
    let received = false
    const timeout = setTimeout(() => {
      if (!received) setState({ data: null, error: 'The workspace could not connect. Check your connection and try again.' })
    }, 12000)
    const stop = repository.subscribe(data => {
      received = true
      setState({ data, error: '' })
    }, issue => {
      received = true
      setState({ data: null, error: errorMessage(issue) })
    })
    return () => { stop(); clearTimeout(timeout) }
  }, [repository, attempt])
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => {
    if (!message) return
    const timeout = setTimeout(() => setMessage(''), 3500)
    return () => clearTimeout(timeout)
  }, [message])

  const [path, params] = hash.split('?')
  const filters = new URLSearchParams(params)
  const detail = path.match(/^\/content\/([^/]+)(\/edit)?$/)
  const active = detail ? '/library' : path
  const label = navigation.find(item => item.path === active)?.label ?? 'Workspace'
  const refresh = () => {
    if (repository.mode === 'demo') setAttempt(value => value + 1)
  }
  const retry = () => { setState({ data: null, error: '' }); setAttempt(value => value + 1) }
  const { data } = state

  return <div className={`shell ${collapsed === 'yes' ? 'collapsed' : ''}`}>
    <a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); main.current?.focus() }}>Skip to content</a>
    {mobile && <button className="nav-overlay" aria-label="Close navigation" onClick={() => setMobile(false)} />}
    <aside className={`sidebar ${mobile ? 'open' : ''}`} id="workspace-navigation">
      <div className="brand"><a href="#/" aria-label="Publishing Cockpit dashboard"><span className="brand-mark"><Clapperboard size={22} strokeWidth={2.2} /></span><span className="brand-text"><strong>Publishing Cockpit</strong><small>YouTube workspace</small></span></a>
        <Button className="icon-button mobile-close" variant="ghost" aria-label="Close navigation" onClick={() => setMobile(false)}><X size={20} /></Button>
      </div>
      <div className="sidebar-body">
        <Button asChild className="sidebar-upload"><a href="#/upload" title="New submission"><Plus size={19} /><span>New submission</span></a></Button>
        <nav aria-label="Workspace"><div className="nav-label">Workspace</div>{navigation.map(({ path, label, icon: Icon }) =>
          <a href={`#${path}`} className={`nav-link ${active === path ? 'active' : ''}`} aria-current={active === path ? 'page' : undefined} title={label} key={path} onClick={() => setMobile(false)}><Icon size={18} /><span>{label}</span></a>)}</nav>
      </div>
      <div className="sidebar-bottom">
        <div className="demo-label"><i /><span>{demo ? 'Demo workspace' : 'Firebase workspace'}</span></div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild><button className="account" aria-label={demo ? `Switch demo role. Current role: ${actorNames[role]}` : `Account menu. Current role: ${actorNames[role]}`}><span className="avatar">{role === 'ADMIN' ? 'AD' : 'CM'}</span><span className="account-copy"><strong>{actorNames[role]}</strong><small>{demo ? 'Demo account' : email}</small></span><ChevronDown className="account-chevron" size={15} /></button></DropdownMenu.Trigger>
          <DropdownMenu.Portal><DropdownMenu.Content className="dropdown" sideOffset={7} align="start">
            {demo ? <DropdownMenu.RadioGroup value={role} onValueChange={value => demo.onRole(value as Role)}>
              <DropdownMenu.RadioItem className="dropdown-item" value="ADMIN"><DropdownMenu.ItemIndicator>✓ </DropdownMenu.ItemIndicator>Administrator</DropdownMenu.RadioItem>
              <DropdownMenu.RadioItem className="dropdown-item" value="CONTENT_MANAGER"><DropdownMenu.ItemIndicator>✓ </DropdownMenu.ItemIndicator>Content Manager</DropdownMenu.RadioItem>
            </DropdownMenu.RadioGroup> : <DropdownMenu.Item className="dropdown-item" onSelect={() => {
              setAccountError('')
              void leave?.().catch(() => setAccountError('Sign-out failed. Try again.'))
            }}>Sign out</DropdownMenu.Item>}
          </DropdownMenu.Content></DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="breadcrumbs">
          <Button className="icon-button desktop-toggle" variant="ghost" aria-label={collapsed === 'yes' ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(collapsed === 'yes' ? 'no' : 'yes')}>{collapsed === 'yes' ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}</Button>
          <Button className="icon-button mobile-toggle" variant="ghost" aria-label="Open navigation" aria-expanded={mobile} aria-controls="workspace-navigation" onClick={() => setMobile(true)}><Menu size={21} /></Button>
          <span className="crumb-root">Workspace</span><ChevronRight size={14} className="crumb-root" /><strong>{label}</strong>
        </div>
        <div className="top-actions">
          <form className="global-search" role="search" onSubmit={event => {
            event.preventDefault()
            location.hash = query.trim() ? `#/library?q=${encodeURIComponent(query.trim())}` : '#/library'
          }}><Search size={16} /><input placeholder="Search content..." aria-label="Search all content" ref={search} value={query} onChange={event => setQuery(event.target.value)} /><kbd>⌘ K</kbd></form>
          <Button className="icon-button theme-toggle" variant="outline" disabled={!data || preferenceBusy} aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={17} /> : <Sun size={18} />}</Button>
        </div>
      </header>
      <main className="main" id="main-content" ref={main} tabIndex={-1}>
        {state.error && <div className="notice error" role="alert">{state.error} <Button variant="outline" onClick={retry}>Try again</Button></div>}
        {!data && !state.error && <div className="notice" role="status">Loading workspace…</div>}
        {accountError && <div className="notice error" role="alert">{accountError}</div>}
        {data && <Page key={hash} path={path} detail={detail} data={data} role={role} zone={zone} theme={theme}
          onRole={demo?.onRole} onZone={setZone} onTheme={setTheme} filters={filters} refresh={refresh} notify={setMessage} repository={repository} preferenceBusy={preferenceBusy} />}
      </main>
    </div>
    {message && <div className="toast" role="status">{message}</div>}
  </div>
}

function Page({ path, detail, data, role, zone, theme, onRole, onZone, onTheme, filters, refresh, notify, repository, preferenceBusy }: {
  path: string; detail: RegExpMatchArray | null; data: Snapshot; role: Role; zone: TimeZone; theme: 'light' | 'dark';
  onRole?: (role: Role) => void; onZone: (zone: TimeZone | null) => void; onTheme: (theme: 'light' | 'dark') => void;
  repository: ContentRepository; preferenceBusy: boolean; filters: URLSearchParams; refresh: () => void; notify: (message: string) => void
}) {
  const saved = (item: Snapshot['content'][number]) => {
    refresh()
    location.hash = `#/content/${item.id}`
    notify(item.status === 'READY' ? 'Submission is ready for review.' : 'Submission saved.')
  }
  if (detail) {
    const item = data.content.find(entry => entry.id === detail[1])
    if (item) return detail[2] ? <Editor item={item} role={role} zone={zone} repository={repository} onSaved={saved} /> :
      <Details item={item} entries={data.activity} role={role} zone={zone} repository={repository} onChange={refresh} />
  }
  switch (path) {
    case '/': return <Dashboard data={data} zone={zone} />
    case '/library': return <><div className="page-heading"><Heading title="Content library" description="Browse and manage videos and Shorts in your workspace." /><Button asChild><a href="#/upload"><Plus size={18} /> New submission</a></Button></div><section className="card"><ContentTable items={data.content} zone={zone} initialSearch={filters.get('q') ?? ''} initialStatus={filters.get('status') ?? ''} /></section></>
    case '/upload': return <Editor role={role} zone={zone} repository={repository} onSaved={saved} />
    case '/calendar': return <Calendar items={data.content} zone={zone} />
    case '/problems': return <Problems items={data.content} />
    case '/activity': return <><div className="page-heading"><Heading title="Activity history" description="Track submissions, changes and publishing events." /></div><section className="card"><ActivityList entries={data.activity} zone={zone} /></section></>
    case '/settings': return <Settings zone={zone} onZone={onZone} theme={theme} onTheme={onTheme} role={role} onRole={onRole} settings={data.workspaceSettings} preferences={data.preferences} repository={repository} busy={preferenceBusy} />
    default: return <div className="card padded"><Heading title="Page unavailable" description="This page or submission could not be found." /><Button asChild className="mt-4"><a href="#/library">Open library</a></Button></div>
  }
}

function start() {
  if (import.meta.env.DEV && demoMode) return <DemoApp />
  try {
    const { auth, db } = firebaseServices()
    return <FirebaseAccess auth={auth} db={db} render={(repository, role, user, leave) =>
      <App key={user.uid} repository={repository} role={role} email={user.email} leave={leave} />} />
  } catch (issue) {
    return <AccessScreen title="Workspace unavailable"><p role="alert" className="muted">{errorMessage(issue)}</p></AccessScreen>
  }
}

createRoot(document.getElementById('root')!).render(<StrictMode>{start()}</StrictMode>)
