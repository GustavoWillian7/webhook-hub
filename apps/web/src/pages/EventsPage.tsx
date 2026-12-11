import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api.js';
import type { EventSummary, PaginatedResponse } from '../types.js';
import { Loading } from '../components/Loading.js';
import { ErrorMessage } from '../components/ErrorMessage.js';
import { EmptyState } from '../components/EmptyState.js';

export function EventsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [hasMore, setHasMore] = useState(false);
  const [filters, setFilters] = useState({
    sourceId: '',
    type: '',
    status: '',
  });

  async function loadEvents(nextCursor?: string) {
    setLoading(true);
    setError('');

    try {
      const response = await apiRequest<PaginatedResponse<EventSummary>>('/admin/events', {
        query: {
          sourceId: filters.sourceId || undefined,
          type: filters.type || undefined,
          status: filters.status || undefined,
          cursor: nextCursor,
          limit: '20',
        },
      });

      if (nextCursor) {
        setEvents((prev) => [...prev, ...response.data]);
      } else {
        setEvents(response.data);
      }
      setCursor(response.pagination.nextCursor);
      setHasMore(response.pagination.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar eventos');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEvents();
  }, [filters.sourceId, filters.type, filters.status]);

  return (
    <div>
      <h2>Eventos</h2>

      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
        <input
          placeholder="Source ID"
          value={filters.sourceId}
          onChange={(e) => setFilters((f) => ({ ...f, sourceId: e.target.value }))}
        />
        <input
          placeholder="Tipo"
          value={filters.type}
          onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value }))}
        />
        <select
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
        >
          <option value="">Todos os status</option>
          <option value="pending">Pendente</option>
          <option value="succeeded">Sucesso</option>
          <option value="failed">Falha</option>
          <option value="dead">Morto</option>
        </select>
      </div>

      {loading && events.length === 0 && <Loading />}
      {error && <ErrorMessage message={error} />}
      {!loading && !error && events.length === 0 && <EmptyState message="Nenhum evento encontrado." />}

      {events.length > 0 && (
        <>
          <table>
            <thead>
              <tr>
                <th>Tipo</th>
                <th>External ID</th>
                <th>Source</th>
                <th>Recebido em</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td>{event.type}</td>
                  <td>
                    <Link to={`/events/${event.id}`}>{event.externalId}</Link>
                  </td>
                  <td>{event.sourceId}</td>
                  <td>{new Date(event.receivedAt).toLocaleString('pt-BR')}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {hasMore && (
            <button
              onClick={() => loadEvents(cursor)}
              disabled={loading}
              style={{ marginTop: '1rem' }}
            >
              {loading ? 'Carregando...' : 'Carregar mais'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
