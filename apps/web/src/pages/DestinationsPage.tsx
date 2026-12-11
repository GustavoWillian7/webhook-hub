import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api.js';
import type { Destination, Source } from '../types.js';
import { Loading } from '../components/Loading.js';
import { ErrorMessage } from '../components/ErrorMessage.js';
import { EmptyState } from '../components/EmptyState.js';

export function DestinationsPage() {
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [createdSecret, setCreatedSecret] = useState('');
  const [form, setForm] = useState({
    sourceId: '',
    name: '',
    url: '',
    filterTypes: '',
    active: true,
  });

  async function load() {
    setLoading(true);
    setError('');

    try {
      const [destinationsResponse, sourcesResponse] = await Promise.all([
        apiRequest<{ data: Destination[] }>('/admin/destinations'),
        apiRequest<{ data: Source[] }>('/admin/sources'),
      ]);

      setDestinations(destinationsResponse.data);
      setSources(sourcesResponse.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar destinos');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setCreatedSecret('');

    try {
      const created = await apiRequest<Destination>('/admin/destinations', {
        method: 'POST',
        body: {
          sourceId: form.sourceId,
          name: form.name,
          url: form.url,
          filterTypes: form.filterTypes.split(',').map((t) => t.trim()).filter(Boolean),
          active: form.active,
        },
      });

      setCreatedSecret(created.signingSecret || '');
      setDestinations((prev) => [...prev, created]);
      setShowForm(false);
      setForm({ sourceId: '', name: '', url: '', filterTypes: '', active: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar destino');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Destinos</h2>
        <button onClick={() => setShowForm((s) => !s)}>{showForm ? 'Cancelar' : 'Novo destino'}</button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          style={{
            background: 'var(--surface)',
            padding: '1rem',
            borderRadius: '6px',
            marginBottom: '1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          <select
            value={form.sourceId}
            onChange={(e) => setForm((f) => ({ ...f, sourceId: e.target.value }))}
            required
          >
            <option value="">Selecione uma source</option>
            {sources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.name} ({source.slug})
              </option>
            ))}
          </select>
          <input
            placeholder="Nome"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
          <input
            placeholder="URL"
            value={form.url}
            onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
            required
          />
          <input
            placeholder="Filtros (ex: order.*,payment.paid)"
            value={form.filterTypes}
            onChange={(e) => setForm((f) => ({ ...f, filterTypes: e.target.value }))}
          />
          <label>
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
            />{' '}
            Ativo
          </label>
          <button type="submit" disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</button>
        </form>
      )}

      {createdSecret && (
        <div
          style={{
            background: 'var(--surface)',
            padding: '1rem',
            borderRadius: '6px',
            marginBottom: '1rem',
          }}
        >
          <p>
            <strong>Segredo gerado (copie agora, só é exibido uma vez):</strong>
          </p>
          <code>{createdSecret}</code>
        </div>
      )}

      {loading && <Loading />}
      {error && <ErrorMessage message={error} />}
      {!loading && !error && destinations.length === 0 && (
        <EmptyState message="Nenhum destino cadastrado." />
      )}

      {destinations.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Source</th>
              <th>URL</th>
              <th>Filtros</th>
              <th>Ativo</th>
            </tr>
          </thead>
          <tbody>
            {destinations.map((destination) => (
              <tr key={destination.id}>
                <td>{destination.name}</td>
                <td>{sources.find((s) => s.id === destination.sourceId)?.name || destination.sourceId}</td>
                <td>{destination.url}</td>
                <td>{destination.filterTypes.join(', ')}</td>
                <td>{destination.active ? 'Sim' : 'Não'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
