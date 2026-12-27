import type { BoardSnapshot, Incident, NewIncident, Service, ServiceStatus } from './types';
import type { StatusApi } from './statusApi';

/**
 * An in-memory stand-in for the status service. It is deliberately honest about
 * being fake: it adds latency and can be told to fail, which is what lets the
 * UI's loading, error and rollback paths be tested for real.
 */
export interface MockOptions {
  latencyMs?: number;
  now?: () => Date;
}

const SEED_SERVICES: Service[] = [
  { id: 'svc-api', name: 'Public API', status: 'operational', uptime30d: 99.98, latencyMs: 84 },
  { id: 'svc-web', name: 'Web app', status: 'operational', uptime30d: 99.95, latencyMs: 41 },
  { id: 'svc-db', name: 'Database', status: 'degraded', uptime30d: 99.72, latencyMs: 310 },
  { id: 'svc-jobs', name: 'Background jobs', status: 'maintenance', uptime30d: 99.9, latencyMs: 0 },
];

const SEED_INCIDENTS: Incident[] = [
  {
    id: 'inc-1',
    serviceId: 'svc-db',
    severity: 'major',
    message: 'Replica lag climbed above two minutes after the storage upgrade.',
    createdAt: '2026-12-20T09:12:00.000Z',
    state: 'investigating',
  },
  {
    id: 'inc-2',
    serviceId: 'svc-web',
    severity: 'minor',
    message: 'A slow third-party asset delayed first paint for some users.',
    createdAt: '2026-12-18T16:40:00.000Z',
    state: 'resolved',
  },
];

const STATUS_FOR_SEVERITY: Record<NewIncident['severity'], ServiceStatus> = {
  minor: 'degraded',
  major: 'down',
  critical: 'down',
};

export class MockStatusApi implements StatusApi {
  private services: Service[];
  private incidents: Incident[];
  private readonly latencyMs: number;
  private readonly now: () => Date;
  private nextFailure: string | null = null;
  private counter = 0;

  constructor(options: MockOptions = {}) {
    this.latencyMs = options.latencyMs ?? 0;
    this.now = options.now ?? (() => new Date());
    this.services = SEED_SERVICES.map((service) => ({ ...service }));
    this.incidents = SEED_INCIDENTS.map((incident) => ({ ...incident }));
  }

  /** Make the next call of that name reject once, to exercise the error paths. */
  failNext(method: 'getBoard' | 'reportIncident', message = 'The status service is unreachable.'): void {
    this.nextFailure = `${method}:${message}`;
  }

  private async delay(signal?: AbortSignal): Promise<void> {
    if (this.latencyMs > 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, this.latencyMs);
        signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    }
    if (signal?.aborted) {
      const error = new Error('aborted');
      error.name = 'AbortError';
      throw error;
    }
  }

  private takeFailure(method: string): string | null {
    if (this.nextFailure && this.nextFailure.startsWith(`${method}:`)) {
      const message = this.nextFailure.slice(method.length + 1);
      this.nextFailure = null;
      return message;
    }
    return null;
  }

  async getBoard(signal?: AbortSignal): Promise<BoardSnapshot> {
    await this.delay(signal);
    const failure = this.takeFailure('getBoard');
    if (failure) throw new Error(failure);
    return {
      services: this.services.map((service) => ({ ...service })),
      incidents: this.incidents.map((incident) => ({ ...incident })),
      fetchedAt: this.now().toISOString(),
    };
  }

  async reportIncident(input: NewIncident, signal?: AbortSignal): Promise<Incident> {
    await this.delay(signal);
    const failure = this.takeFailure('reportIncident');
    if (failure) throw new Error(failure);

    const message = input.message.trim();
    if (message.length < 10) throw new Error('Say a little more: at least ten characters.');
    if (!this.services.some((service) => service.id === input.serviceId)) {
      throw new Error('That service is not on the board.');
    }

    this.counter += 1;
    const incident: Incident = {
      id: `inc-local-${this.counter}`,
      serviceId: input.serviceId,
      severity: input.severity,
      message,
      createdAt: this.now().toISOString(),
      state: 'investigating',
    };
    this.incidents = [incident, ...this.incidents];
    this.services = this.services.map((service) =>
      service.id === input.serviceId ? { ...service, status: STATUS_FOR_SEVERITY[input.severity] } : service,
    );
    return { ...incident };
  }
}
