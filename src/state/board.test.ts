import { describe, expect, it } from 'vitest';
import { boardReducer, initialBoardState, statusCounts, visibleServices } from './board';
import type { BoardState, BoardAction } from './board';
import type { BoardSnapshot, Incident } from '../api/types';

const snapshot: BoardSnapshot = {
  fetchedAt: '2026-12-27T12:00:00.000Z',
  services: [
    { id: 'svc-api', name: 'Public API', status: 'operational', uptime30d: 99.9, latencyMs: 80 },
    { id: 'svc-db', name: 'Database', status: 'degraded', uptime30d: 99.5, latencyMs: 300 },
    { id: 'svc-jobs', name: 'Jobs', status: 'maintenance', uptime30d: 99.9, latencyMs: 0 },
  ],
  incidents: [],
};

function run(actions: BoardAction[], start: BoardState = initialBoardState): BoardState {
  return actions.reduce(boardReducer, start);
}

const loaded = run([{ type: 'load/success', snapshot }]);

describe('boardReducer', () => {
  it('starts in a loading phase with nothing on screen', () => {
    expect(initialBoardState.phase).toBe('loading');
    expect(visibleServices(initialBoardState)).toEqual([]);
  });

  it('fills the board from a snapshot', () => {
    expect(loaded.phase).toBe('ready');
    expect(loaded.services).toHaveLength(3);
    expect(loaded.fetchedAt).toBe(snapshot.fetchedAt);
  });

  it('keeps the board visible while a refresh is in flight', () => {
    const refreshing = run([{ type: 'load/start' }], loaded);
    expect(refreshing.phase).toBe('ready');
    expect(refreshing.services).toHaveLength(3);
  });

  it('shows the error phase only when there is nothing to show', () => {
    const failedFirst = run([{ type: 'load/failure', message: 'offline' }]);
    expect(failedFirst.phase).toBe('error');
    expect(failedFirst.error).toBe('offline');

    const failedRefresh = run([{ type: 'load/failure', message: 'offline' }], loaded);
    expect(failedRefresh.phase).toBe('ready');
    expect(failedRefresh.error).toBe('offline');
  });

  it('filters by status without touching the data', () => {
    const filtered = run([{ type: 'filter', filter: 'degraded' }], loaded);
    expect(visibleServices(filtered).map((s) => s.id)).toEqual(['svc-db']);
    expect(filtered.services).toHaveLength(3);
    expect(run([{ type: 'filter', filter: 'all' }], filtered).services).toHaveLength(3);
  });

  it('counts services per status, including the ones not on screen', () => {
    expect(statusCounts(loaded.services)).toEqual({ all: 3, operational: 1, degraded: 1, down: 0, maintenance: 1 });
  });
});

describe('reporting an incident', () => {
  const pending = { id: 'p1', serviceId: 'svc-db', severity: 'critical' as const, message: 'Replica lag is climbing.' };

  it('shows the incident as pending before the server answers', () => {
    const state = run([{ type: 'incident/pending', pending }], loaded);
    expect(state.pending).toHaveLength(1);
    expect(state.incidents).toHaveLength(0);
  });

  it('moves it into the timeline and marks the service down when it is saved', () => {
    const incident: Incident = {
      id: 'inc-9',
      serviceId: 'svc-db',
      severity: 'critical',
      message: pending.message,
      createdAt: '2026-12-27T12:05:00.000Z',
      state: 'investigating',
    };
    const state = run(
      [{ type: 'incident/pending', pending }, { type: 'incident/saved', pendingId: 'p1', incident }],
      loaded,
    );
    expect(state.pending).toHaveLength(0);
    expect(state.incidents[0].id).toBe('inc-9');
    expect(state.services.find((s) => s.id === 'svc-db')?.status).toBe('down');
    expect(state.services.find((s) => s.id === 'svc-api')?.status).toBe('operational');
  });

  it('rolls the pending incident back and explains why when the save fails', () => {
    const state = run(
      [
        { type: 'incident/pending', pending },
        { type: 'incident/failed', pendingId: 'p1', message: 'The status service is unreachable.' },
      ],
      loaded,
    );
    expect(state.pending).toHaveLength(0);
    expect(state.incidents).toHaveLength(0);
    expect(state.error).toBe('The status service is unreachable.');
    expect(state.services.find((s) => s.id === 'svc-db')?.status).toBe('degraded');
  });
});
