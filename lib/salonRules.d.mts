export const SALON: Readonly<{
  id: string;
  start: string;
  end: string;
  cutoff: string;
  capacity: number;
  minutes: number;
}>;

export type SalonVisit = "first" | "returning";
export type SalonStatus = "pending" | "confirmed" | "cancelled" | "declined";
export type SalonEmailStatus = "queued" | "sending" | "sent" | "review" | "superseded";
export type SalonEmail = {
  id: string;
  recipient: "patient" | "practice";
  stage: SalonStatus;
  status: SalonEmailStatus;
  claimedAt?: number;
};
export type SalonRegistration = {
  requestId: string;
  kind: SalonVisit;
  name: string;
  email: string;
  phone: string;
  status: SalonStatus;
  createdAt: string;
  confirmedAt: string | null;
  withdrawnAt: string | null;
  minutes: number | null;
  fee: number;
  late: boolean;
  mail?: SalonEmail[];
  intakeReference?: string;
};

export type SalonRoster = {
  version: 1;
  event: string;
  rows: SalonRegistration[];
  lockedRate: 40 | 50 | null;
  submissions?: Array<{ fingerprint: string; time: number }>;
};

export class SalonRuleError extends Error {}
export function emptyRoster(): SalonRoster;
export function assertRoster(state: unknown): asserts state is SalonRoster;
export function freezeRate(state: SalonRoster, now: number): void;
export function salonPricing(state: SalonRoster, now: number): { closed: boolean; late: boolean; first: number; returning: number };
export function addRegistration(state: SalonRoster, raw: unknown, now: number): SalonRegistration;
export function approveRegistration(state: SalonRoster, requestId: string, now: number, plannedMinutes?: number): SalonRegistration;
export function withdrawRegistration(state: SalonRoster, requestId: string, now: number, status: "cancelled" | "declined"): SalonRegistration;
export function confirmation(row: SalonRegistration, intakeUrl?: string): { subject: string; text: string };
