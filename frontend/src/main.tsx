import "./i18n"; // 🔥 เอาไว้บนสุด

import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import './styles/index.css'
import "../runtime.js"
import "@wailsio/runtime";
import { routeTree } from './routeTree.gen.js'

const router = createRouter({ routeTree })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

const rootElement = document.getElementById('root')!

const root = ReactDOM.createRoot(rootElement)

class StartupErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Launcher UI failed to render', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 32, color: '#f5f3ff', background: '#171622', fontFamily: 'Segoe UI, sans-serif' }}>
          <section style={{ width: 'min(680px, 100%)', padding: 28, border: '1px solid #55477b', borderRadius: 18, background: '#211c30' }}>
            <h1 style={{ margin: '0 0 10px', fontSize: 24 }}>Sunbringer Launcher เปิดหน้าไม่สำเร็จ</h1>
            <p style={{ color: '#c6bddb' }}>คัดลอกข้อความด้านล่างแล้วส่งมาเพื่อหาสาเหตุได้เลย</p>
            <pre style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', padding: 16, borderRadius: 10, background: '#100e18', color: '#ffbdc8' }}>{this.state.error.stack || this.state.error.message}</pre>
            <button onClick={() => window.location.reload()} style={{ padding: '10px 16px', border: 0, borderRadius: 9, color: '#171622', background: '#c7b8ff', cursor: 'pointer' }}>โหลดใหม่</button>
          </section>
        </main>
      )
    }
    return this.props.children
  }
}

root.render(
  <StrictMode>
    <StartupErrorBoundary>
      <RouterProvider router={router} />
    </StartupErrorBoundary>
  </StrictMode>
)
