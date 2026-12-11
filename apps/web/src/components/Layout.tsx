import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

export function Layout() {
  const { logout } = useAuth();
  const location = useLocation();

  const navItems = [
    { path: '/', label: 'Eventos' },
    { path: '/destinations', label: 'Destinos' },
    { path: '/dead-queue', label: 'Fila de mortos' },
  ];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header
        style={{
          padding: '1rem 1.5rem',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <nav style={{ display: 'flex', gap: '1.5rem' }}>
          {navItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              style={{
                fontWeight: location.pathname === item.path ? 700 : 400,
                color: location.pathname === item.path ? 'var(--text)' : 'var(--muted)',
              }}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <button onClick={logout}>Sair</button>
      </header>

      <main style={{ flex: 1, padding: '1.5rem' }}>
        <Outlet />
      </main>
    </div>
  );
}
