import type { SalonRoster } from "./salonRules.mjs";

type Snapshot = { etag?: string | null; description: string | null };
type CalendarTransport<T extends Snapshot> = {
  read(id: string): Promise<T>;
  compareAndSwap(id: string, etag: string, description: string, snapshot: T): Promise<void>;
};

export class SalonCalendarStore<T extends Snapshot> {
  constructor(transport: CalendarTransport<T>, eventId: string, initialState: () => SalonRoster);
  read(): Promise<T & { state: SalonRoster }>;
  transaction<T>(update: (state: SalonRoster) => T): Promise<T>;
}
