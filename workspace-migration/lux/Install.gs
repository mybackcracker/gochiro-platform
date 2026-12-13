const FORM_TITLE = 'Lux and Roses Group Visit';
const INTAKE = 'https://www.gochiromobile.com/group-intake';
const HEADERS = ['Registration record', 'Name', 'Email', 'Visit', 'Status', 'Fee', 'Email status', 'Action'];
const TYPES = { 'First-time visit': 'first', 'Returning patient': 'returning' };

function installLuxRoses() {
  const props = PropertiesService.getScriptProperties();
  selectReservation_(props);
  checkReservation_(props);
  if (props.getProperty('LUX_FORM_ID') || props.getProperty('LUX_ROSTER_ID')) {
    throw new Error('Signup resources already exist. Review the existing form and triggers.');
  }
  const form = FormApp.create(FORM_TITLE, false);
  const roster = SpreadsheetApp.create(FORM_TITLE + ' — private roster').getSheets()[0];
  roster.setName('Roster');
  roster.hideColumns(1);
  roster.setFrozenRows(1);
  roster.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  form.setDescription('Wednesday, December 23, 2026 at 6:30 p.m. Eastern. Returning patients pay $40 if five or more people are confirmed by December 21 at 6:30 p.m. Eastern. First-time attendees count. The advance first-time fee is $60 and the advance returning fee is $50 before the discount. Late requests require approval and add $10 to the applicable fee. Watch for a separate confirmation email.');
  form.setShowLinkToRespondAgain(false);
  form.setPublishingSummary(false);
  form.setAllowResponseEdits(false);
  form.setConfirmationMessage('Your request was submitted. Check your email for your registration status and fee.');
  addField_(form, 'Full name', null);
  addField_(form, 'Email', FormApp.createTextValidation().requireTextIsEmail().build());
  addField_(form, 'Phone', FormApp.createTextValidation().requireTextMatchesPattern('[0-9 ()+.-]{7,30}').build());
  form.addMultipleChoiceItem().setTitle('Visit type').setChoiceValues(Object.keys(TYPES)).setRequired(true);
  props.setProperties({ LUX_FORM_ID: form.getId(), LUX_ROSTER_ID: roster.getParent().getId() });
  ScriptApp.newTrigger('onLuxRosesSignup').forForm(form).onFormSubmit().create();
  ScriptApp.newTrigger('onLuxRosesRosterEdit').forSpreadsheet(roster.getParent()).onEdit().create();
  if (Date.now() < Date.parse(SALON.start)) {
    ScriptApp.newTrigger('closeLuxRosesForm').timeBased().at(new Date(SALON.start)).create();
  }
  console.log('Form editor: ' + form.getEditUrl());
  console.log('Private roster: ' + roster.getParent().getUrl());
  return form.getEditUrl();
}

function closeLuxRosesForm() {
  const id = PropertiesService.getScriptProperties().getProperty('LUX_FORM_ID');
  if (id && Date.now() >= Date.parse(SALON.start)) FormApp.openById(id).setAcceptingResponses(false);
}

function addField_(form, title, validation) {
  const field = form.addTextItem().setTitle(title).setRequired(true);
  if (validation) field.setValidation(validation);
}

function selectReservation_(props) {
  if (props.getProperty('LUX_CALENDAR_ID') && props.getProperty('LUX_EVENT_ICAL_UID')) return;
  const calendar = CalendarApp.getDefaultCalendar();
  const start = new Date(SALON.start);
  const end = new Date(SALON.end);
  const matches = calendar.getEvents(start, end).filter(event =>
    event.getTitle() === FORM_TITLE &&
    event.getStartTime().getTime() === start.getTime() &&
    event.getEndTime().getTime() === end.getTime() &&
    event.getVisibility() === CalendarApp.Visibility.PRIVATE &&
    event.getTransparency() === CalendarApp.EventTransparency.OPAQUE &&
    event.getGuestList().length === 0);
  if (matches.length !== 1) {
    throw new Error('Could not find exactly one matching private Lux and Roses reservation on the default calendar.');
  }
  props.setProperties({ LUX_CALENDAR_ID: calendar.getId(), LUX_EVENT_ICAL_UID: matches[0].getId() });
}

