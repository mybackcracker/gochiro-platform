import type { SalonRoster } from "./salonRules.mjs";

type Snapshot = { etag?: string | null; description: string | null };
type CalendarTransport = {
  read(id: string): Promise<Snapshot>;
  compareAndSwap(id: string, etag: string, description: string): Promise<void>;
};

export class SalonCalendarStore {
  constructor(transport: CalendarTransport, eventId: string, initialState: () => SalonRoster);
  read(): Promise<Snapshot & { state: SalonRoster }>;
  transaction<T>(update: (state: SalonRoster) => T): Promise<T>;
}
