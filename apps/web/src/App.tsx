import { Routes, Route, Navigate } from 'react-router-dom';
import { LoginPage } from './pages/LoginPage.js';
import { Layout } from './components/Layout.js';
import { EventsPage } from './pages/EventsPage.js';
import { EventDetailPage } from './pages/EventDetailPage.js';
import { DestinationsPage } from './pages/DestinationsPage.js';
import { DeadQueuePage } from './pages/DeadQueuePage.js';
import { useAuth } from './hooks/useAuth.js';

export function App() {
  const { isAuthenticated } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/" element={isAuthenticated ? <Layout /> : <Navigate to="/login" replace />}>
        <Route index element={<EventsPage />} />
        <Route path="events/:id" element={<EventDetailPage />} />
        <Route path="destinations" element={<DestinationsPage />} />
        <Route path="dead-queue" element={<DeadQueuePage />} />
      </Route>
    </Routes>
  );
}
