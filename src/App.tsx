import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { IncidentForm } from './components/IncidentForm';
import { ServiceCard } from './components/ServiceCard';
import { MockStatusApi } from './api/mockApi';
import type { StatusApi } from './api/statusApi';
import type { NewIncident } from './api/types';
import { boardReducer, initialBoardState, statusCounts, visibleServices } from './state/board';
import type { Filter } from './state/board';

const REFRESH_MS = 20_000;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'operational', label: 'Operational' },
  { id: 'degraded', label: 'Degraded' },
  { id: 'down', label: 'Down' },
  { id: 'maintenance', label: 'Maintenance' },
];

export function createApi(): StatusApi {
  return new MockStatusApi({ latencyMs: 350 });
}

interface AppProps {
  api?: StatusApi;
  refreshMs?: number;
}

export default function App({ api: injected, refreshMs = REFRESH_MS }: AppProps) {
  const api = useMemo(() => injected ?? createApi(), [injected]);
  const [state, dispatch] = useReducer(boardReducer, initialBoardState);
  const [sending, setSending] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const counter = useRef(0);

  const load = () => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    dispatch({ type: 'load/start' });
    api.getBoard(controller.signal).then(
      (snapshot) => dispatch({ type: 'load/success', snapshot }),
      (error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        dispatch({ type: 'load/failure', message: error instanceof Error ? error.message : 'Could not load the board.' });
      },
    );
  };

  useEffect(() => {
    load();
    return () => abort.current?.abort();
  }, [api]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, refreshMs);
    return () => window.clearInterval(timer);
  }, [api, refreshMs]);

  const report = async (input: NewIncident) => {
    counter.current += 1;
    const pendingId = `pending-${counter.current}`;
    dispatch({ type: 'incident/pending', pending: { ...input, id: pendingId } });
    setSending(true);
    try {
      const incident = await api.reportIncident(input);
      dispatch({ type: 'incident/saved', pendingId, incident });
    } catch (error) {
      dispatch({
        type: 'incident/failed',
        pendingId,
        message: error instanceof Error ? error.message : 'Could not save the incident.',
      });
    } finally {
      setSending(false);
    }
  };

  const counts = statusCounts(state.services);
  const shown = visibleServices(state);
  const serviceName = (id: string) => state.services.find((service) => service.id === id)?.name ?? id;

  return (
    <div className="page">
      <header className="masthead">
        <div>
          <h1>StatusRoom</h1>
          <p>Service status and incidents, from a fake API that behaves like a slow one.</p>
        </div>
        <div className="masthead__meta">
          <span className="stamp">
            {state.fetchedAt ? `Updated ${new Date(state.fetchedAt).toLocaleTimeString()}` : 'Not loaded yet'}
          </span>
          <button type="button" onClick={load}>
            Refresh
          </button>
        </div>
      </header>

      {state.error && (
        <p className="banner" role="status">
          {state.error}
        </p>
      )}

      <nav className="filters" aria-label="Filter services by status">
        {FILTERS.map((filter) => (
          <button
            key={filter.id}
            type="button"
            aria-pressed={state.filter === filter.id}
            className={state.filter === filter.id ? 'chip is-on' : 'chip'}
            onClick={() => dispatch({ type: 'filter', filter: filter.id })}
          >
            {filter.label} <span>{counts[filter.id]}</span>
          </button>
        ))}
      </nav>

      {state.phase === 'loading' && <p className="state">Loading the board…</p>}

      {state.phase !== 'loading' && (
        <main className="layout">
          <section>
            <h2 className="section-title">
              Services <span>{shown.length} shown</span>
            </h2>
            {shown.length === 0 ? (
              <p className="state">Nothing is in that state right now.</p>
            ) : (
              <ul className="services">
                {shown.map((service) => (
                  <ServiceCard key={service.id} service={service} />
                ))}
              </ul>
            )}

            <h2 className="section-title">Timeline</h2>
            {state.pending.length > 0 && (
              <ul className="timeline timeline--pending">
                {state.pending.map((item) => (
                  <li key={item.id}>
                    <span className="tag tag--pending">Sending</span>
                    <strong>{serviceName(item.serviceId)}</strong> {item.message}
                  </li>
                ))}
              </ul>
            )}
            {state.incidents.length === 0 ? (
              <p className="state">No incidents on record.</p>
            ) : (
              <ol className="timeline">
                {state.incidents.map((incident) => (
                  <li key={incident.id}>
                    <time dateTime={incident.createdAt}>
                      {new Date(incident.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </time>
                    <span className={`tag tag--${incident.severity}`}>{incident.severity}</span>
                    <strong>{serviceName(incident.serviceId)}</strong> {incident.message}
                    {incident.state === 'resolved' && <span className="tag tag--resolved">resolved</span>}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <IncidentForm services={state.services} busy={sending} onSubmit={report} />
        </main>
      )}

      <footer className="foot">
        <p>
          Every number here comes from an in-memory fake API in <code>src/api/mockApi.ts</code>. Nothing is fetched from
          the internet, and a reload starts from the same seed.
        </p>
      </footer>
    </div>
  );
}
