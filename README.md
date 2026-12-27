# StatusRoom

A small incident and status board: services with their current status, a filter row, an
incident timeline, and a form for reporting a new incident. The data comes from a fake
API that lives in memory and behaves like a slow one, so the loading, error, and
rollback paths are real rather than decorative.

![The board](docs/board-desktop.png)

## Why it exists

Status pages are mostly about the unglamorous states: what the page shows while the
request is in flight, what it does when a save fails halfway, and whether the person
reading it can tell "degraded" from "down" at a glance. This project is built around
those states, and every one of them is covered by a test.

## Running it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 22 tests
npm run build    # typecheck + production bundle into dist/
```

Node 20 or newer.

## What it does

- **Board**: four services, each with a status (operational, degraded, down, maintenance),
  30-day uptime, and current latency. The card carries a colour rail so the status reads
  before the label does.
- **Filters**: All / Operational / Degraded / Down / Maintenance, each with a live count.
  They narrow the service list; the timeline keeps the full history. Counts come from the
  whole board, not from the filtered list, so the numbers do not shift under you as you
  click.
- **Timeline**: incidents newest first, with date, severity tag, the service they belong
  to, and whether they are resolved.
- **Report an incident**: pick a service and a severity, write what is happening, send.
  The new entry appears in the timeline immediately as `Sending`; if the API rejects it,
  the entry is removed and the reason is shown in a live region. The severity decides the
  service's new status (minor → degraded, major and critical → down), and the same rule is
  applied both optimistically and by the API, so the card does not flicker back.
- **Refresh**: re-reads the board. A failed refresh leaves the last good board on screen
  and shows the error instead of blanking the page.

![An incident while it is being saved](docs/report-pending.png)

## The fake API

`src/api/mockApi.ts` implements the `StatusApi` interface (`src/api/statusApi.ts`), which
is all the UI knows about. That keeps the swap to a real HTTP client a one-file change.

The fake adds 350 ms of latency in the app (`createApi` in `src/App.tsx`), hands out
copies so a caller cannot edit its store by accident, honours an `AbortSignal`, validates
the same way the UI does, and can be told to fail the next call:

```ts
const api = new MockStatusApi({ latencyMs: 350 });
api.failNext('reportIncident', 'The status service is unreachable.');
```

That one method is what lets the rollback test exercise the real component instead of a
mocked hook.

## Layout

```
src/
  api/         types, the StatusApi interface, the in-memory implementation and its tests
  state/       a reducer for the board (loading, ready, failed, pending reports) and its tests
  components/  ServiceCard, IncidentForm
  App.tsx      wiring: load, refresh timer, filters, report with optimistic update
  styles.css   one stylesheet, no framework, mobile-first
```

## Tests

22 tests, all green: `npm test`.

- `src/api/mockApi.test.ts` (7): seed data, defensive copies, incident creation and status
  mapping, validation errors, injected failure, abort.
- `src/state/board.test.ts` (9): reducer transitions, pending → saved, pending → failed,
  visible services and counts.
- `src/App.test.tsx` (6): loading then board, filtering without losing counts, optimistic
  report landing in the timeline, rollback with the error on screen, failed refresh keeping
  the board, and the too-short message warning.

The component tests drive the real UI through `@testing-library/user-event`, so they cover
the same paths a person would.

![Mobile](docs/board-mobile.png)

## Limits

- Everything lives in memory. A reload starts from the same seed and loses any incidents
  reported in the session. There is no server, no persistence, and no auth.
- The uptime and latency numbers are part of the seed, not measured.
- The board re-reads itself every 20 seconds; there is no polling backoff or retry.
