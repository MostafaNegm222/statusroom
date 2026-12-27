import { describe, expect, it } from 'vitest';
import { MockStatusApi } from './mockApi';

const now = () => new Date('2026-12-27T12:00:00.000Z');

describe('MockStatusApi', () => {
  it('serves the seeded board', async () => {
    const api = new MockStatusApi({ now });
    const board = await api.getBoard();
    expect(board.services.map((s) => s.id)).toEqual(['svc-api', 'svc-web', 'svc-db', 'svc-jobs']);
    expect(board.incidents).toHaveLength(2);
    expect(board.fetchedAt).toBe('2026-12-27T12:00:00.000Z');
  });

  it('hands out copies, so a caller cannot edit the store by accident', async () => {
    const api = new MockStatusApi({ now });
    const first = await api.getBoard();
    first.services[0].status = 'down';
    const second = await api.getBoard();
    expect(second.services[0].status).toBe('operational');
  });

  it('records an incident, trims the message and moves the service', async () => {
    const api = new MockStatusApi({ now });
    const incident = await api.reportIncident({ serviceId: 'svc-api', severity: 'major', message: '  Timeouts at the edge.  ' });
    expect(incident.message).toBe('Timeouts at the edge.');
    expect(incident.state).toBe('investigating');

    const board = await api.getBoard();
    expect(board.incidents[0].id).toBe(incident.id);
    expect(board.services.find((s) => s.id === 'svc-api')?.status).toBe('down');
  });

  it('marks a minor incident as degraded rather than down', async () => {
    const api = new MockStatusApi({ now });
    await api.reportIncident({ serviceId: 'svc-web', severity: 'minor', message: 'Slow images on the landing page.' });
    const board = await api.getBoard();
    expect(board.services.find((s) => s.id === 'svc-web')?.status).toBe('degraded');
  });

  it('refuses a message that is too short and a service it does not know', async () => {
    const api = new MockStatusApi({ now });
    await expect(api.reportIncident({ serviceId: 'svc-api', severity: 'minor', message: 'bad' })).rejects.toThrow(/ten characters/);
    await expect(
      api.reportIncident({ serviceId: 'nope', severity: 'minor', message: 'This service does not exist.' }),
    ).rejects.toThrow(/not on the board/);
  });

  it('can be told to fail the next call once, then recovers', async () => {
    const api = new MockStatusApi({ now });
    api.failNext('reportIncident', 'The status service is unreachable.');
    await expect(
      api.reportIncident({ serviceId: 'svc-api', severity: 'minor', message: 'A long enough message.' }),
    ).rejects.toThrow('The status service is unreachable.');

    const incident = await api.reportIncident({ serviceId: 'svc-api', severity: 'minor', message: 'A long enough message.' });
    expect(incident.serviceId).toBe('svc-api');
  });

  it('honours an abort signal', async () => {
    const api = new MockStatusApi({ latencyMs: 50, now });
    const controller = new AbortController();
    const pending = api.getBoard(controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
