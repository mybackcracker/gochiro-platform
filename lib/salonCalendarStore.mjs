import { assertRoster } from "./salonRules.mjs";

// Only the transport talks to Calendar. An absent reservation fails closed.
export class SalonCalendarStore {
  constructor(transport, eventId, initialState) {
    this.transport = transport;
    this.eventId = eventId;
    this.initialState = initialState;
  }

  async read() {
    const current = await this.transport.read(this.eventId);
    const state = current.description === null ? this.initialState() : JSON.parse(current.description);
    assertRoster(state);
    return { ...current, state };
  }

  // A concurrent update can rerun the callback. Keep side effects outside it.
  async transaction(update) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const current = await this.read();
      if (!current.etag) throw new Error("Calendar concurrency control unavailable.");
      const result = update(current.state);
      const description = JSON.stringify(current.state);
      if (description === (current.description ?? JSON.stringify(this.initialState()))) return result;

      try {
        await this.transport.compareAndSwap(this.eventId, current.etag, description, current);
        return result;
      } catch (error) {
        if (error.status !== 412) throw error;
      }
    }
    throw new Error("Concurrent registrations exceeded the retry limit.");
  }
}
