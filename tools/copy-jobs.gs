/**
 * Copy jobs for Crew Scheduler — a Google Apps Script web page.
 *
 * The PSG job calendar can't be exported, but anyone who can see its event details can read them with
 * Apps Script under their own Google account. This page lists every job on the calendar for one day (it opens on
 * tomorrow; pick Today or any date), with each job's dates, title and full details (Meeting @ address, WO#/PO,
 * contacts, Bill to), in the text form Crew Scheduler's “📋 Paste from calendar” box reads. Tap “Copy all jobs”,
 * then paste in Crew Scheduler, which loads that day.
 *
 * Setup (once): script.google.com → New project → paste this file → Save → Deploy → New deployment →
 * type Web app → Execute as: Me → Who has access: Only myself → Deploy → allow access → bookmark the Web app URL.
 * Nothing is made public: the page only opens for you, signed in to your Google account.
 */
const CAL_NAME = 'PSG Fayetteville Job Calendar';   // the job calendar's name, as shown in Google Calendar
const CREW_SCHEDULER_URL = 'https://maynard4307.github.io/crew-scheduler/';

/** The page opens on tomorrow's jobs (crews are planned the night before). ?day=2026-12-01 in the URL opens that day. */
function doGet(e) {
  const tz = Session.getScriptTimeZone();
  const asked = e && e.parameter && /^\d{4}-\d{2}-\d{2}$/.test(e.parameter.day || '') ? e.parameter.day : '';
  const day = asked || dayKey(addDays(todayDate(tz), 1));
  const r = jobsFor(day);
  const t = HtmlService.createTemplate(PAGE);
  t.r = JSON.stringify(r).replace(/</g, '\\u003c'); t.day = day; t.today = dayKey(todayDate(tz)); t.app = CREW_SCHEDULER_URL;
  return t.evaluate().setTitle('Copy jobs for Crew Scheduler').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function todayDate(tz) { const k = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd').split('-').map(Number); return new Date(k[0], k[1] - 1, k[2]); }
function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
function dayKey(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

/** Called by the page when another day is picked. Returns the text for that day. */
function jobsFor(day) {
  try { return jobsText(day); }
  catch (err) { return { text: '', count: 0, calName: '', label: '', error: err.message }; }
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

function jobsText(day) {
  const cal = findCalendar();
  const tz = Session.getScriptTimeZone();
  const k = String(day).split('-').map(Number);
  const start = new Date(k[0], k[1] - 1, k[2]), end = addDays(start, 1);
  // every event that touches that day, including jobs that started earlier and run several days
  const evs = cal.getEvents(start, end).map(function (ev) {
    const allDay = ev.isAllDayEvent();
    // An all-day event ends at midnight after its last day, so step back one minute to get the last day.
    const s = ev.getStartTime(), e = new Date(Math.max(s.getTime(), ev.getEndTime().getTime() - 60000));
    return { title: ev.getTitle(), start: s, end: e, allDay: allDay, description: ev.getDescription(), location: ev.getLocation() };
  });
  const label = Utilities.formatDate(start, tz, 'EEE MMM d, yyyy');
  return { text: formatJobs(evs, tz, Utilities.formatDate, label), count: evs.length, calName: cal.getName(), label: label };
}

/** Plain-object events → text. First line names the day (Crew Scheduler loads that day without asking).
    Each job: its date (or date range) line, its time if it has one, the title, then its details. */
function formatJobs(evs, tz, fmt, dayLabel) {
  const out = ['Crew Scheduler jobs for ' + dayLabel, ''];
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
  'button,a.b,input[type=date]{font:inherit;font-size:16px;padding:10px 14px;border-radius:10px;border:1px solid #d0d7de;background:#f6f8fa;color:#1f2328;text-decoration:none;display:inline-block;margin:6px 6px 6px 0;cursor:pointer}' +
  'button.p{background:#1f6feb;border-color:#1f6feb;color:#fff;font-weight:600}button.on{background:#ddf4ff;border-color:#1f6feb}' +
  'textarea{width:100%;box-sizing:border-box;height:50vh;font:13px/1.4 ui-monospace,Consolas,monospace;border:1px solid #d0d7de;border-radius:8px;padding:8px}' +
  '#done{color:#15803d;font-weight:600}#err{color:#c62828;font-weight:600}' +
  '</style></head><body>' +
  '<h1>Copy jobs for Crew Scheduler</h1>' +
  '<div><b>Jobs for:</b> <button id="dT">Today</button><button id="dM">Tomorrow</button><input type="date" id="day"></div>' +
  '<p id="info"></p><p id="err"></p>' +
  '<button class="p" id="copy">📋 Copy all jobs</button><a class="b" href="<?= app ?>" target="_blank">Open Crew Scheduler</a> <span id="done"></span>' +
  '<p>Then in Crew Scheduler: Today → 📋 Paste from calendar → paste → Read pasted jobs.</p>' +
  '<textarea id="t" readonly></textarea>' +
  '<script>var R=<?!= r ?>,TODAY="<?= today ?>";' +
  'function $(i){return document.getElementById(i)}' +
  'function plus(k,n){var a=k.split("-").map(Number),d=new Date(a[0],a[1]-1,a[2]+n);return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2)}' +
  'function esc(x){return String(x).replace(/[&<>]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;"}[c]})}' +
  'function show(r,day){$("t").value=r.text||"";$("err").textContent=r.error?"Problem: "+r.error:"";$("done").textContent="";' +
  '$("info").innerHTML=r.error?"":(r.count+" job(s) on <b>"+esc(r.calName)+"</b> for <b>"+esc(r.label)+"</b>"+(day===TODAY?" (today)":day===plus(TODAY,1)?" (tomorrow)":""));' +
  '$("day").value=day;$("dT").className=day===TODAY?"on":"";$("dM").className=day===plus(TODAY,1)?"on":"";}' +
  'function load(day){if(!day)return;$("info").textContent="Loading…";$("t").value="";google.script.run.withSuccessHandler(function(r){show(r,day)}).withFailureHandler(function(e){$("err").textContent="Problem: "+e.message}).jobsFor(day)}' +
  '$("dT").onclick=function(){load(TODAY)};$("dM").onclick=function(){load(plus(TODAY,1))};$("day").onchange=function(){load($("day").value)};' +
  '$("copy").onclick=function(){var t=$("t");t.focus();t.select();t.setSelectionRange(0,t.value.length);' +
  'var ok=false;try{ok=document.execCommand("copy")}catch(e){}' +
  'if(!ok&&navigator.clipboard){navigator.clipboard.writeText(t.value).then(function(){$("done").textContent="Copied ✓"});return}' +
  '$("done").textContent=ok?"Copied ✓":"Select the text below and copy it";};' +
  'show(R,"<?= day ?>");</script>' +
  '</body></html>';
