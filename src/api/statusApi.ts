import type { BoardSnapshot, Incident, NewIncident } from './types';

/** What the board needs from the outside world. The app and the tests both talk to this. */
export interface StatusApi {
  getBoard(signal?: AbortSignal): Promise<BoardSnapshot>;
  reportIncident(input: NewIncident, signal?: AbortSignal): Promise<Incident>;
}
