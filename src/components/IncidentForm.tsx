import { useState } from 'react';
import type { FormEvent } from 'react';
import type { NewIncident, Service, Severity } from '../api/types';

const SEVERITIES: Severity[] = ['minor', 'major', 'critical'];

interface IncidentFormProps {
  services: Service[];
  busy: boolean;
  onSubmit: (incident: NewIncident) => void;
}

export function IncidentForm({ services, busy, onSubmit }: IncidentFormProps) {
  const [serviceId, setServiceId] = useState(services[0]?.id ?? '');
  const [severity, setSeverity] = useState<Severity>('minor');
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (message.trim().length < 10) {
      setProblem('Say a little more: at least ten characters.');
      return;
    }
    setProblem(null);
    onSubmit({ serviceId: serviceId || services[0]?.id || '', severity, message: message.trim() });
    setMessage('');
  };

  return (
    <form className="panel report" onSubmit={submit}>
      <h2>Report an incident</h2>
      <div className="report__row">
        <div className="field">
          <label htmlFor="service">Service</label>
          <select id="service" value={serviceId} onChange={(event) => setServiceId(event.target.value)}>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="severity">Severity</label>
          <select id="severity" value={severity} onChange={(event) => setSeverity(event.target.value as Severity)}>
            {SEVERITIES.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="message">What is happening?</label>
        <textarea
          id="message"
          rows={3}
          value={message}
          placeholder="A sentence or two a colleague could act on."
          onChange={(event) => setMessage(event.target.value)}
        />
      </div>
      {problem && <p className="problem">{problem}</p>}
      <button type="submit" className="primary" disabled={busy}>
        {busy ? 'Sending…' : 'Report incident'}
      </button>
    </form>
  );
}
