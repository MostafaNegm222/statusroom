import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { MockStatusApi } from './api/mockApi';

function setup(api: MockStatusApi) {
  render(<App api={api} refreshMs={60_000} />);
  return userEvent.setup();
}

const serviceHeading = (name: string) => screen.findByRole('heading', { name });
const queryServiceHeading = (name: string) => screen.queryByRole('heading', { name });

describe('StatusRoom', () => {
  it('shows a loading line, then the board', async () => {
    render(<App api={new MockStatusApi()} refreshMs={60_000} />);

    expect(screen.getByText(/loading the board/i)).toBeInTheDocument();
    expect(await serviceHeading('Public API')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Database' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^operational/i })).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: /^degraded/i })).toHaveTextContent('1');
  });

  it('filters the list without losing the counts', async () => {
    const user = setup(new MockStatusApi());
    await serviceHeading('Public API');

    await user.click(screen.getByRole('button', { name: /^degraded/i }));

    expect(screen.getByRole('heading', { name: 'Database' })).toBeInTheDocument();
    expect(queryServiceHeading('Public API')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^all/i })).toHaveTextContent('4');
  });

  it('reports an incident: it shows as sending, then lands in the timeline', async () => {
    const user = setup(new MockStatusApi({ latencyMs: 80 }));
    await serviceHeading('Public API');

    await user.selectOptions(screen.getByLabelText('Service'), 'svc-api');
    await user.selectOptions(screen.getByLabelText('Severity'), 'major');
    await user.type(screen.getByLabelText('What is happening?'), 'Edge timeouts on every third request.');
    await user.click(screen.getByRole('button', { name: /report incident/i }));

    expect(await screen.findByText('Sending')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Sending')).not.toBeInTheDocument());

    const timeline = screen.getAllByRole('listitem');
    const entry = timeline.find((item) => item.textContent?.includes('Edge timeouts on every third request.'));
    expect(entry).toBeDefined();
    expect(within(entry as HTMLElement).getByText('major')).toBeInTheDocument();
  });

  it('rolls back and explains when the save fails', async () => {
    const api = new MockStatusApi();
    api.failNext('reportIncident', 'The status service is unreachable.');
    const user = setup(api);
    await serviceHeading('Public API');

    await user.type(screen.getByLabelText('What is happening?'), 'The queue is backing up again.');
    await user.click(screen.getByRole('button', { name: /report incident/i }));

    expect(await screen.findByRole('status')).toHaveTextContent('The status service is unreachable.');
    expect(screen.queryByText('Sending')).not.toBeInTheDocument();
    expect(screen.queryByText('The queue is backing up again.')).not.toBeInTheDocument();
  });

  it('keeps the board up when a refresh fails, with the reason on screen', async () => {
    const api = new MockStatusApi();
    const user = setup(api);
    await serviceHeading('Public API');

    api.failNext('getBoard', 'A refresh failed.');
    await user.click(screen.getByRole('button', { name: /^refresh$/i }));

    expect(await screen.findByRole('status')).toHaveTextContent('A refresh failed.');
    expect(screen.getByRole('heading', { name: 'Public API' })).toBeInTheDocument();
  });

  it('warns before sending a message that is too short', async () => {
    const user = setup(new MockStatusApi());
    await serviceHeading('Public API');

    await user.type(screen.getByLabelText('What is happening?'), 'bad');
    await user.click(screen.getByRole('button', { name: /report incident/i }));

    expect(screen.getByText(/at least ten characters/i)).toBeInTheDocument();
    expect(screen.queryByText('Sending')).not.toBeInTheDocument();
  });
});
