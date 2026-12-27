import type { BoardSnapshot, Incident, NewIncident, Service, ServiceStatus, Severity } from '../api/types';

export type Filter = ServiceStatus | 'all';

export interface PendingIncident extends NewIncident {
  id: string;
}

export interface BoardState {
  phase: 'loading' | 'ready' | 'error';
  services: Service[];
  incidents: Incident[];
  fetchedAt: string | null;
  filter: Filter;
  pending: PendingIncident[];
  error: string | null;
}

export const initialBoardState: BoardState = {
  phase: 'loading',
  services: [],
  incidents: [],
  fetchedAt: null,
  filter: 'all',
  pending: [],
  error: null,
};

export type BoardAction =
  | { type: 'load/start' }
  | { type: 'load/success'; snapshot: BoardSnapshot }
  | { type: 'load/failure'; message: string }
  | { type: 'filter'; filter: Filter }
  | { type: 'incident/pending'; pending: PendingIncident }
  | { type: 'incident/saved'; pendingId: string; incident: Incident }
  | { type: 'incident/failed'; pendingId: string; message: string };

/** The same rule the API applies, so the optimistic view does not flicker back. */
export function statusForSeverity(severity: Severity): ServiceStatus {
  return severity === 'minor' ? 'degraded' : 'down';
}

export function boardReducer(state: BoardState, action: BoardAction): BoardState {
  switch (action.type) {
    case 'load/start':
      return {
        ...state,
        // A refresh keeps the board on screen; only the first load shows the skeleton.
        phase: state.services.length > 0 ? state.phase : 'loading',
        error: null,
      };
    case 'load/success':
      return {
        ...state,
        phase: 'ready',
        services: action.snapshot.services,
        incidents: action.snapshot.incidents,
        fetchedAt: action.snapshot.fetchedAt,
        error: null,
      };
    case 'load/failure':
      return {
        ...state,
        phase: state.services.length > 0 ? 'ready' : 'error',
        error: action.message,
      };
    case 'filter':
      return { ...state, filter: action.filter };
    case 'incident/pending':
      return { ...state, pending: [action.pending, ...state.pending], error: null };
    case 'incident/saved': {
      const incident = action.incident;
      return {
        ...state,
        pending: state.pending.filter((item) => item.id !== action.pendingId),
        incidents: [incident, ...state.incidents],
        services: state.services.map((service) =>
          service.id === incident.serviceId ? { ...service, status: statusForSeverity(incident.severity) } : service,
        ),
        error: null,
      };
    }
    case 'incident/failed':
      return {
        ...state,
        pending: state.pending.filter((item) => item.id !== action.pendingId),
        error: action.message,
      };
    default:
      return state;
  }
}

export function visibleServices(state: BoardState): Service[] {
  if (state.filter === 'all') return state.services;
  return state.services.filter((service) => service.status === state.filter);
}

export function statusCounts(services: Service[]): Record<Filter, number> {
  const counts: Record<Filter, number> = {
    all: services.length,
    operational: 0,
    degraded: 0,
    down: 0,
    maintenance: 0,
  };
  for (const service of services) counts[service.status] += 1;
  return counts;
}
