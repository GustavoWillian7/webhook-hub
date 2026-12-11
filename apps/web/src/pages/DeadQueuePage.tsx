import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api.js';
import { Loading } from '../components/Loading.js';
import { ErrorMessage } from '../components/ErrorMessage.js';
import { EmptyState } from '../components/EmptyState.js';

interface DeadDelivery {
  id: string;
  eventId: string;
  destinationId: string;
  attemptCount: number;
  updatedAt: string;
}

export function DeadQueuePage() {
  const [dead, setDead] = useState<DeadDelivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [filters, setFilters] = useState({
    sourceId: '',
    destinationId: '',
  });

  async function load() {
    setLoading(true);
    setError('');

    try {
      const response = await apiRequest<{ data: DeadDelivery[] }>('/admin/deliveries/retry-dead', {
        method: 'POST',
        body: {
          sourceId: filters.sourceId || undefined,
          destinationId: filters.destinationId || undefined,
        },
      });

      setDead(response.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar fila de mortos');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // Chamada inicial propositalmente não depende dos filtros.
  }, []);

  async function reprocessAll() {
    setProcessing(true);
    setError('');

    try {
      await apiRequest<{ scheduled: number }>('/admin/deliveries/retry-dead', {
        method: 'POST',
        body: {
          sourceId: filters.sourceId || undefined,
          destinationId: filters.destinationId || undefined,
        },
      });

      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao reprocessar');
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Fila de mortos</h2>
        <button onClick={reprocessAll} disabled={processing || dead.length === 0}>
          {processing ? 'Reprocessando...' : 'Reprocessar todos'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
        <input
          placeholder="Source ID"
          value={filters.sourceId}
          onChange={(e) => setFilters((f) => ({ ...f, sourceId: e.target.value }))}
        />
        <input
          placeholder="Destination ID"
          value={filters.destinationId}
          onChange={(e) => setFilters((f) => ({ ...f, destinationId: e.target.value }))}
        />
        <button onClick={load} disabled={loading}>{loading ? 'Carregando...' : 'Buscar'}</button>
      </div>

      {loading && <Loading />}
      {error && <ErrorMessage message={error} />}
      {!loading && !error && dead.length === 0 && <EmptyState message="Nenhuma entrega morta." />}

      {dead.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Delivery ID</th>
              <th>Event ID</th>
              <th>Destination ID</th>
              <th>Tentativas</th>
              <th>Última atualização</th>
            </tr>
          </thead>
          <tbody>
            {dead.map((delivery) => (
              <tr key={delivery.id}>
                <td>{delivery.id}</td>
                <td>{delivery.eventId}</td>
                <td>{delivery.destinationId}</td>
                <td>{delivery.attemptCount}</td>
                <td>{new Date(delivery.updatedAt).toLocaleString('pt-BR')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
