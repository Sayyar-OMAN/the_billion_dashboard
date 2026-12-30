/** Routes — same URLs as the EJS dashboard. Every page except /login needs a signed-in user. */
import { useEffect } from 'react';
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation, useNavigate } from 'react-router-dom';
import { AppProvider, useApp } from './state.jsx';
import { I18nProvider, useI18n } from './i18n.jsx';
import { get, setSignedOutHandler } from './api.js';
import { BASE } from './base.js';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Overview from './pages/Overview.jsx';
import Bookings from './pages/Bookings.jsx';
import Dispatch from './pages/Dispatch.jsx';
import Fleet from './pages/Fleet.jsx';
import Drivers from './pages/Drivers.jsx';
import Customers from './pages/Customers.jsx';
import Pricing from './pages/Pricing.jsx';
import Payments from './pages/Payments.jsx';
import RoutesPage from './pages/Routes.jsx';
import Messages from './pages/Messages.jsx';
import Settings from './pages/Settings.jsx';
import Promos from './pages/Promos.jsx';
import Accounts from './pages/Accounts.jsx';
import NotFound from './pages/NotFound.jsx';

/** checks the session once (GET /api/auth/me), loads /api/config, sends signed-out users to /login */
function Session() {
  const { user, setUser, setConfig } = useApp();
  const { setTimezone } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setSignedOutHandler(() => { setUser(null); navigate('/login', { replace: true }); });
  }, [navigate, setUser]);

  useEffect(() => {
    if (user !== undefined) return;
    get('/api/auth/me', { quiet401: true }).then(d => setUser(d.user), () => setUser(null));
  }, [user, setUser]);

  useEffect(() => {
    if (!user) return;
    get('/api/config').then(c => { setConfig(c); if (c.timezone) setTimezone(c.timezone); }).catch(() => {});
  }, [user, setConfig, setTimezone]);

  if (user === undefined) return null; // checking the session
  if (location.pathname === '/login') return <Outlet />;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

const router = createBrowserRouter([{
  element: <Session />,
  children: [
    { path: '/login', element: <Login /> },
    {
      element: <Layout />,
      children: [
        { path: '/', element: <Overview /> },
        { path: '/bookings', element: <Bookings /> },
        { path: '/dispatch', element: <Dispatch /> },
        { path: '/fleet', element: <Fleet /> },
        { path: '/drivers', element: <Drivers /> },
        { path: '/customers', element: <Customers /> },
        { path: '/pricing', element: <Pricing /> },
        { path: '/payments', element: <Payments /> },
        { path: '/routes', element: <RoutesPage /> },
        { path: '/messages', element: <Messages /> },
        { path: '/settings', element: <Settings /> },
        { path: '/promos', element: <Promos /> },
        { path: '/accounts', element: <Accounts /> },
        { path: '*', element: <NotFound /> }
      ]
    }
  ]
}], { basename: BASE || '/', future: { v7_relativeSplatPath: true, v7_fetcherPersist: true, v7_normalizeFormMethod: true, v7_partialHydration: true, v7_skipActionErrorRevalidation: true } });

export default function App() {
  return (
    <I18nProvider>
      <AppProvider>
        <RouterProvider router={router} future={{ v7_startTransition: true }} />
      </AppProvider>
    </I18nProvider>
  );
}