function checkReservation_(props) {
  const calendar = CalendarApp.getCalendarById(props.getProperty('LUX_CALENDAR_ID') || '');
  const reservation = calendar && calendar.getEventById(props.getProperty('LUX_EVENT_ICAL_UID') || '');
  if (!reservation || reservation.getTitle() !== FORM_TITLE ||
      reservation.getStartTime().getTime() !== Date.parse(SALON.start) ||
      reservation.getEndTime().getTime() !== Date.parse(SALON.end) ||
      reservation.getVisibility() !== CalendarApp.Visibility.PRIVATE ||
      reservation.getGuestList().length !== 0) {
    throw new Error('The existing private reservation could not be verified.');
  }
}

function onLuxRosesSignup(e) {
  const props = PropertiesService.getScriptProperties();
  if (!e || !e.source || e.source.getId() !== props.getProperty('LUX_FORM_ID') || !e.response) return;
  const fields = Object.fromEntries(e.response.getItemResponses().map(item =>
    [item.getItem().getTitle(), item.getResponse()]));
  const responseId = e.response.getId();
  const input = {
    requestId: Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, responseId)
      .map(value => (value & 255).toString(16).padStart(2, '0')).join(''),
    name: fields['Full name'], email: fields.Email, phone: fields.Phone, kind: TYPES[fields['Visit type']],
  };
  const result = withRoster_(props, state => {
    const previous = state.rows.find(row => row.requestId === input.requestId);
    if (previous) return { row: previous };
    try {
      const row = addRegistration(state, input, Date.now());
      row.mailStatus = 'queued';
      return { row };
    } catch (error) {
      if (!(error instanceof SalonRuleError)) throw error;
      return { rejected: true };
    }
  });
  if (result.row) deliver_(props, result.row.requestId);
}

function onLuxRosesRosterEdit(e) {
  const props = PropertiesService.getScriptProperties();
  if (!e || !e.source || e.source.getId() !== props.getProperty('LUX_ROSTER_ID') ||
      !e.range || e.range.getSheet().getName() !== 'Roster' ||
      e.range.getColumn() !== HEADERS.length || e.range.getRow() < 2 ||
      e.range.getNumRows() !== 1 || e.range.getNumColumns() !== 1 ||
      !['approve', 'decline', 'cancel', 'retry'].includes(e.value)) return;
  const record = e.range.getSheet().getRange(e.range.getRow(), 1).getValue();
  if (typeof record !== 'string' || !record.startsWith('{')) return;
  const requestId = JSON.parse(record).requestId;
  const action = e.value;
  withRoster_(props, state => {
    const row = state.rows.find(item => item.requestId === requestId);
    if (!row || row.mailStatus === 'sending') return;
    if (action === 'retry') {
      if (row.mailStatus === 'review') row.mailStatus = 'queued';
      return;
    }
    const previous = row.status;
    if (action === 'approve') approveRegistration(state, requestId, Date.now());
    else withdrawRegistration(state, requestId, Date.now(), action === 'cancel' ? 'cancelled' : 'declined');
    if (previous !== row.status) row.mailStatus = 'queued';
  });
  deliver_(props, requestId);
}

function withRoster_(props, operation) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const sheet = SpreadsheetApp.openById(props.getProperty('LUX_ROSTER_ID')).getSheetByName('Roster');
    const size = sheet.getLastRow() - 1;
    const rows = size > 0 ? sheet.getRange(2, 1, size, 1).getValues().map(([record]) => JSON.parse(record)) : [];
    const savedRate = props.getProperty('LUX_LOCKED_RATE');
    const state = { ...emptyRoster(), rows, lockedRate: savedRate ? Number(savedRate) : null };
    assertRoster(state);
    const before = rows.map(row => JSON.stringify(row));
    const result = operation(state);
    for (let i = 0; i < state.rows.length; i++) {
      const row = state.rows[i];
      const json = JSON.stringify(row);
      if (json === before[i]) continue;
      sheet.getRange(i + 2, 1, 1, HEADERS.length).setValues([[
        json, sheetText_(row.name), sheetText_(row.email), row.kind, row.status, row.fee, row.mailStatus || '', '',
      ]]);
    }
    if (state.lockedRate !== null && String(state.lockedRate) !== savedRate) {
      props.setProperty('LUX_LOCKED_RATE', String(state.lockedRate));
    }
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

