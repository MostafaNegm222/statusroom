import type { Service } from '../api/types';

const LABEL: Record<Service['status'], string> = {
  operational: 'Operational',
  degraded: 'Degraded',
  down: 'Down',
  maintenance: 'Maintenance',
};

export function ServiceCard({ service }: { service: Service }) {
  return (
    <li className={`service service--${service.status}`}>
      <div className="service__head">
        <h3>{service.name}</h3>
        <span className="pill">{LABEL[service.status]}</span>
      </div>
      <dl className="service__stats">
        <div>
          <dt>Uptime 30d</dt>
          <dd>{service.uptime30d.toFixed(2)}%</dd>
        </div>
        <div>
          <dt>Latency</dt>
          <dd>{service.latencyMs > 0 ? `${service.latencyMs} ms` : 'n/a'}</dd>
        </div>
      </dl>
    </li>
  );
}
