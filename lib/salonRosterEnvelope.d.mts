export function decodeRoster(properties: Record<string, string> | null | undefined, key: Buffer, reservationId: string): string | null;
export function encodeRoster(roster: string, key: Buffer, reservationId: string): Record<string, string | null>;
