import { StrictMode, Component, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './workshopTheme.css'
import { AuthProvider } from './AuthContext.jsx'
import { parseRoute } from './routing.js'

const App = lazy(() => import('./App.jsx'))
const WorkshopApp = lazy(() => import('./WorkshopApp.jsx'))
const PublicReader = lazy(() => import('./PublicReader.jsx'))
const PublicRead = lazy(() => import('./PublicRead.jsx'))
const AdminApp = lazy(() => import('./AdminApp.jsx'))
const BesokApp = lazy(() => import('./besok/BesokApp.jsx'))
const KlassSida = lazy(() => import('./besok/KlassSida.jsx'))

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }
  componentDidCatch(error, info) {
    console.error('App crashed:', error, info?.componentStack)
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '2rem', fontFamily: 'sans-serif', background: '#fff', color: '#111', minHeight: '100vh' }}>
          <h1>Något gick fel</h1>
          <p>Appen kraschade. Prova att ladda om sidan.</p>
          <button onClick={() => window.location.reload()} style={{ padding: '8px 16px', marginTop: '1rem' }}>
            Ladda om
          </button>
          <details style={{ marginTop: '1rem', color: '#666' }} open>
            <summary>Teknisk info</summary>
            <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{String(this.state.error?.stack || this.state.error)}</pre>
          </details>
        </div>
      )
    }
    return this.props.children
  }
}

const route = parseRoute(window.location.pathname, window.location.hostname)
const fallback = <div style={{ padding: 24, fontFamily: 'sans-serif' }}>Laddar…</div>

function Root() {
  // Public reader — no auth required.
  if (route.name === 'read') {
    return (
      <Suspense fallback={fallback}>
        <PublicRead shareId={route.shareId} />
      </Suspense>
    )
  }
  if (route.name === 'play') {
    return (
      <Suspense fallback={fallback}>
        <PublicReader shareId={route.shareId} />
      </Suspense>
    )
  }
  if (route.name === 'klass') {
    return (
      <Suspense fallback={fallback}>
        <KlassSida kod={route.kod} />
      </Suspense>
    )
  }
  if (route.name === 'besok') {
    return (
      <AuthProvider>
        <Suspense fallback={fallback}>
          <BesokApp />
        </Suspense>
      </AuthProvider>
    )
  }
  if (route.name === 'workshop') {
    return (
      <AuthProvider>
        <Suspense fallback={fallback}>
          <WorkshopApp />
        </Suspense>
      </AuthProvider>
    )
  }
  if (route.name === 'admin') {
    return (
      <AuthProvider>
        <Suspense fallback={fallback}>
          <AdminApp />
        </Suspense>
      </AuthProvider>
    )
  }
  return (
    <AuthProvider>
      <Suspense fallback={fallback}>
        <App />
      </Suspense>
    </AuthProvider>
  )
}

// The simple reader (public/lite.js) has taken over the page: do not mount.
if (!window.__VV_LITE__) createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <Root />
    </ErrorBoundary>
  </StrictMode>,
)
