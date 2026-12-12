// Pure salon rules. Transaction retries can safely repeat every operation here.
export const SALON = Object.freeze({
  id: "lux-roses-2026-12-23",
  start: "2026-12-23T18:30:00-05:00",
  end: "2026-12-23T19:30:00-05:00",
  cutoff: "2026-12-21T18:30:00-05:00",
  capacity: 6,
  minutes: 60,
});

const cutoff = Date.parse(SALON.cutoff);
const start = Date.parse(SALON.start);
const firstVisitMinutes = 20; // Existing group-visit allowance.
const returningMinutes = 10; // Existing group-visit allowance.

export class SalonRuleError extends Error {}

export function emptyRoster() {
  return { version: 1, event: SALON.id, rows: [], lockedRate: null };
}

export function validateInput(input) {
  if (!input || !["first", "returning"].includes(input.kind)) {
    throw new SalonRuleError("Choose a visit type.");
  }
  const { name, email, phone, requestId, kind } = input;
  if ([name, email, phone, requestId].some(value =>
    typeof value !== "string" || hasInvalidContactCharacters(value) || !value.trim()
  )) {
    throw new SalonRuleError("Check your contact details.");
  }

  const address = email.trim().toLowerCase();
  if (name.length > 100 || phone.length > 30 || address.length > 254 ||
      !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(address) ||
      phone.replace(/\D/g, "").length < 7 || !/^[a-zA-Z0-9_-]{16,100}$/.test(requestId)) {
    throw new SalonRuleError("Check your contact details.");
  }
  return { name: name.trim(), email: address, phone: phone.trim(), requestId, kind };
}

function hasInvalidContactCharacters(value) {
  return [...value].some(character =>
    character.charCodeAt(0) < 32 || character === "\u007f" || character === "<" || character === ">"
  );
}

export function assertRoster(state) {
  if (state?.version !== 1 || state.event !== SALON.id || !Array.isArray(state.rows) ||
      ![null, 40, 50].includes(state.lockedRate)) {
    throw new Error("Invalid salon roster.");
  }
}

export function freezeRate(state, now) {
  if (now <= cutoff || state.lockedRate !== null) return;
  const count = state.rows.filter(row =>
    row.confirmedAt && Date.parse(row.confirmedAt) <= cutoff &&
    (!row.withdrawnAt || Date.parse(row.withdrawnAt) > cutoff)
  ).length;
  state.lockedRate = count >= 5 ? 40 : 50;
  for (const row of state.rows) {
    if (row.kind === "returning" && !row.late) {
      row.fee = Math.min(row.fee, state.lockedRate);
    }
  }
}

export function salonPricing(state, now) {
  freezeRate(state, now);
  const late = now > cutoff;
  return {
    closed: now >= start,
    late,
    first: late ? 70 : 60,
    returning: late ? state.lockedRate + 10 : 50,
  };
}

function hasCapacity(state, minutes) {
  const confirmed = state.rows.filter(row => row.status === "confirmed");
  return confirmed.length < SALON.capacity &&
    confirmed.reduce((total, row) => total + (
      row.minutes ?? (row.kind === "first" ? firstVisitMinutes : returningMinutes)
    ), 0) + minutes <= SALON.minutes;
}

