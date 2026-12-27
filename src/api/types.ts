export type ServiceStatus = 'operational' | 'degraded' | 'down' | 'maintenance';

export type Severity = 'minor' | 'major' | 'critical';

export interface Service {
  id: string;
  name: string;
  status: ServiceStatus;
  uptime30d: number;
  latencyMs: number;
}

export interface Incident {
  id: string;
  serviceId: string;
  severity: Severity;
  message: string;
  createdAt: string;
  state: 'investigating' | 'resolved';
}

export interface BoardSnapshot {
  services: Service[];
  incidents: Incident[];
  fetchedAt: string;
}

export interface NewIncident {
  serviceId: string;
  severity: Severity;
  message: string;
}
