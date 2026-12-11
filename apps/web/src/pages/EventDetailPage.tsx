import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { apiRequest } from '../lib/api.js';
import type { EventDetail, Delivery } from '../types.js';
import { Loading } from '../components/Loading.js';
import { ErrorMessage } from '../components/ErrorMessage.js';

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retrying, setRetrying] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!id) return;

    async function load() {
      try {
        const data = await apiRequest<EventDetail>(`/admin/events/${id}`);
        setEvent(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar evento');
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [id]);

  async function retryDelivery(deliveryId: string) {
    setRetrying((prev) => ({ ...prev, [deliveryId]: true }));
    try {
      await apiRequest(`/admin/deliveries/${deliveryId}/retry`, { method: 'POST' });
      if (id) {
        const refreshed = await apiRequest<EventDetail>(`/admin/events/${id}`);
        setEvent(refreshed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao reenviar');
    } finally {
      setRetrying((prev) => ({ ...prev, [deliveryId]: false }));
    }
  }

  if (loading) return <Loading />;
  if (error) return <ErrorMessage message={error} />;
  if (!event) return <ErrorMessage message="Evento não encontrado" />;

  return (
    <div>
      <button onClick={() => navigate(-1)}>← Voltar</button>
      <h2>Evento {event.externalId}</h2>

      <div style={{ marginBottom: '1.5rem' }}>
        <p>
          <strong>Tipo:</strong> {event.type}
        </p>
        <p>
          <strong>Source ID:</strong> {event.sourceId}
        </p>
        <p>
          <strong>Recebido em:</strong> {new Date(event.receivedAt).toLocaleString('pt-BR')}
        </p>
      </div>

      <h3>Payload</h3>
      <pre
        style={{
          background: 'var(--surface)',
          padding: '1rem',
          borderRadius: '6px',
          overflow: 'auto',
        }}
      >
        {JSON.stringify(event.payload, null, 2)}
      </pre>

      <h3>Entregas</h3>
      {event.deliveries.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhuma entrega.</p>}

      {event.deliveries.map((delivery) => (
        <DeliveryCard
          key={delivery.id}
          delivery={delivery}
          onRetry={retryDelivery}
          retrying={retrying[delivery.id] || false}
        />
      ))}
    </div>
  );
}

interface DeliveryCardProps {
  delivery: Delivery;
  onRetry: (deliveryId: string) => void;
  retrying: boolean;
}

function DeliveryCard({ delivery, onRetry, retrying }: DeliveryCardProps) {
  return (
    <div
      style={{
        background: 'var(--surface)',
        padding: '1rem',
        borderRadius: '6px',
        marginBottom: '1rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <p>
            <strong>Destino:</strong> {delivery.destination.name} ({delivery.destination.url})
          </p>
          <p>
            <strong>Status:</strong> {delivery.status} | <strong>Tentativas:</strong> {delivery.attemptCount}
          </p>
        </div>
        {(delivery.status === 'pending' || delivery.status === 'dead' || delivery.status === 'failed') && (
          <button onClick={() => onRetry(delivery.id)} disabled={retrying}>
            {retrying ? 'Reenviando...' : 'Reenviar'}
          </button>
        )}
      </div>

      {delivery.attempts.length > 0 && (
        <div style={{ marginTop: '1rem' }}>
          <h4>Tentativas</h4>
          <ul style={{ paddingLeft: '1.25rem' }}>
            {delivery.attempts.map((attempt) => (
              <li key={attempt.id} style={{ marginBottom: '0.5rem' }}>
                <strong>{new Date(attempt.createdAt).toLocaleString('pt-BR')}</strong> —
                {attempt.statusCode ? ` HTTP ${attempt.statusCode}` : ' Sem resposta'} —
                {attempt.durationMs}ms
                {attempt.errorMessage && <span> — {attempt.errorMessage}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