function sheetText_(value) {
  return /^[=+@-]/.test(value) ? "'" + value : value;
}

function deliver_(props, requestId) {
  const delivery = withRoster_(props, state => {
    freezeRate(state, Date.now());
    const row = state.rows.find(item => item.requestId === requestId);
    if (!row || row.mailStatus !== 'queued') return null;
    row.mailStatus = 'sending';
    return { email: row.email, message: confirmation(row, INTAKE) };
  });
  if (!delivery) return;
  let status = 'review';
  try {
    const m = delivery.message;
    MailApp.sendEmail({
      to: delivery.email, subject: m.subject, body: m.text, name: 'Go Chiro Mobile',
      htmlBody: '<div style="white-space:pre-wrap">' +
        escapeHtml_(m.text).replace(INTAKE, '<a href="' + INTAKE + '">' + INTAKE + '</a>') + '</div>',
    });
    status = 'sent';
  } finally {
    withRoster_(props, state => {
      const row = state.rows.find(item => item.requestId === requestId);
      if (row && row.mailStatus === 'sending') row.mailStatus = status;
    });
  }
}

function escapeHtml_(text) {
  return text.replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

// Pure salon rules. Transaction retries can safely repeat every operation here.
const SALON = Object.freeze({
  id: "lux-roses-2026-12-23",
  start: "2026-12-23T18:30:00-05:00",
  end: "2026-12-23T19:30:00-05:00",
  cutoff: "2026-12-21T18:30:00-05:00",
});

const cutoff = Date.parse(SALON.cutoff);
const start = Date.parse(SALON.start);

class SalonRuleError extends Error {}

function emptyRoster() {
  return { version: 1, event: SALON.id, rows: [], lockedRate: null };
}

function validateInput(input) {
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

function assertRoster(state) {
  if (state?.version !== 1 || state.event !== SALON.id || !Array.isArray(state.rows) ||
      ![null, 40, 50].includes(state.lockedRate)) {
    throw new Error("Invalid salon roster.");
  }
}

function freezeRate(state, now) {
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

function salonPricing(state, now) {
  freezeRate(state, now);
  const late = now > cutoff;
  return {
    closed: now >= start,
    late,
    first: late ? 70 : 60,
    returning: late ? state.lockedRate + 10 : 50,
  };
}

function addRegistration(state, raw, now) {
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

  if (state.rows.some(row => row.email === input.email &&
      (row.status === "pending" || row.status === "confirmed"))) {
    throw new SalonRuleError("We couldn't accept this request. Contact us for help.");
  }

  const createdAt = new Date(now).toISOString();
  const pending = price.late;
  const row = {
    ...input,
    status: pending ? "pending" : "confirmed",
    createdAt,
    confirmedAt: pending ? null : createdAt,
    withdrawnAt: null,
    fee: input.kind === "first" ? price.first : price.returning,
    late: price.late,
  };
  state.rows.push(row);
  return row;
}

function approveRegistration(state, requestId, now) {
  assertRoster(state);
  if (now >= start) throw new SalonRuleError("The group visit has started.");
  freezeRate(state, now);
  const row = findRegistration(state, requestId);
  if (row.status === "confirmed") return row;
  if (row.status !== "pending") throw new SalonRuleError("This request is no longer pending.");

  row.status = "confirmed";
  row.confirmedAt = new Date(now).toISOString();
  return row;
}

function withdrawRegistration(state, requestId, now, status) {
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

function confirmation(row, intakeUrl) {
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
      ...(intakeUrl && row.kind === "first" && row.status === "confirmed" ? [
        "Complete your intake before the visit: " + intakeUrl,
      ] : []),
      "Please reply if you cannot attend.",
    ] : []),
    "",
    "Go Chiro Mobile",
    "Interested in hosting a group visit? https://www.gochiromobile.com/group-visits",
  ].join("\n");
  return { subject: "Lux and Roses Group Visit — " + status, text };
}
