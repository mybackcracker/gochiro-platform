const FORM_TITLE = 'Lux and Roses Group Visit';
const INTAKE = 'https://www.gochiromobile.com/group-intake';
const HEADERS = ['Registration record', 'Name', 'Email', 'Visit', 'Status', 'Fee', 'Email status', 'Action'];
const TYPES = { 'First-time visit': 'first', 'Returning patient': 'returning' };

function installLuxRoses() {
  const props = PropertiesService.getScriptProperties();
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
