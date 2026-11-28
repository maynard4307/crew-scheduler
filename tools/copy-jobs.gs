/**
 * Copy jobs for Crew Scheduler — a Google Apps Script web page.
 *
 * The PSG job calendar can't be exported, but anyone who can see its event details can read them with
 * Apps Script under their own Google account. This page lists every job on the calendar for the next few
 * days, with each job's dates, title and full details (Meeting @ address, WO#/PO, contacts, Bill to), in the
 * text form Crew Scheduler's “📋 Paste from calendar” box reads. Tap “Copy all jobs”, then paste in Crew Scheduler.
 *
 * Setup (once): script.google.com → New project → paste this file → Save → Deploy → New deployment →
 * type Web app → Execute as: Me → Who has access: Only myself → Deploy → allow access → bookmark the Web app URL.
 * Nothing is made public: the page only opens for you, signed in to your Google account.
 */
const CAL_NAME = 'PSG Fayetteville Job Calendar';   // the job calendar's name, as shown in Google Calendar
const DAYS_AHEAD = 7;                              // how many days to list (today included); ?days=14 in the URL overrides
const CREW_SCHEDULER_URL = 'https://maynard4307.github.io/crew-scheduler/';

function doGet(e) {
  const days = Math.min(60, Math.max(1, parseInt((e && e.parameter && e.parameter.days) || DAYS_AHEAD, 10) || DAYS_AHEAD));
  let text = '', note = '', count = 0;
  try {
    const r = jobsText(days);
    text = r.text; count = r.count; note = r.calName;
  } catch (err) {
    note = 'Problem: ' + err.message;
  }
  const t = HtmlService.createTemplate(PAGE);
  t.text = text; t.count = count; t.note = note; t.days = days; t.app = CREW_SCHEDULER_URL;
  return t.evaluate().setTitle('Copy jobs for Crew Scheduler').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Find the job calendar: exact name first, then any calendar whose name has "job calendar" in it. */
function findCalendar() {
  const exact = CalendarApp.getCalendarsByName(CAL_NAME);
  if (exact.length) return exact[0];
  const all = CalendarApp.getAllCalendars();
  const hit = all.filter(function (c) { return /job calendar/i.test(c.getName()); });
  if (hit.length) return hit[0];
  throw new Error('Couldn\'t find the calendar "' + CAL_NAME + '". Check its name in Google Calendar and change CAL_NAME at the top of the script.');
}

function jobsText(days) {
  const cal = findCalendar();
  const tz = Session.getScriptTimeZone();
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(start); end.setDate(end.getDate() + days);
  const evs = cal.getEvents(start, end).map(function (ev) {
    const allDay = ev.isAllDayEvent();
    // An all-day event ends at midnight after its last day, so step back one minute to get the last day.
    const s = ev.getStartTime(), e = new Date(Math.max(s.getTime(), ev.getEndTime().getTime() - 60000));
    return { title: ev.getTitle(), start: s, end: e, allDay: allDay, description: ev.getDescription(), location: ev.getLocation() };
  });
  return { text: formatJobs(evs, tz, Utilities.formatDate), count: evs.length, calName: cal.getName() };
}

/** Plain-object events → text. Each job: its date (or date range) line, its time if it has one, the title, then its details. */
function formatJobs(evs, tz, fmt) {
  const out = ['Jobs copied from the job calendar for Crew Scheduler', ''];
  evs.sort(function (a, b) { return a.start - b.start; });
  evs.forEach(function (ev) {
    const d1 = fmt(ev.start, tz, 'EEE MMM d, yyyy'), d2 = fmt(ev.end, tz, 'EEE MMM d, yyyy');
    out.push(d1 === d2 ? d1 : d1 + ' – ' + d2);
    if (!ev.allDay) out.push(fmt(ev.start, tz, 'h:mma').toLowerCase());
    out.push(String(ev.title || '').replace(/\s+/g, ' ').trim());
    detailLines(ev.description).forEach(function (l) { out.push(l); });
    if (ev.location && String(ev.location).trim()) out.push('Location: ' + String(ev.location).replace(/\s+/g, ' ').trim());
    out.push('');
  });
  return out.join('\n');
}

/** Event descriptions can be HTML: turn breaks into new lines, drop tags, decode the common entities. */
function detailLines(desc) {
  return String(desc || '')
    .replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
}

const PAGE = '<!doctype html><html><head><base target="_top"><style>' +
  'body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:16px;color:#1f2328;background:#fff}' +
  'h1{font-size:20px;margin:0 0 6px}p{margin:6px 0;color:#57606a;font-size:14px}' +
  'button,a.b{font:inherit;font-size:16px;padding:12px 18px;border-radius:10px;border:1px solid #d0d7de;background:#f6f8fa;color:#1f2328;text-decoration:none;display:inline-block;margin:8px 8px 8px 0;cursor:pointer}' +
  'button.p{background:#1f6feb;border-color:#1f6feb;color:#fff;font-weight:600}' +
  'textarea{width:100%;box-sizing:border-box;height:55vh;font:13px/1.4 ui-monospace,Consolas,monospace;border:1px solid #d0d7de;border-radius:8px;padding:8px}' +
  '#done{color:#15803d;font-weight:600}' +
  '</style></head><body>' +
  '<h1>Copy jobs for Crew Scheduler</h1>' +
  '<p><?= count ?> event(s) on <b><?= note ?></b> for the next <?= days ?> day(s).</p>' +
  '<button class="p" id="copy">📋 Copy all jobs</button><a class="b" href="<?= app ?>" target="_blank">Open Crew Scheduler</a> <span id="done"></span>' +
  '<p>Then in Crew Scheduler: Today → 📋 Paste from calendar → paste → Read pasted jobs.</p>' +
  '<textarea id="t" readonly><?= text ?></textarea>' +
  '<script>document.getElementById("copy").onclick=function(){var t=document.getElementById("t");t.focus();t.select();t.setSelectionRange(0,t.value.length);' +
  'var ok=false;try{ok=document.execCommand("copy")}catch(e){}' +
  'if(!ok&&navigator.clipboard){navigator.clipboard.writeText(t.value).then(function(){document.getElementById("done").textContent="Copied ✓"});return}' +
  'document.getElementById("done").textContent=ok?"Copied ✓":"Select the text below and copy it";};</script>' +
  '</body></html>';
