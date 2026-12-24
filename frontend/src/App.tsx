import { createBrowserRouter, createRoutesFromElements, Link, Navigate, Outlet, Route, RouterProvider } from 'react-router-dom'
import { Intro } from './components/Intro'
import { Layout } from './components/Layout'
import { services } from './data/services'
import { Home } from './pages/Home'
import { ServicePage } from './pages/ServicePage'

const page = <P extends object>(load: () => Promise<{ default: React.ComponentType<P> }>, props?: P) => async () => {
  const { default: Page } = await load()
  return { element: <Page {...(props as P)} /> }
}

const NotFound = () => (
  <>
    <title>Page not found | SpectraOps</title>
    <Intro title="This key doesn’t fit anything">
      <p>There’s no page at this address. It may have moved. <Link viewTransition to="/">Start from the home page</Link>.</p>
    </Intro>
  </>
)

// Shown when a part of the site couldn't be downloaded or something broke.
const Broken = () => (
  <main className="sign-in">
    <h1>This page didn’t load</h1>
    <p>Check your connection, then <a href="">try again</a>.</p>
  </main>
)

const tools = page(() => import('./pages/Tools'))
const legal = (name: 'privacy' | 'terms' | 'cookies') => page(() => import('./pages/Legal'), { page: name })

const router = createBrowserRouter(createRoutesFromElements(
  <Route element={<Outlet />} errorElement={<Broken />} hydrateFallbackElement={<p className="loading">Loading…</p>}>
    <Route path="/admin" lazy={page(() => import('./pages/Staff'))} />
    <Route path="/admin-login" element={<Navigate to="/admin" replace />} />
    <Route path="/admin/dashboard" element={<Navigate to="/admin" replace />} />
    <Route element={<Layout />}>
      <Route path="/" element={<Home />} />
      {services.filter((s) => s.groups.length).map((s) => <Route key={s.path} path={s.path} element={<ServicePage key={s.path} service={s} />} />)}
      <Route path="/business-formation" lazy={page(() => import('./pages/Formation'))} />
      <Route path="/tools-lab" lazy={tools} />
      <Route path="/tools-lab/:id" lazy={tools} />
      <Route path="/blog" lazy={page(() => import('./pages/Articles'))} />
      <Route path="/blog/:slug" lazy={page(() => import('./pages/Article'))} />
      <Route path="/careers" lazy={page(() => import('./pages/Careers'))} />
      <Route path="/team" lazy={page(() => import('./pages/Team'))} />
      <Route path="/privacy" lazy={legal('privacy')} />
      <Route path="/terms" lazy={legal('terms')} />
      <Route path="/cookie-policy" lazy={legal('cookies')} />
      {/* Addresses from the old site. */}
      <Route path="/spectraops" element={<Navigate to="/" replace />} />
      <Route path="/compliance" element={<Navigate to="/tax-compliance" replace />} />
      <Route path="*" element={<NotFound />} />
    </Route>
  </Route>,
))

const App = () => <RouterProvider router={router} />

export default App