export function addRegistration(state, raw, now) {
  const input = validateInput(raw);
  assertRoster(state);
  freezeRate(state, now);
  const prior = state.rows.find(row => row.requestId === input.requestId);
  if (prior) {
    if (prior.email !== input.email || prior.kind !== input.kind ||
        prior.name !== input.name || prior.phone !== input.phone) {
      throw new SalonRuleError("This submission changed. Start a new registration request.");
    }
    return prior;
  }

  const price = salonPricing(state, now);
  if (price.closed) throw new SalonRuleError("Registration is closed.");

  // Check both allocation limits again when a pending request is approved.
  if (!hasCapacity(state, 1)) throw new SalonRuleError("This group visit is full.");
  if (state.rows.some(row => row.email === input.email &&
      (row.status === "pending" || row.status === "confirmed"))) {
    throw new SalonRuleError("We couldn't accept this request. Contact us for help.");
  }
  if (state.rows.filter(row => row.status === "pending").length >= 12 ||
      state.rows.length >= 20) {
    throw new SalonRuleError("Please contact us to request a place.");
  }

  const plannedMinutes = input.kind === "first" ? firstVisitMinutes : returningMinutes;
  if (!price.late && !hasCapacity(state, plannedMinutes)) {
    throw new SalonRuleError("There isn’t enough time for this visit. Please contact us or schedule an individual visit.");
  }
  const createdAt = new Date(now).toISOString();
  const pending = price.late;
  const row = {
    ...input,
    status: pending ? "pending" : "confirmed",
    createdAt,
    confirmedAt: pending ? null : createdAt,
    withdrawnAt: null,
    minutes: pending ? null : plannedMinutes,
    fee: input.kind === "first" ? price.first : price.returning,
    late: price.late,
  };
  state.rows.push(row);
  return row;
}

export function approveRegistration(state, requestId, now, plannedMinutes) {
  assertRoster(state);
  if (now >= start) throw new SalonRuleError("The group visit has started.");
  freezeRate(state, now);
  const row = findRegistration(state, requestId);
  if (row.status === "confirmed") return row;
  if (row.status !== "pending") throw new SalonRuleError("This request is no longer pending.");

  const minutes = plannedMinutes ?? (row.kind === "returning" ? returningMinutes : undefined);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > SALON.minutes) {
    throw new SalonRuleError("Enter the planned visit duration in minutes.");
  }
  if (!hasCapacity(state, minutes)) throw new SalonRuleError("There is insufficient time or space.");
  row.status = "confirmed";
  row.confirmedAt = new Date(now).toISOString();
  row.minutes = minutes;
  return row;
}

export function withdrawRegistration(state, requestId, now, status) {
  assertRoster(state);
  freezeRate(state, now);
  const row = findRegistration(state, requestId);
  if (row.status === status) return row;
  if (!["declined", "cancelled"].includes(status) ||
      (row.status !== "pending" && !(row.status === "confirmed" && status === "cancelled"))) {
    throw new SalonRuleError("This registration cannot be updated.");
  }
  row.status = status;
  row.withdrawnAt = new Date(now).toISOString();
  return row;
}

function findRegistration(state, requestId) {
  const row = state.rows.find(item => item.requestId === requestId);
  if (!row) throw new SalonRuleError("Request not found.");
  return row;
}

export function confirmation(row, intakeUrl) {
  const pending = row.status === "pending";
  const withdrawn = row.status === "cancelled" || row.status === "declined";
  const status = pending ? "request received" :
    row.status === "confirmed" ? "confirmed" :
    row.status === "declined" ? "request update" : "cancellation received";
  const message = pending ? "We received your request. Your place is pending clinician approval." :
    row.status === "confirmed" ? "Your place is confirmed." :
    row.status === "declined" ? "We couldn't confirm a place for you at this group visit." :
    "Your registration has been cancelled.";
  const text = [
    "Hello " + row.name + ",",
    "",
    message,
    "Lux and Roses Group Visit",
    "Wednesday, December 23, 2026, starting at 6:30 p.m. Eastern.",
    ...(!withdrawn ? [
      "Fee" + (pending ? " if approved" : "") + ": $" + row.fee + ".",
      ...(!row.late && row.kind === "returning" && row.fee === 50 ? [
        "The fee drops to $40 if five or more participants register by December 21 at 6:30 p.m. Eastern.",
      ] : []),
      "Payment at the visit: cash or Venmo.",
      ...(intakeUrl ? ["Complete your intake before the visit: " + intakeUrl, "The link expires within three hours. Reply if you need help accessing it."] : []),
      "Please reply if you cannot attend.",
    ] : []),
    "",
    "Go Chiro Mobile",
    "Interested in hosting a group visit? https://www.gochiromobile.com/group-visits",
  ].join("\n");
  return { subject: "Lux and Roses Group Visit — " + status, text };
}
