// Release checks for Crew Scheduler. Run before every release:  node tests/checks.js
// Needs Playwright (npm i playwright, or a workspace that has it). Outside services are blocked,
// so this checks the app's own logic: matching rules, the schedule, History, backups and calendar reading.
const {chromium}=require('playwright');
const path=require('path');
const APP='file://'+path.resolve(__dirname,'..','index.html');
let fails=0,passes=0;
const ok=(cond,name,extra)=>{if(cond)passes++;else{fails++;console.log('FAIL: '+name+(extra!==undefined?'  → '+JSON.stringify(extra):''))}};
const pad=n=>String(n).padStart(2,'0');
const key=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const compact=d=>key(d).replace(/-/g,'');
const plus=n=>{const d=new Date();d.setDate(d.getDate()+n);return d};

(async()=>{
  const b=await chromium.launch();
  const open=async(opt={})=>{const c=await b.newContext({viewport:{width:390,height:844},...opt});await c.route(/^https?:/,r=>r.abort());const p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));await p.goto(APP);return p};
  const closeModalIfAny=async p=>{if(await p.locator('.modalbg').count())await p.locator('.modalbg [data-r=c]').first().click()};

  // ---------- 1. sample day: build, schedule text, no script errors ----------
  let p=await open();
  await closeModalIfAny(p);
  await p.click('[data-act=sample]');
  await p.click('#step3 [data-act=solve]');await p.waitForSelector('.stats');
  let r=await p.evaluate(()=>({txt:scheduleText(),jobs:tonight.jobs.length,asg:Object.keys(tonight.assign).length,good:!!document.querySelector('#step3 .good'),bar:document.querySelector('#actionBar').innerText,pinned:isDayKey(tonight.day)}));
  ok(r.asg===r.jobs&&r.good,'sample: every job gets a crew',r);
  ok(/Copy schedule/.test(r.bar),'sample: bottom bar offers Copy schedule');
  ok(r.pinned,'building crews pins the day being scheduled');
  ok(!/NOT SCHEDULED/.test(r.txt),'sample: nothing listed as not scheduled');

  // ---------- 2. a job without a map location is never silently left off ----------
  r=await p.evaluate(()=>{tonight.jobs.push({id:"zz",name:"NoLoc Job",time:"7:00a",address:"somewhere",lat:null,lng:null,crew:2,trucks:1,requested:[],on:true});solve();render();
    return {txt:scheduleText(),bad:[...document.querySelectorAll('#step3 .bad')].map(e=>e.innerText).join('|'),good:[...document.querySelectorAll('#step3 .good')].map(e=>e.innerText).join('|')}});
  ok(/NOT SCHEDULED YET[\s\S]*NoLoc Job/.test(r.txt),'no-location job is listed in the copied schedule');
  ok(/NoLoc Job/.test(r.bad),'no-location job is flagged in red on the crews');
  ok(!/Every truck has a lead/.test(r.good),'no all-good message while a job is skipped',r.good);
  await p.evaluate(()=>{tonight.jobs=tonight.jobs.filter(j=>j.id!=="zz");solve();render()});

  // ---------- 3. unticking a job after building removes it ----------
  const firstName=await p.evaluate(()=>tonight.jobs[0].name);
  await p.evaluate(()=>{todayOpen[1]=true;render()});
  await p.locator('[data-act=jobOn]').first().uncheck();
  r=await p.evaluate(n=>({inText:scheduleText().includes(n),hasAsg:!!tonight.assign[tonight.jobs[0].id]}),firstName);
  ok(!r.inText&&!r.hasAsg,'unticked job leaves the crews and the schedule',r);
  await p.locator('[data-act=jobOn]').first().check();
  r=await p.evaluate(n=>scheduleText(),firstName);
  ok(new RegExp('NOT SCHEDULED YET[\\s\\S]*'+firstName.replace(/[()\/#]/g,'.')).test(r),'re-ticked job is listed as not scheduled until Rebuild');

  // ---------- 4. delete a job, then Undo ----------
  const before=await p.evaluate(()=>tonight.jobs.map(j=>j.id).join());
  await p.locator('[data-act=delJob]').nth(1).click();
  ok(await p.evaluate(()=>tonight.jobs.length)===6,'× removes the job');
  await p.locator('.toast button',{hasText:'Undo'}).click();
  ok(await p.evaluate(()=>tonight.jobs.map(j=>j.id).join())===before,'Undo puts the job back in place');
  ok(p.errs.length===0,'no script errors (sample flow)',p.errs);

  // ---------- 5. a failed save is not silent ----------
  p=await open();await closeModalIfAny(p);await p.click('[data-act=sample]');
  r=await p.evaluate(()=>{
    geoCache["v2|x"]=[{lat:1,lng:1,label:"y".repeat(5000)}];lsSet("crew_geo",geoCache);
    let chunk="x".repeat(1024*1024),i=0;try{for(;;i++)localStorage.setItem("fill"+i,chunk)}catch(e){}
    chunk="x".repeat(512);let k=0;try{for(;;k++)localStorage.setItem("fillk"+k,chunk)}catch(e){}
    roster.workers.push({id:"new1",name:"Small Add "+"z".repeat(1500),lat:35,lng:-79,active:true});save("roster");
    const a={failed:saveFailed,stored:JSON.parse(localStorage.getItem("crew_roster")).workers.length,mem:roster.workers.length,geoGone:!localStorage.getItem("crew_geo")};
    for(let n=0;n<60;n++)roster.workers.push({id:"n"+n,name:"Person "+n+" "+"y".repeat(400),lat:35,lng:-79,active:true});save("roster");
    return {a,failed:saveFailed,stored:JSON.parse(localStorage.getItem("crew_roster")).workers.length,mem:roster.workers.length,status:document.querySelector('#saveState').textContent}});
  ok(r.a.stored===r.a.mem&&!r.a.failed&&r.a.geoGone,'full storage: caches are cleared and the save goes through',r.a);
  ok(r.failed&&/NOT SAVED/.test(r.status),'save that still fails shows NOT SAVED',r);
  await p.waitForTimeout(50);
  ok(await p.locator('#app .bad',{hasText:'NOT saved'}).count()>0,'red not-saved banner is on screen');

  // ---------- 6. backup reminder ----------
  p=await open();await closeModalIfAny(p);
  r=await p.evaluate(()=>{roster.workers=["Ann A","Bob B","Cy C","Di D"].map((n,i)=>({id:"r"+i,name:n,lat:35+i/50,lng:-79,lead:i<2,active:true}));save("roster");render();
    const never=!!backupDue();markBackedUp();const fresh=backupDue();
    const b=backupInfo();b.at=new Date(Date.now()-9*864e5).toISOString();lsSet("crew_backup",b);render();
    return {never,fresh,old:backupDue(),banner:document.querySelector('#app').innerText.includes('Last backup was 9 days ago')}});
  ok(r.never&&!r.fresh&&r.old&&r.banner,'backup reminder: never → shown, fresh → hidden, 9 days → shown',r);
  await p.click('[data-act=backupLater]');
  ok(!(await p.evaluate(()=>backupDue())),'Later hides the reminder');
  r=await p.evaluate(()=>{loadSample();return backupDue()});
  ok(!r,'no reminder for sample data');

  // ---------- 7. the day being scheduled ----------
  r=await p.evaluate(()=>{
    const RealDate=Date;const at=h=>{const n=new RealDate();n.setHours(h,0,0,0);const t=n.getTime();window.Date=class extends RealDate{constructor(...a){if(a.length)super(...a);else super(t)}static now(){return t}}};
    tonight={jobs:[],assign:null,locks:{},off:[]};normalize();
    at(10);const morning=scheduleDay()===dayKey(new Date());
    at(21);const evening=scheduleDay()===tomorrowKey();
    pinDay();const pinned=tonight.day;
    window.Date=RealDate;return {morning,evening,pinnedIsDay:isDayKey(pinned)}});
  ok(r.morning&&r.evening&&r.pinnedIsDay,'Scheduling for: today in the morning, tomorrow from 3 p.m.',r);
  await p.evaluate(()=>{loadSample();const y=new Date();y.setDate(y.getDate()-1);tonight.day=dayKey(y);solve();render()});
  ok(await p.locator('#step1 .bad',{hasText:'already passed'}).count()===1,'past day shows a red warning in step 1');
  await p.locator('#actionBar [data-act=copy]').click();
  ok(await p.locator('.modal',{hasText:'already passed'}).count()===1,'Copy schedule asks before using a past date');
  await p.locator('.modal [data-r=a]').click();await p.waitForTimeout(150);
  if(await p.locator('.modalbg').count())await p.locator('.modalbg button').last().click();   // "select all and copy" box when the test browser has no clipboard
  r=await p.evaluate(()=>({day:scheduleDay(),def:defaultDay(),past:dayIsPast()}));
  ok(r.day===r.def&&!r.past,'“Change to …” moves the schedule to the current day',r);

  // ---------- 8. who's off carries over only if you say so ----------
  r=await p.evaluate(async()=>{tonight.off=[roster.workers[0].id];tonight.offAt=new Date(Date.now()-20*36e5).toISOString();
    const pr=checkOffList();await new Promise(r=>setTimeout(r,30));const asked=!!document.querySelector('.modal');document.querySelector('.modal [data-r=a]').click();await pr;
    const cleared=tonight.off.length===0;
    tonight.off=[roster.workers[0].id];tonight.offAt=new Date().toISOString();await checkOffList();
    return {asked,cleared,recentKept:tonight.off.length===1&&!document.querySelector('.modal')}});
  ok(r.asked&&r.cleared&&r.recentKept,'old off list is asked about; a fresh one is kept quietly',r);

  // ---------- 9. report times ----------
  r=await p.evaluate(()=>["7:00","0700","7","15:30","7:00 AM","630a","12:30p","7 a.m.","noonish","25:00"].map(t=>[t,parseClock(t),normTime(t)]));
  const T=Object.fromEntries(r.map(x=>[x[0],x]));
  ok(T["7:00"][1]===420&&T["0700"][1]===420&&T["7"][1]===420&&T["15:30"][1]===930&&T["7:00 AM"][1]===420&&T["630a"][1]===390&&T["12:30p"][1]===750&&T["7 a.m."][1]===420,'report times are read with or without a/p',r);
  ok(T["7:00"][2]==="7:00a"&&T["15:30"][2]==="3:30p"&&T["noonish"][1]===null&&T["25:00"][1]===null&&T["noonish"][2]==="noonish",'times are tidied; unreadable ones are left alone',r);
  r=await p.evaluate(()=>{const j=tonight.jobs[0];j.time="early";return jobIssues(j,tonight.assign[j.id]||[]).some(x=>/report time/.test(x[1]))});
  ok(r,'unreadable report time is flagged on the job');

  // ---------- 10. calendar: multi-day and repeating events ----------
  const mon=plus(3),ics=`BEGIN:VCALENDAR
X-WR-CALNAME:Jobs
BEGIN:VEVENT
UID:multi
SUMMARY:7a-Duke Energy/Jake M-Pittsboro\\, NC
DTSTART;VALUE=DATE:${compact(mon)}
DTEND;VALUE=DATE:${compact(plus(8))}
END:VEVENT
BEGIN:VEVENT
UID:daily
SUMMARY:630a-Pine Electric/Sam Rivers-Aberdeen\\, NC
DTSTART;TZID=America/New_York:${compact(plus(1))}T063000
DTEND;TZID=America/New_York:${compact(plus(1))}T150000
RRULE:FREQ=DAILY;COUNT=5
EXDATE;TZID=America/New_York:${compact(plus(2))}T063000
END:VEVENT
BEGIN:VEVENT
UID:daily
RECURRENCE-ID;TZID=America/New_York:${compact(plus(4))}T063000
SUMMARY:9a-Pine Electric/Sam Rivers-Aberdeen\\, NC
DTSTART;TZID=America/New_York:${compact(plus(4))}T090000
DTEND;TZID=America/New_York:${compact(plus(4))}T150000
END:VEVENT
BEGIN:VEVENT
UID:weekly
SUMMARY:7a-NCDOT/Crew #1-Laurinburg\\, NC
DTSTART;TZID=America/New_York:${compact(plus(-28))}T070000
DTEND;TZID=America/New_York:${compact(plus(-28))}T160000
RRULE:FREQ=WEEKLY;INTERVAL=2
END:VEVENT
BEGIN:VEVENT
UID:night
SUMMARY:10p-Night Paving/Sam-Sanford\\, NC
DTSTART;TZID=America/New_York:${compact(plus(1))}T220000
DTEND;TZID=America/New_York:${compact(plus(2))}T040000
END:VEVENT
BEGIN:VEVENT
UID:plain
SUMMARY:7a-One Day/Pat-Raeford\\, NC
DTSTART;TZID=America/New_York:${compact(plus(1))}T070000
DTEND;TZID=America/New_York:${compact(plus(1))}T150000
END:VEVENT
END:VCALENDAR`;
  r=await p.evaluate(t=>{const ev=parseICS(t);const by={};ev.forEach(e=>{(by[e.title.split("/")[0]]=by[e.title.split("/")[0]]||[]).push(e.day+(e.multi?" "+e.multi:""))});return by},ics);
  const daysOf=k=>(r[k]||[]).map(x=>x.slice(0,10));
  ok(JSON.stringify(daysOf('7a-Duke Energy'))===JSON.stringify([3,4,5,6,7].map(n=>key(plus(n)))),'multi-day job appears on each of its 5 days',r['7a-Duke Energy']);
  ok(/day 2 of 5/.test((r['7a-Duke Energy']||[])[1]||''),'multi-day job is marked “day 2 of 5”');
  ok(JSON.stringify(daysOf('630a-Pine Electric'))===JSON.stringify([1,3,5].map(n=>key(plus(n)))),'daily repeat ×5: skipped day and moved day are left out of the series',r['630a-Pine Electric']);
  ok(JSON.stringify(daysOf('9a-Pine Electric'))===JSON.stringify([key(plus(4))]),'the moved day comes from its own event');
  ok(daysOf('7a-NCDOT').includes(key(plus(0)))&&daysOf('7a-NCDOT').includes(key(plus(14)))&&!daysOf('7a-NCDOT').includes(key(plus(7))),'every-2-weeks repeat lands on the right weeks',r['7a-NCDOT']);
  ok(daysOf('10p-Night Paving').length===1&&daysOf('7a-One Day').length===1,'a one-day job (even past midnight) stays one day');
  r=await p.evaluate(()=>{const mk=(rule,start)=>icsDays({start,rrule:rule,exdates:[]}).map(d=>d.day);const n=new Date();const y=n.getFullYear(),m=n.getMonth();
    const first=`${y}${String(m+1).padStart(2,"0")}01`;
    const mo=mk("FREQ=MONTHLY;BYDAY=2TU",first);const d=new Date(mo[mo.length-1]+"T12:00");
    const wk=mk("FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL="+dayKey(new Date(y,m,n.getDate()+10)).replace(/-/g,"")+"T235959Z",first);
    return {moOk:mo.length>=3&&d.getDay()===2&&d.getDate()>=8&&d.getDate()<=14,wkOk:wk.length>0&&wk.every(k=>[1,3,5].includes(new Date(k+"T12:00").getDay()))&&wk[wk.length-1]<=dayKey(new Date(y,m,n.getDate()+10))}});
  ok(r.moOk&&r.wkOk,'monthly “2nd Tuesday” and weekly Mon/Wed/Fri-until repeats',r);

  // ---------- 11. Delete everything ----------
  await p.evaluate(()=>{placeSave("412 Oak St, Raeford, NC",35,-79,"x");localStorage.setItem("crew_route",'{"key":"abc"}');localStorage.setItem("crew_ai",'{"key":"k"}');localStorage.setItem("crew_lastimport",'{"raw":"secret"}');geoCache["v2|x"]=[{lat:1,lng:1,label:"12 Home St"}];lsSet("crew_geo",geoCache);tab="settings";render()});
  await p.click('[data-act=wipe]');await p.click('.modal [data-r=o]');await p.waitForTimeout(300);
  r=await p.evaluate(()=>({keys:Object.keys(localStorage),places:Object.keys(places).length,log:JSON.parse(localStorage.getItem("crew_log")||"[]").length,workers:roster.workers.length}));
  ok(!r.keys.includes("crew_places")&&!r.keys.includes("crew_geo")&&!r.keys.includes("crew_lastimport")&&r.places===0&&r.log<=2&&r.workers===0,'Delete everything clears spots, lookups, last import and the log',r);
  ok(r.keys.includes("crew_route")&&r.keys.includes("crew_ai"),'Delete everything keeps the keys');

  // ---------- 12. matching rules on 25 random days ----------
  r=await p.evaluate(()=>{
    const res={conflict:0,avoid:0,dup:0,overLimit:0,overCap:0,offUsed:0,ms:0};
    for(let n0=0;n0<25;n0++){const rnd=Math.random;const n=12+Math.floor(rnd()*30);
      roster.workers=[...Array(n)].map((_,i)=>({id:"w"+i,name:"W"+i+" Last"+i,lat:35+rnd(),lng:-79.5+rnd(),lead:rnd()<0.35,active:true,maxMiles:rnd()<0.2?25:0}));
      roster.conflicts=[...Array(6)].map(()=>["w"+Math.floor(rnd()*n),"w"+Math.floor(rnd()*n)]).filter(p=>p[0]!==p[1]);roster.prefers=[];
      roster.settings.maxLeadMiles=rnd()<0.5?40:0;roster.settings.extraTruck=rnd()<0.5;
      const J=3+Math.floor(rnd()*8);
      tonight.jobs=[...Array(J)].map((_,i)=>({id:"j"+i,name:"Job"+i,time:"7:00a",lat:35+rnd(),lng:-79.5+rnd(),crew:1+Math.floor(rnd()*4),trucks:1+Math.floor(rnd()*2),requested:[],avoid:rnd()<0.3?["w"+Math.floor(rnd()*n)]:[],on:true}));
      tonight.off=["w0"];tonight.locks={};tonight.drivers={};tonight.assign=null;
      const t0=performance.now();solveInner();res.ms=Math.max(res.ms,Math.round(performance.now()-t0));
      const cs=conflictSet();const all=Object.values(tonight.assign).flat();if(new Set(all).size!==all.length)res.dup++;if(all.includes("w0"))res.offUsed++;
      for(const j of tonight.jobs){const c=tonight.assign[j.id];if(c.length>jTrucks(j)*jPer(j))res.overCap++;
        for(let a=0;a<c.length;a++)for(let d=a+1;d<c.length;d++)if(cs.has(pairKey(c[a],c[d])))res.conflict++;
        if(c.some(x=>(j.avoid||[]).includes(x)))res.avoid++;
        for(const t of trucksFor(j,c).trucks){if(t.lead){const L=leadLimit(t.lead);if(L&&travel(t.lead,j).mi>L)res.overLimit++}}}
    }return res});
  ok(r.conflict+r.avoid+r.dup+r.overLimit+r.overCap+r.offUsed===0,'matching rules hold on 25 random days',r);
  ok(r.ms<3000,'building crews stays fast',r.ms);
  ok(p.errs.length===0,'no script errors (rules flow)',p.errs);

  // ---------- 13. backup → restore round trip, and History ----------
  p=await open();await closeModalIfAny(p);await p.click('[data-act=sample]');
  const bak=await p.evaluate(async()=>{localStorage.setItem("crew_ai",'{"key":"SECRETKEY1"}');localStorage.setItem("crew_route",'{"key":"SECRETKEY2"}');localStorage.setItem("crew_jobtext",'{"geminiKey":"SECRETKEY3"}');solve();await saveDayToHistory(true);roster.workers[0].phone="910-555-0100";placeSave("412 Oak St, Raeford, NC",35,-79,"x");return rosterBackup()});
  ok(!/SECRETKEY/.test(bak),'backup holds no keys');
  const p2=await open();await closeModalIfAny(p2);
  p2.evaluate(t=>restoreRoster(t),bak);await p2.locator('.modalbg [data-r=o]',{hasText:'Load jobs'}).waitFor();
  ok(/This backup also has 7 jobs/.test(await p2.locator('.modalbg').innerText()),'restore offers the backup\'s jobs');
  await p2.locator('.modalbg [data-r=c]').click();await p2.waitForTimeout(300);
  ok(await p2.evaluate(()=>tonight.jobs.length)===0,'Cancel leaves Today empty');
  r=await p2.evaluate(()=>({n:roster.workers.length,leads:roster.workers.filter(w=>w.lead).length,conf:roster.conflicts.length,pref:roster.prefers.length,phone:roster.workers[0].phone,hist:HIST.size,places:Object.keys(places).length}));
  ok(r.n===16&&r.leads===8&&r.conf===2&&r.pref===1&&r.phone==="910-555-0100"&&r.hist===1&&r.places===1,'backup restores workers, rules, History and saved spots',r);
  await p2.evaluate(()=>{tab="workers";render()});
  const p3=await open();await closeModalIfAny(p3);await p3.evaluate(()=>{tab="workers";render()});
  await p3.setInputFiles('#fileWorkers',{name:'crew-roster.json',mimeType:'application/json',buffer:Buffer.from(bak)});await p3.waitForTimeout(300);
  ok(await p3.evaluate(()=>roster.workers.length)===16,'backup opened with Import list is restored, not read as a list');
  ok(p2.errs.length+p3.errs.length===0,'no script errors (restore)',[p2.errs,p3.errs]);

  // ---------- 15. temp agency: short-handed note when off, Temp worker placeholders when on ----------
  p=await open();await closeModalIfAny(p);await p.click('[data-act=sample]');
  r=await p.evaluate(()=>{tonight.off=roster.workers.filter(w=>!w.lead).slice(0,3).map(w=>w.id);todayOpen[2]=true;solve();render();
    return {step2:document.querySelector('#step2').innerText,warn:[...document.querySelectorAll('#step3 .warn')].map(e=>e.innerText).join('|'),txt:scheduleText(),short:shortList().reduce((a,x)=>a+x.n,0),asg:Object.values(tonight.assign).flat().length}});
  ok(/short 3 workers/.test(r.step2),'step 2 counts the workers short before building',r.step2);
  ok(r.short===3&&/Short 3 workers[\s\S]*Turn on Temp agency/.test(r.warn),'setting off: crews say how many workers are short and suggest turning it on',r.warn);
  ok(/SHORT-HANDED/.test(r.txt)&&!/Temp worker/.test(r.txt),'setting off: copied schedule lists short-handed jobs, no temps');
  r=await p.evaluate(()=>{roster.settings.tempAgency=true;roster.settings.agencies=[{id:"a1",name:"Labor Plus",phone:"910-555-0100",address:"Fayetteville, NC",lat:35.05,lng:-78.88},{id:"a2",name:"Sanford Staffing",phone:"919-555-0111",address:"Sanford, NC",lat:35.48,lng:-79.18}];render();
    const sanfordJob=tonight.jobs.find(j=>/Pittsboro|Sanford/.test(j.address)),fayJob=tonight.jobs.find(j=>/Raeford|Fayetteville/.test(j.address));
    return {ph:[...document.querySelectorAll('#step3 .mem')].filter(e=>/Temp worker/.test(e.innerText)).length,txt:scheduleText(),csv:scheduleCSV().split('\n').filter(l=>/"Temp"/.test(l)).length,
      near1:agencyFor(sanfordJob).a.id,near2:agencyFor(fayJob).a.id,asg:Object.values(tonight.assign).flat().every(id=>wById(id)),leads:tonight.jobs.every(j=>trucksFor(j,tonight.assign[j.id]).trucks.every(t=>!t.lead||t.lead.lead)),hist:snapshotJobs().reduce((a,j)=>a+(j.temps?j.temps.n:0),0)}});
  ok(r.ph===3&&r.csv===3&&/TEMP WORKERS NEEDED — 3/.test(r.txt),'setting on: 3 Temp worker placeholders on crews, schedule and CSV',r);
  ok(r.near1==="a2"&&r.near2==="a1",'closest agency is suggested for each job',r);
  ok(r.asg===true&&r.leads&&r.hist===3,'temps never enter the real crews; History records them',r);
  r=await p.evaluate(()=>{roster.settings.agencies=[];render();return {ph:document.querySelectorAll('#step3 .mem').length,warn:[...document.querySelectorAll('#step3 .warn')].map(e=>e.innerText).join('|')}});
  ok(/Add a temp agency/.test(r.warn),'setting on with no agency: asks to add one',r.warn);
  const bak2=await p.evaluate(()=>{roster.settings.agencies=[{id:"a1",name:"Labor Plus",phone:"910",address:"x",lat:35,lng:-79}];return rosterBackup()});
  const p4=await open();await closeModalIfAny(p4);await p4.evaluate(t=>{restoreRoster(t)},bak2);await p4.waitForTimeout(300);
  ok(await p4.evaluate(()=>S().tempAgency===true&&S().agencies.length===1&&S().agencies[0].name==="Labor Plus"),'temp agencies come back with a backup');
  ok(p.errs.length+p4.errs.length===0,'no script errors (temp agency)',[p.errs,p4.errs]);

  // ---------- 16. fixes from the Nov 16 review ----------
  p=await open();await closeModalIfAny(p);
  // a lead past their mile limit never ends up driving (normal settings, short-handed 2-truck job)
  r=await p.evaluate(()=>{
    roster.settings={...DEFAULT_SETTINGS,maxLeadMiles:30,agencies:[]};
    roster.workers=[{id:"near",name:"Near Lead",lat:35.05,lng:-78.90,lead:true,active:true},{id:"far",name:"Far Lead",lat:35.95,lng:-79.90,lead:true,active:true},{id:"h1",name:"Helper One",lat:35.06,lng:-78.92,active:true}];
    roster.conflicts=[];roster.prefers=[];
    tonight={jobs:[{id:"j1",name:"Two Truck Job",time:"7:00a",lat:35.00,lng:-78.95,crew:3,trucks:2,requested:[],avoid:[],on:true}],assign:null,locks:{},off:[],drivers:{}};normalize();
    solveInner();const j=tonight.jobs[0];const auto=trucksFor(j,tonight.assign.j1).trucks.map(t=>t.lead&&t.lead.id);
    tonight.assign.j1=["near","h1","far"];tonight.locks.far="j1";solveInner();const byHand=trucksFor(j,tonight.assign.j1).trucks.map(t=>t.lead&&t.lead.id);
    // the "+ Add / move" menu marks past-limit leads by miles, not minutes
    roster.settings.maxLeadMiles=40;roster.workers.push({id:"mid",name:"Mid Lead",lat:35.42,lng:-78.95,lead:true,active:true});tonight.locks={};tonight.assign={j1:["near","h1"]};render();
    const opt=[...document.querySelectorAll('select[data-act=assignTo] option')].map(o=>o.textContent);
    return {auto,byHand,mid:opt.find(t=>/Mid Lead/.test(t)),far:opt.find(t=>/Far Lead/.test(t)),midMi:Math.round(travel(wById("mid"),j).mi)}});
  ok(r.auto.includes("near")&&!r.auto.includes("far"),'a lead past their mile limit is not given the second truck',r.auto);
  ok(r.byHand.includes("far"),'a lead locked to the job by hand may still drive past the limit',r.byHand);
  ok(r.midMi<40&&!/past/.test(r.mid)&&/past 40-mi limit/.test(r.far),'Add / move menu: “past limit” goes by miles',r);
  r=await p.evaluate(()=>{let over=0;const rnd=Math.random;
    for(let d=0;d<120;d++){const n=12+Math.floor(rnd()*20);
      roster.workers=[...Array(n)].map((_,i)=>({id:"w"+i,name:"W"+i,lat:35+rnd(),lng:-79.5+rnd(),lead:rnd()<0.4,active:true,maxMiles:rnd()<0.3?25:0}));roster.settings.maxLeadMiles=40;roster.settings.extraTruck=true;roster.settings.leadsAsHelpers=true;
      tonight.jobs=[...Array(3+Math.floor(rnd()*6))].map((_,i)=>({id:"j"+i,name:"Job"+i,time:"7:00a",lat:35+rnd(),lng:-79.5+rnd(),crew:1+Math.floor(rnd()*4),trucks:1+Math.floor(rnd()*2),requested:[],avoid:[],on:true}));
      tonight.off=[];tonight.locks={};tonight.drivers={};tonight.assign=null;solveInner();
      for(const j of tonight.jobs)for(const t of trucksFor(j,tonight.assign[j.id]).trucks)if(t.lead){const L=leadLimit(t.lead);if(L&&travel(t.lead,j).mi>L)over++}}
    return over});
  ok(r===0,'extra truck on: no lead drives past their limit on 120 random days',r);
  // rebuild keeps people where they are
  await p.evaluate(()=>{roster.settings={...DEFAULT_SETTINGS,agencies:[]};loadSample()});
  r=await p.evaluate(()=>{tonight.assign=null;solveInner();const sig=()=>tonight.jobs.map(j=>(tonight.assign[j.id]||[]).slice().sort().join(',')).join('|');const a=sig();let same=true;for(let i=0;i<8;i++){solveInner();if(sig()!==a)same=false}return same});
  ok(r,'Rebuild with nothing changed leaves every crew as it was');
  // a form keeps what was typed when the screen is redrawn in the background
  await p.evaluate(()=>{tonight.assign=null;tab="tonight";render()});
  await p.click('[data-act=addJob]');await p.fill('#jfName','Smith mowing');await p.fill('#jfAddr','412 Oak St, Raeford, NC');await p.locator('#jfReq .chip').first().click();
  r=await p.evaluate(()=>{document.querySelector('#jfAddr').focus();render();return {name:document.querySelector('#jfName').value,addr:document.querySelector('#jfAddr').value,chip:!document.querySelector('#jfReq .chip').classList.contains('off'),focus:document.activeElement.id}});
  ok(r.name==='Smith mowing'&&r.addr==='412 Oak St, Raeford, NC'&&r.chip&&r.focus==='jfAddr','Add a job keeps typed text, requested people and the cursor through a redraw',r);
  await p.click('[data-tab=workers]');
  ok(await p.locator('.modal',{hasText:"haven't saved"}).count()===1,'switching tabs with a half-filled job asks first');
  await p.keyboard.press('Escape');
  ok(await p.locator('.modalbg').count()===0&&await p.inputValue('#jfName')==='Smith mowing','Esc closes the pop-up and the form is still there');
  await p.click('[data-act=cancelJob]');
  // More menu stays on a phone screen
  await p.locator('#step1 details.more summary').click();await p.waitForTimeout(80);
  r=await p.evaluate(()=>{const m=document.querySelector('#step1 details.more .menu').getBoundingClientRect();return {left:Math.round(m.left),right:Math.round(m.right),w:document.documentElement.clientWidth}});
  ok(r.left>=0&&r.right<=r.w,'More menu in step 1 fits on a phone screen',r);
  await p.locator('h1').click();
  // truck counts refresh before crews are built
  await p.locator('[data-act=jobTrucks]').first().fill('4');await p.locator('[data-act=jobTrucks]').first().dispatchEvent('change');await p.waitForTimeout(60);
  ok(/for 10 trucks/.test(await p.locator('#step2').innerText()),'changing Trucks before building updates the step 2 counts');
  // Clear crews asks; taking someone off a crew can be undone
  await p.click('#step3 [data-act=solve]');await p.waitForSelector('.stats');
  const offId=await p.locator('[data-act=unassign]').first().getAttribute('data-w');
  await p.locator('[data-act=unassign]').first().click();
  ok(!(await p.evaluate(id=>assignedIds().has(id),offId)),'× takes the person off the crew');
  await p.locator('.toast button',{hasText:'Undo'}).last().click();
  ok(await p.evaluate(id=>assignedIds().has(id),offId),'Undo puts the person back on the crew');
  await p.locator('#step3 details.more summary').click();await p.locator('[data-act=clearAsg]').click();
  ok(await p.locator('.modal',{hasText:'Clear the crews'}).count()===1&&await p.evaluate(()=>!!tonight.assign),'Clear crews asks before clearing');
  await p.locator('.modal [data-r=c]').click();
  // ids from a file are cleaned; a crafted file cannot run script
  r=await p.evaluate(async()=>{window.__x=0;const pack=JSON.stringify({jobs:[{id:'a"><img src=x onerror="window.__x=1">',name:"Job",lat:35,lng:-79,crew:2,trucks:1}],off:[],locks:{}});
    const pr=loadPackJobs(pack,"","t.json");await new Promise(r=>setTimeout(r,50));document.querySelector('.modal [data-r=o]')?.click();await pr;await new Promise(r=>setTimeout(r,200));
    const b=readBackup(JSON.stringify({roster:{workers:[{id:'x"><b>',name:"A"},{id:"ok_1",name:"B"}],conflicts:[['x"><b>',"ok_1"]]}}));
    return {ran:window.__x,jobId:tonight.jobs[0].id,ids:b.workers.map(w=>w.id),pair:b.conflicts[0]}});
  ok(r.ran===0&&/^[\w-]+$/.test(r.jobId)&&r.ids.every(i=>/^[\w-]+$/.test(i))&&r.pair[0]===r.ids[0],'ids read from a file are cleaned up',r);
  // History: two jobs with the same name and time keep their own close-out
  r=await p.evaluate(async()=>{loadSample();tonight.jobs=tonight.jobs.slice(0,2);tonight.jobs.forEach(j=>{j.title="";j.name="Smith";j.time="7:00a"});tonight.day=dayKey(new Date());tonight.assign=null;solve();await saveDayToHistory(true);
    const d=scheduleDay();await histEdit(d,c=>{c.jobs[0].status="done";c.jobs[1].status="rain"});await saveDayToHistory(true);return HIST.get(d).jobs.map(j=>j.status+(j.dropped?" dropped":""))});
  ok(JSON.stringify(r)==='["done","rain"]','two jobs with the same name and time keep their own History status',r);
  // deleting a worker tidies up, and same first names get a last initial on the schedule
  r=await p.evaluate(()=>{loadSample();const j=tonight.jobs[0];const w=roster.workers.find(x=>!x.lead);j.avoid=[w.id];tonight.off=[w.id];
    roster.workers=roster.workers.filter(x=>x.id!==w.id);tonight.off=tonight.off.filter(x=>x!==w.id);j.avoid=[];   // what Delete does is checked through the button below
    const L=roster.workers.find(x=>x.lead),H=roster.workers.find(x=>!x.lead);L.name="Mike Stone";H.name="Mike Turner";tonight.jobs=[j];j.trucks=1;j.crew=2;tonight.assign={[j.id]:[L.id,H.id]};
    return scheduleText()});
  ok(/Mike S\.:/.test(r)&&/Mike T\.:/.test(r),'same first name on one job: the schedule adds the last initial',r.slice(0,300));
  await p.evaluate(()=>{loadSample();const w=roster.workers.find(x=>!x.lead);tonight.jobs[0].avoid=[w.id];tonight.off=[w.id];tab="workers";editingWorker=w.id;render()});
  await p.click('[data-act=delWorker]');await p.click('.modal [data-r=o]');await p.waitForTimeout(100);
  r=await p.evaluate(()=>({off:tonight.off.length,avoid:tonight.jobs[0].avoid.length}));
  ok(r.off===0&&r.avoid===0,'deleting a worker also clears them from the off and don\'t-send lists',r);
  ok(p.errs.length===0,'no script errors (review fixes)',p.errs);

  // ---------- 17. 2026.11.16-b: keep off this job, built-in unzip, share sheet ----------
  r=await p.evaluate(()=>({zip:typeof JSZip,ext:[...document.scripts].filter(s=>s.src).length}));
  ok(r.zip==="function"&&r.ext===0,'unzip tool is built in and no outside scripts are loaded',r);
  r=await p.evaluate(async()=>{const z=new JSZip();z.file("a.txt","hello");const b=await z.generateAsync({type:"blob"});const y=await JSZip.loadAsync(b);return await y.file("a.txt").async("string")});
  ok(r==="hello",'built-in unzip tool makes and reads a zip with no internet',r);
  await p.evaluate(()=>{loadSample();tonight.assign=null;tonight.locks={};solve();tab="tonight";render();document.querySelectorAll('.toast').forEach(t=>t.remove())});
  const un=await p.evaluate(()=>{const b=document.querySelector('#step3 [data-act=unassign]');return {w:b.dataset.w,j:b.dataset.j}});
  await p.locator(`#step3 [data-act=unassign][data-w="${un.w}"]`).click();
  r=await p.evaluate(()=>[...document.querySelectorAll('.toast button')].map(b=>b.textContent));
  ok(r.includes("Undo")&&r.includes("Keep off this job"),'taking someone off offers Undo and Keep off this job',r);
  await p.locator('.toast button',{hasText:'Keep off this job'}).click();
  r=await p.evaluate(({w,j})=>{const out={avoid:jById(j).avoid.includes(w),back:[]};for(let i=0;i<6;i++){solveInner();out.back.push(tonight.assign[j].includes(w))}render();return out},un);
  ok(r.avoid&&r.back.every(x=>!x),'Keep off this job: six rebuilds never put the person back on that job',r);
  await p.evaluate(()=>{for(let e=document.querySelector('[data-act=rmAvoid]');e;e=e.parentElement)if(e.tagName==='DETAILS')e.open=true});
  r=await p.locator(`#step3 [data-act=rmAvoid][data-w="${un.w}"]`).count();
  ok(r===1,'the Don\'t-send name has a × to allow them again',r);
  await p.locator(`#step3 [data-act=rmAvoid][data-w="${un.w}"]`).click();
  r=await p.evaluate(({w,j})=>jById(j).avoid.includes(w),un);
  ok(r===false,'× on a Don\'t-send name allows the person on the job again',r);
  // share sheet: phone shares, cancelled share is not a backup, computer downloads
  const pS=await open({hasTouch:true,isMobile:true});
  r=await pS.evaluate(async()=>{loadSample();window.__sh=[];navigator.canShare=d=>!!(d&&d.files&&d.files.length);navigator.share=async d=>{window.__sh.push(d.files[0].name+"|"+d.files[0].type+"|"+d.files[0].size)};
    const coarse=matchMedia("(pointer:coarse)").matches;localStorage.removeItem("crew_backup");tab="settings";render();return {coarse}});
  await pS.click('[data-act=saveRoster]');await pS.waitForTimeout(150);
  r=Object.assign(r,await pS.evaluate(()=>({sh:window.__sh,at:!!backupInfo().at})));
  ok(r.coarse&&r.sh.length===1&&/^crew-roster-.*\.json\|application\/json\|\d+$/.test(r.sh[0])&&+r.sh[0].split("|")[2]>100&&r.at,'on a phone, Save backup file opens the Share sheet with the backup',r);
  r=await pS.evaluate(async()=>{const before=backupInfo().at;navigator.share=async()=>{const e=new Error("x");e.name="AbortError";throw e};return {r:await download("crew-roster-x.json","{}",{share:true}),same:backupInfo().at===before}});
  ok(r.r===false,'closing the Share sheet is reported as not saved',r);
  r=await pS.evaluate(async()=>{navigator.canShare=()=>false;let clicked=0;const oc=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){clicked++};const x=await download("crew-roster-x.json","{}",{share:true});HTMLAnchorElement.prototype.click=oc;return {x,clicked}});
  ok(r.x!==false&&r.clicked===1,'a phone that can\'t share files falls back to a normal download',r);
  r=await p.evaluate(async()=>{let shared=0,clicked=0;navigator.canShare=()=>true;navigator.share=async()=>{shared++};const oc=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){clicked++};await download("crew-roster-x.json","{}",{share:true});HTMLAnchorElement.prototype.click=oc;return {shared,clicked,coarse:matchMedia("(pointer:coarse)").matches}});
  ok(r.shared===0&&r.clicked===1,'on a computer the backup still downloads',r);
  ok(p.errs.length+pS.errs.length===0,'no script errors (16-b)',[p.errs,pS.errs]);await pS.context().close();

  // ---------- 13c. backup and support pack carry every setting, never an API key (Nov 17-b) ----------
  // Fails when a new localStorage key, setting or Settings field is added without deciding where it goes in
  // the backup / support pack (STORE in index.html, or the SETTINGS_FIELDS map below).
  {
    const fs=require('fs');const src=fs.readFileSync(path.resolve(__dirname,'..','index.html'),'utf8');
    const used=[...new Set(src.match(/crew_[a-z_]+/g))].filter(k=>k!=='crew_t'&&k!=='crew_');
    const pS=await open();await closeModalIfAny(pS);
    const store=await pS.evaluate(()=>STORE);
    ok(used.every(k=>store[k]),'every localStorage key the app uses is listed in STORE (backup/pack decision made)',used.filter(k=>!store[k]));
    // every field on the Settings tab is a scheduling setting (roster.settings) or a known device setting
    const SETTINGS_FIELDS={aiModel:'crew_ai.model',aiAuto:'crew_ai.autoNotes',jtOn:'crew_jobtext.on',jtEngine:'crew_jobtext.engine',jtModel:'crew_jobtext.geminiModel',routeKey:'KEY',aiKey:'KEY',jtKey:'KEY',gKey:'KEY',g_geo:'crew_google.geo',g_routes:'crew_google.routes',g_cap:'crew_google.cap'};
    r=await pS.evaluate(()=>{loadSample();roster.settings.tempAgency=true;roster.settings.agencies=[{id:"ag1",name:"Labor Co",address:"1 Main St",phone:"910",note:"n",lat:35,lng:-79,geoLabel:""}];save("roster");tab="settings";render();
      document.querySelectorAll('details').forEach(d=>d.open=true);
      return [...document.querySelectorAll('#app input,#app select,#app textarea')].map(e=>({id:e.id,set:e.dataset.set||'',agf:e.dataset.agf||'',type:e.type}))});
    const unknown=r.filter(f=>f.set?false:f.agf?false:!SETTINGS_FIELDS[f.id]);
    ok(!unknown.length,'every Settings field is saved somewhere the backup includes (add new ones to SETTINGS_FIELDS)',unknown);
    const dflt=await pS.evaluate(()=>Object.keys(DEFAULT_SETTINGS));
    ok(r.filter(f=>f.set).every(f=>dflt.includes(f.set)),'every Scheduling-rules field has a default in DEFAULT_SETTINGS',r.filter(f=>f.set&&!dflt.includes(f.set)));
    // set every setting to a non-default value, fill every device setting (plus a made-up future field), then back up
    const bk=await pS.evaluate(async()=>{
      for(const [k,v] of Object.entries(DEFAULT_SETTINGS))roster.settings[k]=typeof v==="boolean"?!v:typeof v==="number"?v+3:v;
      save("roster");
      lsSet("crew_ai",{key:"SECRETAI",model:"claude-haiku-5-5",autoNotes:true,futureOption:"x1"});
      lsSet("crew_route",{key:"SECRETORS",futureOption:"x2"});
      lsSet("crew_jobtext",{on:true,engine:"gemini",geminiKey:"SECRETGEM",geminiModel:"gemini-x",futureOption:"x3"});
      RC["35,-79>35.1,-79.1"]=[12,9];rcSave();RG["35,-79>35.1,-79.1"]={pts:[[35,-79]],min:12,mi:9};rcSave();
      placeSave("412 Oak St, Raeford, NC",35,-79,"x");
      tonight.day=dayKey(new Date());solve();await saveDayToHistory(true);
      await histPut({date:"2025-01-02",jobs:[]});   // an old day: the pack must not drop it
      const text=rosterBackup();
      let packed=null;const realDl=download;download=async(name,blob)=>{packed={name,blob}};await supportPack();download=realDl;
      const zip=await JSZip.loadAsync(packed.blob);const files={};for(const f of Object.values(zip.files))if(!f.dir)files[f.name.split("/").pop()]=await f.async("string");
      const ls=Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith("crew_")).map(k=>[k,localStorage.getItem(k)]));
      return {text,files,ls,settings:roster.settings,jobs:tonight.jobs.length,own:PACK_OWN_FILE,histDays:HIST.size}});
    const all=bk.text+Object.values(bk.files).join('');
    ok(!/SECRET(AI|ORS|GEM)/.test(all),'no API key in the backup or the support pack');
    const B=JSON.parse(bk.text);
    ok(JSON.stringify(B.roster.settings)===JSON.stringify(bk.settings),'backup has every scheduling setting and tick box as set');
    ok(B.device.crew_ai&&B.device.crew_ai.model==='claude-haiku-5-5'&&B.device.crew_ai.autoNotes===true&&B.device.crew_ai.futureOption==='x1','backup has AI assistant options (and any new field there)',B.device);
    ok(B.device.crew_jobtext&&B.device.crew_jobtext.on===true&&B.device.crew_jobtext.engine==='gemini'&&B.device.crew_jobtext.geminiModel==='gemini-x'&&B.device.crew_jobtext.futureOption==='x3','backup has plain-English job options',B.device);
    ok(B.device.crew_route&&B.device.crew_route.futureOption==='x2'&&!('key' in B.device.crew_route),'backup has road-time options without the key',B.device);
    ok(B.roadTimes&&B.roadTimes["35,-79>35.1,-79.1"],'backup has saved road drive times');
    ok(B.today&&B.today.jobs.length===bk.jobs&&B.today.assign,'backup has the day being scheduled with its crews');
    ok(B.history.days.length===bk.histDays&&Object.keys(B.places).length===1,'backup has all History and saved spots');
    // every STORE key that belongs in a backup is in it
    const part={roster:'roster',today:'today',places:'places',history:'history',roadTimes:'roadTimes'};
    const missing=Object.entries(store).filter(([k,d])=>d.backup&&(d.backup==='device'?false:!B[part[d.backup]]));
    ok(!missing.length,'every STORE backup part is in the backup file',missing);
    // support pack: every crew_ key in this browser is in it (own file or device-storage.json)
    const dev=JSON.parse(bk.files['device-storage.json']);
    const notPacked=Object.keys(bk.ls).filter(k=>!bk.own.includes(k)&&!(k in dev));
    ok(!notPacked.length,'support pack has every crew_ key from this browser',notPacked);
    ok(dev.crew_ai&&dev.crew_ai.autoNotes===true&&dev.crew_ai.keySet===true&&dev.crew_jobtext.geminiKeySet===true,'support pack says which keys are set, without the keys',dev);
    ok(JSON.parse(bk.files['history.json']).length===bk.histDays&&JSON.parse(bk.files['history.json']).some(d=>d.date==='2025-01-02'),'support pack has all of History, not just 60 days');
    ok(JSON.parse(bk.files['road-times.json']).times["35,-79>35.1,-79.1"]&&Object.keys(JSON.parse(bk.files['saved-spots.json'])).length===1,'support pack has road times and saved spots');
    // restore on a new device: settings, device options and road times come back, keys stay this device's own
    const pN=await open();await closeModalIfAny(pN);
    await pN.evaluate(()=>lsSet("crew_ai",{key:"MYOWNKEY"}));
    pN.evaluate(t=>restoreRoster(t),bk.text);
    await pN.locator('.modalbg [data-r=o]',{hasText:'Load jobs'}).click();await pN.waitForTimeout(300);
    r=await pN.evaluate(()=>({settings:roster.settings,ai:lsGet("crew_ai"),jt:lsGet("crew_jobtext"),rc:RC["35,-79>35.1,-79.1"],jobs:tonight.jobs.length,hist:HIST.size}));
    ok(JSON.stringify(r.settings)===JSON.stringify(bk.settings),'restore brings back every scheduling setting and tick box',r.settings);
    ok(r.ai.key==='MYOWNKEY'&&r.ai.model==='claude-haiku-5-5'&&r.ai.autoNotes===true,'restore brings back AI options and keeps this device\'s key',r.ai);
    ok(r.jt.on===true&&r.jt.engine==='gemini'&&!r.jt.geminiKey,'restore brings back plain-English options, no key',r.jt);
    ok(r.rc&&r.rc[0]===12,'restore brings back saved road drive times');
    ok(r.jobs===bk.jobs&&r.hist===bk.histDays,'restore offers and loads the day\'s jobs, and all History',r);
    ok(pS.errs.length+pN.errs.length===0,'no script errors (backup/pack completeness)',[pS.errs,pN.errs]);
    await pS.context().close();await pN.context().close();
  }

  // ---------- 13b. road time errors say the real reason (Nov 17) ----------
  // ORS refusals (bad key, limit) arrive without CORS headers, so the browser's fetch fails (simulated by aborting the POST)
  // while the server is reachable (the no-cors probe gets an answer). The app must not call that "can't reach".
  const pR=await open();
  await pR.route(/heigit\.org|openrouteservice\.org/,r=>r.request().method()==='GET'?r.fulfill({status:403,body:'{"error":"Access to this API has been disallowed"}'}):r.abort('failed'));
  r=await pR.evaluate(async()=>{routeSetCfg({key:"bogus"});try{await ors("/v2/matrix/driving-car",{locations:[[0,0],[1,1]]});return "no error"}catch(e){return {code:e.message,text:routeErrText(e)}}});
  ok(r.code==='refused'&&/key/.test(r.text)&&/Settings → Road drive times/.test(r.text)&&!/Claude page/.test(r.text),'a refused road-time request says to check the key, not "use the website"',r);
  await pR.unroute(/heigit\.org|openrouteservice\.org/);
  r=await pR.evaluate(async()=>{try{await ors("/v2/matrix/driving-car",{locations:[[0,0],[1,1]]});return "no error"}catch(e){return {code:e.message,text:routeErrText(e)}}});
  ok(r.code==='unreachable'&&!/Claude page/.test(r.text),'a truly unreachable server says so',r);
  await pR.route(/heigit\.org|openrouteservice\.org/,r=>r.fulfill({status:200,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},contentType:'application/json',body:'{"durations":[[600]],"distances":[[9]]}'}));
  r=await pR.evaluate(async()=>{try{const j=await ors("/v2/matrix/driving-car",{locations:[[0,0],[1,1]]});return j.durations[0][0]}catch(e){return e.message}});
  ok(r===600,'a working key still gets road times',r);
  // Dec 19: api.openrouteservice.org was shut down (Nov 2026); routing and lookups must go to api.heigit.org
  await pR.unroute(/heigit\.org|openrouteservice\.org/);
  {const urls=[];await pR.route(/heigit\.org|openrouteservice\.org/,r=>{urls.push(r.request().url());r.fulfill({status:200,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},contentType:'application/json',body:'{"durations":[[600]],"distances":[[9]],"features":[]}'})});
   await pR.evaluate(async()=>{try{await ors("/v2/matrix/driving-car",{locations:[[0,0],[1,1]]})}catch(e){}try{await orsGeo("1 Main St, Raeford, NC")}catch(e){}});
   ok(urls.length>=2&&urls.every(u=>u.startsWith('https://api.heigit.org/'))&&urls.some(u=>u.startsWith('https://api.heigit.org/openrouteservice/v2/matrix/driving-car'))&&urls.some(u=>u.startsWith('https://api.heigit.org/pelias/v1/search?')),'OpenRouteService requests go to api.heigit.org (old address shut down Nov 2026)',urls);
   await pR.unroute(/heigit\.org|openrouteservice\.org/);
   await pR.route(/heigit\.org/,r=>r.fulfill({status:403,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},contentType:'application/json',body:'{"error": "Access to this API has been disallowed"}'}));
   const bk=await pR.evaluate(async()=>{try{await ors("/v2/matrix/driving-car",{locations:[[0,0],[1,1]]});return "no error"}catch(e){return e.message}});
   ok(bk==='badkey','a wrong key on api.heigit.org (403 "Access to this API has been disallowed", with CORS headers) is called a wrong key, not the daily limit',bk);
   await pR.unroute(/heigit\.org|openrouteservice\.org/);}
  await pR.route(/heigit\.org|openrouteservice\.org/,r=>r.fulfill({status:200,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},contentType:'application/json',body:'{"durations":[[600]],"distances":[[9]]}'}));
  r=await pR.evaluate(()=>{window.claude={use:async()=>null};return orsWhyFailed()});
  ok(r==='blocked','on the shared Claude page the reason is "blocked"',r);
  r=await pR.evaluate(()=>{delete window.claude;loadSample();solve();routeLastErr=routeErrText(new Error("refused"));render();return !!document.querySelector('#step3 .warn [data-act=goRoute]')});
  ok(r,'the road-time warning on Today links to Settings → Road drive times',r);
  ok(pR.errs.length===0,'no script errors (17-a)',pR.errs);await pR.context().close();

  // ---------- 18. paste from Google Calendar (Schedule view + event details), review before loading (Nov 28) ----------
  {
    const pC=await open();await closeModalIfAny(pC);
    const MON=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'],WD=['SUN','MON','TUE','WED','THU','FRI','SAT'];
    const d1=plus(1),d2=plus(2),d4=plus(4);
    const head=d=>`${d.getDate()}\n${MON[d.getMonth()]}, ${WD[d.getDay()]}`;
    const long=d=>d.toLocaleDateString('en-US',{month:'long',day:'numeric'});
    const T1='630a-Pine Electric/Sam Rivers-Carthage, NC, Moore Co. (3F)';
    const txt=`Schedule\n${head(d1)}\nAll day\n${T1}\n7am – 5pm\n7a-NCDOT Div. 8/Pat Morgan #2-Raeford, NC, Hoke Co.\n7a-Duke Energy/Dale Turner-Sanford, NC, Lee Co.\n${head(d2)}\nAll day\n${T1}\n7a-Cape Paving/Kim Harper-Fayetteville, NC, Cumberland Co.\n\n${T1}\n${long(d1)} – ${long(d4)}, ${d4.getFullYear()}\n\nMeeting/Working @ 100 Pine Ridge Rd., Carthage, NC\n\nWO# 50000123-1\nOn-Site Contact: Sam Rivers (910) 555-0142\nCalled in by: Joe Banks (910) 555-0143\nBill to Duke\n\nPSG Fayetteville Job Calendar\nCreated by: someone@example.com`;
    r=await pC.evaluate(t=>parseCalPaste(t).jobs.map(j=>({day:j.day,time:j.time,name:j.name,addr:j.address,crew:j.crew,multi:j.multi,wo:j.wo,desc:j.desc})),txt);
    const lee=r.filter(j=>/Pine Electric/.test(j.name));
    ok(lee.length===4&&lee[0].day===key(d1)&&lee[3].day===key(d4)&&lee[1].multi==='day 2 of 4','multi-day job from the details date range is on every day',lee.map(j=>[j.day,j.multi]));
    ok(lee[0].time==='6:30a'&&lee[0].crew===3&&/^100 Pine Ridge Rd/.test(lee[0].addr),'title time, (3F) = 3 per truck, street address from Meeting/Working @',lee[0]);
    ok(lee[0].wo==='WO# 50000123-1'&&/On-Site Contact: Sam Rivers/.test(lee[0].desc)&&/Bill to Duke/.test(lee[0].desc)&&!/Job Calendar|Created by/.test(lee[0].desc),'WO#, contacts and Bill to go in the notes; calendar name and creator left out',lee[0].desc);
    ok(r.filter(j=>j.day===key(d1)).length===3&&r.filter(j=>j.day===key(d2)).length===2,'date headings put each job on its day',r.map(j=>[j.day,j.name]));
    ok(r.find(j=>/Duke Energy/.test(j.name)).addr==='Sanford, NC, Lee Co.','job with no details uses the town and county from the title');
    r=await pC.evaluate(()=>countsFrom('7a-X/Y-Town, NC (4F)').per);
    ok(r===4,'(4F) in a title means 4 per truck',r);
    // the whole flow: paste → pick the day → review (untick one, fix a time) → load
    await pC.click('[data-act=togglePaste]');await pC.fill('#pasteTxt',txt);await pC.click('[data-act=pasteJobs]');
    await pC.waitForSelector('#pkDay');await pC.selectOption('#pkDay',key(d1));await pC.click('.modalbg [data-r=o]');
    await pC.waitForSelector('.pvRow');
    r=await pC.evaluate(()=>[...document.querySelectorAll('.pvRow')].map(e=>e.innerText));
    ok(r.length===3&&/WO# 50000123-1/.test(r[0])&&/day 1 of 4/.test(r[0]),'review list shows each job with WO# and day n of m',r);
    ok(await pC.evaluate(()=>tonight.jobs.length)===0,'nothing is saved before Load');
    await pC.locator('.pvRow').nth(2).locator('.pvOn').uncheck();
    await pC.locator('.pvRow').nth(1).locator('.pvTime').fill('615a');
    ok(/Load 2 jobs/.test(await pC.locator('.modalbg [data-r=o]').innerText()),'Load button counts the ticked jobs');
    await pC.click('.modalbg [data-r=o]');
    await pC.waitForFunction(()=>tonight.jobs.length>0);
    r=await pC.evaluate(()=>({jobs:tonight.jobs.map(j=>({n:j.name,t:j.time,c:j.crew,a:j.address,d:j.desc})),day:tonight.day,box:$("#pasteTxt")?.value||"",last:lsGet("crew_lastimport")}));
    ok(r.jobs.length===2&&r.jobs[1].t==='6:15a'&&r.jobs[0].c===3&&/Pine Ridge/.test(r.jobs[0].a)&&/WO#/.test(r.jobs[0].d),'loaded jobs keep the fixes, crew size, address and notes',r.jobs);
    ok(r.day===key(d1)&&!r.box,'the day being scheduled follows the pasted day; the paste box is emptied',r.day);
    ok(r.last&&r.last.kind==='calpaste'&&/Pine Ridge/.test(r.last.raw),'the pasted text is kept for support packs');
    // Cancel on the review keeps the text and loads nothing
    await pC.evaluate(()=>{tonight.jobs=[];save("tonight");render()});
    await pC.click('[data-act=togglePaste]');await pC.fill('#pasteTxt','7a-Pine Electric/Chris Ward-Raeford, NC, Hoke County');await pC.click('[data-act=pasteJobs]');
    await pC.waitForSelector('.pvRow');await pC.click('.modalbg [data-r=c]');
    ok(await pC.evaluate(()=>tonight.jobs.length)===0&&(await pC.inputValue('#pasteTxt')).length>0,'Cancel on the review loads nothing and keeps the pasted text');
    // CSV rows with a header still load the old way
    await pC.fill('#pasteTxt','Name, Address, Crew\nJob A, 1 Main St Raeford NC, 3');await pC.click('[data-act=pasteJobs]');
    await pC.waitForFunction(()=>tonight.jobs.length>0);
    ok(await pC.evaluate(()=>tonight.jobs[0].name==='Job A'&&tonight.jobs[0].crew===3),'CSV rows still load');
    // formats from the Nov 28 screenshot: Google's "(Day 2/5)", "(3F/AB)", Meeting @ yard + Working: Various Locations, PO
    const sv=`${head(d1)}\n7a-NCDOT Div. 8/Clay Jordan Crew #1- Laurinburg, NC, Scotland Co. (3F) (Day 2/5)\n8a-Cape Paving/Kurt Dawson- Fayetteville, NC, Cumberland Co. (3F/AB) (Day 1/4)\n\n7a-NCDOT Div. 8/Clay Jordan Crew #1- Laurinburg, NC, Scotland Co. (3F)\n${long(d1)} – ${long(plus(4))}, ${plus(4).getFullYear()}\nMeeting @ County Maintenance Yard, 200 Depot St, Laurinburg, NC\nWorking: Various Locations\nPO 3600000001\nContact on Site: Clay Jordan 910-555-0144`;
    r=await pC.evaluate(t=>parseCalPaste(t).jobs.map(j=>({day:j.day,name:j.name,addr:j.address,crew:j.crew,multi:j.multi,wo:j.wo,desc:j.desc})),sv);
    const cj=r.filter(j=>/Clay/.test(j.name)),kc=r.filter(j=>/Kurt/.test(j.name));
    ok(cj.length>=4&&cj[0].addr==='200 Depot St, Laurinburg, NC'&&cj[0].wo==='PO 3600000001'&&/Working: Various Locations/.test(cj[0].desc),'Meeting @ yard gives the street address; Various Locations is a note; PO is picked up',cj[0]);
    ok(cj.some(j=>j.day===key(d1)&&/of 4|of 5/.test(j.multi))&&!/Day 2/.test(cj[0].name),'(Day 2/5) is read and the Schedule line merges with its details',cj.map(j=>[j.day,j.multi,j.name]));
    ok(kc.length===4&&kc[0].day===key(d1)&&kc[0].crew===3&&kc[3].multi==='day 4 of 4','(3F/AB) = 3 per truck; (Day 1/4) puts the job on 4 days',kc.map(j=>[j.day,j.multi,j.crew]));
    // the Copy jobs page (tools/copy-jobs.gs): its text loads with dates, details and multi-day spans
    {
      const src=require('fs').readFileSync(path.resolve(__dirname,'..','tools','copy-jobs.gs'),'utf8');const m={};new Function('m',src+';m.formatJobs=formatJobs')(m);
      const fmt=(d,tz,pat)=>pat==='h:mma'?d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}).replace(' ',''):d.toLocaleDateString('en-US',{weekday:'short'})+' '+d.toLocaleDateString('en-US',{month:'short'})+' '+d.getDate()+', '+d.getFullYear();
      const at=(d,h,mi)=>new Date(d.getFullYear(),d.getMonth(),d.getDate(),h,mi||0);
      const gs=m.formatJobs([
        {title:'7a-NCDOT Div. 8/Clay Jordan Crew #2- Laurinburg, NC, Scotland Co. (3F)',start:at(d1,0),end:at(plus(4),0),allDay:true,description:'Meeting @ County Maintenance Yard, 200 Depot St, Laurinburg, NC<br><br>Working: Various Locations<br>PO 3600000001',location:''},
        {title:'***Fayetteville Schedule***',start:at(d1,0),end:at(d1,0),allDay:true,description:'',location:''},
        {title:'Holiday party',start:at(d1,0),end:at(d1,0),allDay:true,description:'',location:''},
        {title:'7a-Duke Energy/Dale Turner-Sanford, NC, Lee Co.',start:at(d2,7),end:at(d2,15),allDay:false,description:'',location:'1 Main St, Sanford, NC'}],'x',fmt,fmt(d2,'x','EEE MMM d, yyyy'));
      r=await pC.evaluate(t=>parseCalPaste(t).jobs.map(j=>({day:j.day,name:j.name,addr:j.address,multi:j.multi,time:j.time})),gs);
      const cw=r.filter(j=>/Clay/.test(j.name)),du=r.find(j=>/Duke/.test(j.name));
      ok(cw.length===4&&cw[0].day===key(d1)&&cw[3].multi==='day 4 of 4'&&/^200 Depot St/.test(cw[0].addr),'Copy jobs page text: multi-day job on every day with its street address',cw);
      ok(du&&du.day===key(d2)&&du.time==='7:00a'&&du.addr==='1 Main St, Sanford, NC'&&r.length===5,'Copy jobs page text: timed job, its Location, other events skipped',r);
      ok(await pC.evaluate(t=>parseCalPaste(t).forDay,gs)===key(d2),'Copy jobs page text names the day picked there');
      // pasting it loads that day straight to the review list (no day question), multi-day job included
      await pC.evaluate(()=>{tonight.jobs=[];save("tonight");render()});
      await pC.click('[data-act=togglePaste]');await pC.fill('#pasteTxt',gs);await pC.click('[data-act=pasteJobs]');
      await pC.waitForSelector('.pvRow');
      r=await pC.evaluate(()=>({pick:!!document.querySelector('#pkDay'),rows:[...document.querySelectorAll('.pvRow')].map(e=>e.innerText.replace(/\s+/g,' '))}));
      ok(!r.pick&&r.rows.length===2&&r.rows.some(x=>/day 2 of 4/.test(x)),'Copy jobs text goes straight to the review for its day',r);
      await pC.click('.modalbg [data-r=c]');
    }
    ok(pC.errs.length===0,'no script errors (calendar paste)',pC.errs);await pC.context().close();
  }

  // ---------- 19. Google Maps (optional key): addresses the free services miss, drive times, traffic, errors (Nov 30) ----------
  {
    const pG=await open();await closeModalIfAny(pG);
    const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, GET, OPTIONS'};
    const calls={js:0,matrix:[],route:0,ors:0};let routesMode='ok';
    // Maps JavaScript API stand-in: a Geocoder that knows one Raeford address
    await pG.route(/maps\.googleapis\.com\/maps\/api\/js/,r=>{calls.js++;r.fulfill({status:200,contentType:'text/javascript',body:`
      window.google={maps:{importLibrary:async n=>({Geocoder:class{async geocode(q){window.__gq=(window.__gq||0)+1;
        if(/Oak St/i.test(q.address))return {results:[{formatted_address:"412 Oak St, Raeford, NC 28376, USA",geometry:{location:{lat:()=>34.9813,lng:()=>-79.2242},location_type:"ROOFTOP"},
          address_components:[{short_name:"412",types:["street_number"]},{short_name:"28376",types:["postal_code"]}]}]};
        const e=new Error("ZERO_RESULTS");e.code="ZERO_RESULTS";throw e}}})}};
      setTimeout(()=>window.__crewGm&&window.__crewGm(),0);`})});
    await pG.route(/routes\.googleapis\.com/,r=>{
      if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:CORS});
      if(routesMode==='referer')return r.fulfill({status:403,headers:CORS,contentType:'application/json',body:'{"error":{"code":403,"message":"Requests from referer <empty> are blocked.","status":"PERMISSION_DENIED"}}'});
      const body=JSON.parse(r.request().postData()||'{}');
      if(/computeRouteMatrix/.test(r.request().url())){calls.matrix.push(body);const out=[];
        body.origins.forEach((o,i)=>body.destinations.forEach((d,k)=>out.push({...(i?{originIndex:i}:{}),...(k?{destinationIndex:k}:{}),duration:"900s",distanceMeters:16093,condition:"ROUTE_EXISTS"})));
        return r.fulfill({status:200,headers:CORS,contentType:'application/json',body:JSON.stringify(out)})}
      calls.route++;calls.routeBody=body;calls.routeMask=r.request().headers()['x-goog-fieldmask'];return r.fulfill({status:200,headers:CORS,contentType:'application/json',body:JSON.stringify({routes:[{duration:"1200s",distanceMeters:32186,polyline:{encodedPolyline:"_p~iF~ps|U_ulLnnqC_mqNvxq`@"}}]})});
    });
    await pG.route(/heigit\.org|openrouteservice\.org/,r=>{if(r.request().method()==='POST')calls.ors++;r.abort()});
    await pG.route(/nominatim\.openstreetmap\.org/,r=>r.fulfill({status:200,headers:CORS,contentType:'application/json',body:'[]'}));
    await pG.evaluate(()=>{loadSample();routeSetCfg({key:"ORSKEY"});tab="settings";render()});
    ok(await pG.locator('#googleCard').count()===1,'Settings has a Google Maps card');
    await pG.fill('#gKey','AIzaTESTKEY_1234567890abcdef');await pG.click('[data-act=gSave]');
    r=await pG.evaluate(()=>({c:lsGet("crew_google"),ready:gReady(),routes:gRoutesOn()}));
    ok(r.c.key==='AIzaTESTKEY_1234567890abcdef'&&r.ready&&r.routes,'saving the Google key turns on Google addresses and drive times',r);
    // address the free services can't find → Google, kept in the typed town, marked as Google
    r=await pG.evaluate(async()=>{const x=await geocodeAddress("412 Oak St, Raeford, NC 28376");const again=await geocodeAddress("412 Oak St, Raeford, NC 28376");return {x,gq:window.__gq}});
    ok(r.x&&r.x.src==='Google'&&r.x.exact&&Math.abs(r.x.lat-34.9813)<1e-4,'an address the free lookups miss is found by Google',r.x);
    ok(r.gq===1,'a Google lookup is remembered, not paid for twice',r.gq);
    r=await pG.evaluate(async()=>{const x=await geocodeAddress("1 Nowhere Rd, Raeford, NC 28376");return {x:!!x,gq:window.__gq}});
    ok(r.gq===2,'Google is asked once per address, not once per search variant',r);
    // a found worker is stamped Google and looked up again after 30 days
    r=await pG.evaluate(async()=>{const w=roster.workers[0];w.address="412 Oak St, Raeford, NC 28376";w.lat=null;w.lng=null;await geocodeMissing("workers",w.id,true);return {src:w.geoSrc,at:!!w.geoAt,note:w.geoNote}});
    ok(r.src==='Google'&&r.at&&/Google/.test(r.note),'a worker placed by Google is marked so it can be refreshed after 30 days',r);
    // Dec 14: with OpenRouteService set up, the many-pairs drive times never go to Google (it bills every pair)
    r=await pG.evaluate(async()=>{for(const k in RC)delete RC[k];routeMiss.clear();routePauseUntil=0;await warmBeforeSolve();return {err:routeLastErr}});
    ok(calls.matrix.length===0&&calls.ors>0,'with an OpenRouteService key, drive times between everyone are not asked of Google',{matrix:calls.matrix.length,ors:calls.ors});
    // Dec 16: no OpenRouteService key → Google does no drive times at all (no pairs, no truck routes); estimates instead
    r=await pG.evaluate(async()=>{routeSetCfg({});for(const k in RC)delete RC[k];routeMiss.clear();routePauseUntil=0;gDown=false;warmBusy=false;
      const r0=gUsage().routes;await warmBeforeSolve();solve();await warmPlans();tab="tonight";todayOpen[3]=true;render();
      return {g:Object.values(RC).filter(v=>v[2]==="g").length,routesOn:gRoutesOn(),ready:routeReady(),used:gUsage().routes-r0,warn:!!document.querySelector('#gNoOrsWarn')}});
    ok(calls.matrix.length===0&&r.g===0&&r.used===0&&!r.routesOn&&!r.ready,'without an OpenRouteService key, Google is asked for no drive times at all (Dec 16)',{...r,matrix:calls.matrix.length});
    ok(r.warn,'Today says drive times are estimates because there is no OpenRouteService key');
    await pG.evaluate(()=>{routeSetCfg({key:"ORSKEY"});for(const k in RC)delete RC[k];routeMiss.clear();routePauseUntil=0;solve()});
    const m0=calls.matrix.length;
    r=await pG.evaluate(async()=>{solve();await warmPlans();const j=tonight.jobs.find(j=>tonight.assign[j.id]&&hasLoc(j));const t=trucksFor(j,tonight.assign[j.id]).trucks.find(t=>t.lead&&hasLoc(t.lead));
      return {rc:RC[pk(t.lead)+">"+pk(j)],googleLines:Object.values(RG).filter(v=>v.src).length,bk:JSON.parse(rosterBackup()),use:gUsage()}});
    ok(r.rc&&r.rc[2]==='g'&&[15,20].includes(Math.round(r.rc[0]))&&r.googleLines===0,'Google gives each truck route its minutes (a pair already timed by Google is not asked again); no Google route line is kept (Dec 15)',{rc:r.rc,googleLines:r.googleLines,route:calls.route});
    ok(!/polyline/i.test(calls.routeMask||'')&&!('polylineQuality' in (calls.routeBody||{})),'Google is not asked for the route line',{mask:calls.routeMask});
    ok(r.use.routes===calls.route,'Settings counts every Google truck route',{use:r.use,route:calls.route});
    ok(calls.matrix.length===0,'Google is never asked for a drive time matrix');
    ok(Object.values(r.bk.roadTimes).every(v=>v.length===2)&&!JSON.stringify(r.bk).includes('AIzaTEST')&&r.bk.keysLeftOut.google===true,'Google drive times and the Google key stay out of the backup');
    ok(r.bk.device.crew_google&&r.bk.device.crew_google.routes===true&&r.bk.device.crew_google.geo===true,'backup carries the Google switches',r.bk.device);
    await pG.evaluate(()=>{tab="settings";render()});
    ok(/truck route/.test(await pG.locator('#gUsage').innerText()),'Settings shows this month\'s Google requests');
    // Dec 16: monthly cap per device: at the limit Google stops (addresses and truck routes), Settings and Today say so
    r=await pG.evaluate(async()=>{const c=gCfg();c.cap=5;gSetCfg(c);const u=gUsage();u.routes=5;lsSet("crew_gusage",u);
      const gq=window.__gq,rt=0;for(const k in RC)if(RC[k][2]==="g")delete RC[k];routeMiss.clear();warmBusy=false;solve();await warmPlans();
      const x=await geocodeAddress("77 Capped Rd, Raeford, NC 28376");tab="tonight";todayOpen[3]=true;render();const today=!!document.querySelector('#gCapWarn');
      tab="settings";render();return {capped:gCapped(),geo:gGeoOn(),routes:gRoutesOn(),gq0:gq,gq1:window.__gq,used:gUsage().routes,today,note:!!document.querySelector('#gCapNote'),field:document.querySelector('#g_cap')?.value}});
    ok(r.capped&&!r.geo&&!r.routes&&r.gq1===r.gq0&&r.used===5,'at the monthly limit Google is not asked again on this device',r);
    ok(r.today&&r.note&&r.field==='5','Today and Settings say Google is paused for the month; the limit is shown in Settings',r);
    await pG.fill('#g_cap','50');await pG.locator('#g_cap').dispatchEvent('change');
    r=await pG.evaluate(()=>({cap:gCfg().cap,capped:gCapped(),def:(()=>{const c=gCfg();delete c.cap;gSetCfg(c);return gCap()})()}));
    ok(r.cap===50&&!r.capped&&r.def===300,'raising the limit starts Google again; blank means 300',r);
    await pG.evaluate(async()=>{const u=gUsage();u.routes=0;lsSet("crew_gusage",u);routeMiss.clear();warmBusy=false;await warmPlans()});
    // Dec 15: the traffic option is gone; a device that had it on is switched off and its traffic times are looked up again
    ok(await pG.locator('#g_traffic').count()===0&&!/traffic at the morning/i.test(await pG.locator('#googleCard').innerText()),'Settings has no Google traffic option (Dec 15)');
    await pG.evaluate(()=>{const c=gCfg();c.traffic=true;gSetCfg(c);const k=Object.keys(RC).find(k=>RC[k][2]==="g");RC[k][2]="gt";rcSave();RC["1.0000,1.0000>2.0000,2.0000"]=[5,5];rcSave()});
    await pG.reload();await closeModalIfAny(pG);
    r=await pG.evaluate(async()=>{const c=gCfg(),gt=Object.values(RC).filter(v=>v[2]==="gt").length;routeMiss.clear();await warmBeforeSolve();solve();await warmPlans();
      return {traffic:'traffic' in c,gt,ors:!!RC["1.0000,1.0000>2.0000,2.0000"],gtAfter:Object.values(RC).filter(v=>v[2]==="gt").length,g:Object.values(RC).filter(v=>v[2]==="g").length}});
    ok(!r.traffic&&r.gt===0&&r.gtAfter===0&&r.g>0,'a device that had traffic on is switched off and its traffic drive times are dropped',r);
    ok(r.ors,'OpenRouteService times are kept when traffic times are dropped',r);
    ok(calls.matrix.every(b=>b.routingPreference==='TRAFFIC_UNAWARE'&&!('departureTime' in b))&&(!calls.routeBody||(calls.routeBody.routingPreference==='TRAFFIC_UNAWARE'&&!('departureTime' in calls.routeBody))),'Google is never asked for traffic');
    // 30-day rule
    r=await pG.evaluate(()=>{const k=Object.keys(RC).find(k=>RC[k][2]==="g");RC[k][3]-=31;gPurge();return !RC[k]});
    ok(r,'Google drive times older than 30 days are dropped');
    // Google refuses a truck route (key locked to another site): say why, fall back to OpenRouteService, stop asking this session
    routesMode='referer';
    r=await pG.evaluate(async()=>{routeSetCfg({key:"ORSKEY"});for(const k in RC)delete RC[k];for(const k in RG)delete RG[k];routeMiss.clear();routePauseUntil=0;warmBusy=false;solve();await warmPlans();tab="tonight";render();
      return {down:gDown,err:gLastErr,warn:!!document.querySelector('[data-act=goGoogle]')}});
    ok(r.down&&/website/.test(r.err)&&/OpenRouteService/.test(r.err)&&calls.ors>0,'a refused Google request says why and falls back to OpenRouteService',{...r,ors:calls.ors});
    // remove key
    await pG.evaluate(()=>{tab="settings";render()});
    await pG.click('[data-act=gRemove]');await pG.click('.modalbg [data-r=o]');
    r=await pG.evaluate(()=>({ready:gReady(),route:routeReady(),c:lsGet("crew_google")}));
    ok(!r.ready&&r.route,'removing the Google key goes back to OpenRouteService',r);
    ok(pG.errs.length===0,'no script errors (Google Maps)',pG.errs);await pG.context().close();
  }
  // ---------- 19b. a refused key in the downloaded copy: the real reason, and lookups don't hang (Dec 10) ----------
  for(const [mapErr,want,name] of [['ApiNotActivatedMapError',/Maps JavaScript API/,'API not turned on'],['RefererNotAllowedMapError',/locked to a website/,'website lock'],['',/downloaded copy[\s\S]*Otherwise check the key/,'no reason given']]){
    const pR=await open();await closeModalIfAny(pR);
    // stand-in for Google refusing the key: logs the …MapError, calls gm_authFailure, and the Geocoder never answers
    await pR.route(/maps\.googleapis\.com\/maps\/api\/js/,r=>r.fulfill({status:200,contentType:'text/javascript',body:`
      window.google={maps:{importLibrary:async n=>({Geocoder:class{geocode(){return new Promise(()=>{})}}})}};
      setTimeout(()=>window.__crewGm&&window.__crewGm(),0);
      setTimeout(()=>{${mapErr?`console.error("Google Maps JavaScript API error: ${mapErr}");`:''}window.gm_authFailure&&window.gm_authFailure()},200);`}));
    await pR.route(/nominatim\.openstreetmap\.org/,r=>r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'[]'}));
    r=await pR.evaluate(async()=>{loadSample();gSetCfg({key:"AIzaTESTKEY_1234567890abcdef"});const t=Date.now();
      await geocodeAddress("1 Nowhere Rd, Raeford, NC 28376");return {ms:Date.now()-t,down:gDown,err:gLastErr}});
    ok(r.down&&r.ms<10000,'a refused Google key does not leave the address lookup waiting ('+name+')',r);
    ok(want.test(r.err),'a refused Google key in the downloaded copy names the real reason ('+name+')',r.err);
    ok(pR.errs.length===0,'no script errors (refused Google key, '+name+')',pR.errs);await pR.context().close();
  }

  // ---------- 19c. house numbers on country roads: US Census asked (JSONP), road-only is not "town center" (Dec 10-c) ----------
  {
    const pA=await open();await closeModalIfAny(pA);const seen=[];
    await pA.route(/nominatim\.openstreetmap\.org/,r=>{const q=new URL(r.request().url()).searchParams.get('q');seen.push('n:'+q);
      const road=/Mill Creek|501/.test(q)?[{lat:"34.9532",lon:"-79.7912",display_name:/501/.test(q)?"US 15;US 501, Aberdeen, Moore County, North Carolina, 28387, United States":"Mill Creek Road, Rockingham, Richmond County, North Carolina, 28380, United States",address:{postcode:"28380"}}]:[];
      r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(road)})});
    await pA.route(/photon\.komoot\.io/,r=>r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"features":[]}'}));
    await pA.route(/geocoding\.geo\.census\.gov/,r=>{const u=new URL(r.request().url()),q=u.searchParams.get('address'),cb=u.searchParams.get('callback');seen.push('c:'+q);
      const m=/^300 Mill Creek Rd/.test(q)?[{matchedAddress:"300 MILL CREEK RD, ROCKINGHAM, NC, 28379",coordinates:{x:-79.7934,y:34.9635},addressComponents:{zip:"28379"}}]
        :/^12000 US Hwy 501/.test(q)?[{matchedAddress:"12000 US HWY 15/501, ABERDEEN, NC, 28315",coordinates:{x:-79.4282,y:35.0882},addressComponents:{zip:"28315"}}]:[];
      r.fulfill({status:200,contentType:'application/javascript',body:`/**/${cb}(${JSON.stringify({result:{addressMatches:m}})})`})});
    r=await pA.evaluate(async()=>{loadSample();const a=await geocodeAddress("300 Mill Creek Rd, Rockingham, NC");const b=await geocodeAddress("12000 US 501, Aberdeen, NC");
      const c=await geocodeAddress("999 Mill Creek Rd, Rockingham, NC");const j={address:"999 Mill Creek Rd, Rockingham, NC",lat:c.lat,lng:c.lng,geoNote:geoNoteFor(c),geoLabel:c.label};
      return {a,b,c,warn:locWarn(j,"job"),down:censusDown}});
    ok(r.a&&r.a.exact&&r.a.src==='US Census'&&Math.abs(r.a.lat-34.9635)<1e-3,'US Census (asked the JSONP way) finds the house number on a country road',r.a);
    ok(r.b&&r.b.exact&&r.b.src==='US Census'&&/US Hwy 501/.test(r.b.q),'"US 501" is also tried as "US Hwy 501", which the Census knows',r.b);
    ok(r.c&&r.c.kind==='road'&&!r.c.exact&&/house number/.test(r.warn)&&!/town center/.test(r.warn),'a road-only match says so, not "town center"',{c:r.c,warn:r.warn});
    ok(!r.down,'Census not marked unreachable when it answers');
    ok(pA.errs.length===0,'no script errors (Census lookup)',pA.errs);await pA.context().close();
  }

  // ---------- 20. Carried over: four statuses, From yesterday, Keep same crew, offer missing jobs, every day in History (Dec 10-b) ----------
  {
    const pC=await open();await closeModalIfAny(pC);
    r=await pC.evaluate(async()=>{
      loadSample();const d1=daysBefore(dayKey(new Date()),1),d2=dayKey(new Date());
      tonight.day=d1;solve();await saveDayToHistory(true);
      const J=HIST.get(d1).jobs;const swap=roster.workers.find(w=>!histPeople(J[0]).includes(w.name));
      await histEdit(d1,c=>{c.jobs[0].status="carry";c.jobs[0].note="poles half set";c.jobs[0].people.push({name:swap.name,kind:"swapin",note:"",at:""});c.jobs[1].status="rain";c.jobs[2].status="done";c.jobs[3].status="cancel"});
      const all=tonight.jobs.slice();
      tonight.jobs=[all[0],all[2],all[3]].map(j=>({...j,id:uid()}));tonight.day=d2;tonight.assign=null;tonight.locks={};tonight.off=[];tab="tonight";todayOpen[1]=true;render();
      const j0=tonight.jobs[0];
      return {labels:Object.values(STATUS).map(s=>s.label).join(","),from0:!!fromPrev(j0),from2:!!fromPrev(tonight.jobs[1]),from3:!!fromPrev(tonight.jobs[2]),
        note:document.querySelector('.prevNote')?.innerText||"",missing:carryMissing().map(x=>x.job.name),banner:document.querySelector('#carryBanner')?.innerText||"",
        crew:prevCrew(HIST.get(d1).jobs[0]).map(c=>c.name),swap:swap.name,d1,d2,name1:all[1].name};
    });
    ok(r.labels==='Completed,Carried over,Rained out,Cancelled','four close-out statuses, Carried over second',r.labels);
    ok(r.from0&&!r.from2&&!r.from3,'only a carried-over / rained-out job shows its earlier day (not Completed or Cancelled)',r);
    ok(/From yesterday/.test(r.note)&&/Carried over/.test(r.note)&&/poles half set/.test(r.note)&&r.note.includes(r.swap),'From yesterday shows status, note, crew and who was swapped in',r.note);
    ok(r.crew.includes(r.swap),'the earlier crew counts people swapped in');
    ok(r.missing.length===1&&r.missing[0]===r.name1&&r.banner.includes(r.name1),'a rained-out job missing from the next day is offered (not cancelled or completed ones)',r);
    await pC.locator('#carryBanner [data-act=carryAdd]').first().click();await pC.waitForTimeout(200);
    r=await pC.evaluate(()=>{const j=tonight.jobs[tonight.jobs.length-1];return {n:tonight.jobs.length,carry:j.carry,loc:hasLoc(j),banner:!!document.querySelector('#carryBanner'),missing:carryMissing().length,from:!!fromPrev(j)}});
    ok(r.n===4&&r.carry&&r.loc&&!r.banner&&!r.missing&&r.from,'Add puts the job back with its map spot and its link to the earlier day',r);
    // Keep same crew locks the earlier crew to the job, and Build crews keeps them there
    await pC.locator('.prevNote [data-act=keepCrew]').first().click();await pC.waitForTimeout(100);
    r=await pC.evaluate(async()=>{const j=tonight.jobs[0];const kept=j.keptCrew.slice();solve();const asg=tonight.assign[j.id]||[];
      const want=prevCrew(prevDayOf(j).job).map(crewWorker).filter(Boolean).map(w=>w.id);
      await saveDayToHistory(true);return {kept,asg,want,locked:kept.every(id=>tonight.locks[id]===j.id)}});
    ok(r.kept.length===r.want.length&&r.locked&&r.kept.every(id=>r.asg.includes(id)),'Keep same crew locks yesterday\'s crew to the job and Build keeps them',r);
    r=await pC.evaluate(()=>{const j=tonight.jobs[0];keepCrew(j);return {locks:Object.values(tonight.locks).filter(x=>x===j.id).length,kept:j.keptCrew.length}});
    ok(r.locks===0&&r.kept===0,'tapping again undoes Keep same crew',r);
    // History: both days of the job linked
    r=await pC.evaluate(()=>{const d1=daysBefore(dayKey(new Date()),1),d2=dayKey(new Date());const j2=HIST.get(d2).jobs[0];
      return {prev:j2.prev,days:jobDays(d2,j2).map(x=>x.date),h2:rHistDay(d2),h1:rHistDay(d1),d1}});
    ok(r.prev&&r.prev.date===r.d1&&r.days.length===2,'the next day\'s History record links to the earlier day',r.prev);
    ok(/Day 2 of 2 of this job/.test(r.h2)&&/Day 1 of 2 of this job/.test(r.h1)&&/poles half set/.test(r.h2),'History shows every day of the job, with notes',null);
    // Not coming back: asked once, can be undone; data rides along in the backup
    r=await pC.evaluate(async()=>{const d1=daysBefore(dayKey(new Date()),1);tonight.jobs=tonight.jobs.filter(j=>!j.carry);render();
      const before=carryMissing().length;await carrySkip(carryMissing()[0]);const after=carryMissing().length;
      const B=JSON.parse(rosterBackup());const hd=B.history.days.find(d=>d.date===d1);
      return {before,after,noReturn:HIST.get(d1).jobs[1].noReturn,bStatus:hd.jobs.map(j=>j.status),bNo:hd.jobs[1].noReturn,bPrev:!!B.history.days.find(d=>d.date===dayKey(new Date())).jobs[0].prev}});
    ok(r.before===1&&r.after===0&&r.noReturn,'Not coming back stops the offer and is kept in History',r);
    ok(r.bStatus.includes('carry')&&r.bNo&&r.bPrev,'backup carries Carried over, Not coming back and the day links',r);
    // the earlier day still open: reminder to close it out
    r=await pC.evaluate(async()=>{const d1=dayKey(new Date());await histEdit(d1,c=>{c.jobs.forEach(j=>j.status=null)});tonight.day=daysBefore(d1,-1);render();return document.querySelector('#app').innerText});
    ok(/no status yet[\s\S]*Carried over/.test(r),'scheduling tomorrow reminds to mark today\'s jobs that keep going');
    ok(pC.errs.length===0,'no script errors (Carried over)',pC.errs);
    await pC.context().close();
  }

  // ---------- 21. Google's terms and costs (Dec 15): route lines from OpenRouteService, map credit, Google-only warning ----------
  {
    const pM=await open();await closeModalIfAny(pM);
    const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, GET, OPTIONS'};
    const seen={dirs:0,route:0,mask:''};
    await pM.route(/heigit\.org|openrouteservice\.org/,r=>{
      if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:CORS});
      const u=r.request().url(),b=JSON.parse(r.request().postData()||'{}');
      if(/directions/.test(u)){seen.dirs++;const [a,z]=b.coordinates;
        return r.fulfill({status:200,headers:CORS,contentType:'application/json',body:JSON.stringify({features:[{geometry:{coordinates:[a,[(a[0]+z[0])/2+0.01,(a[1]+z[1])/2],z]},properties:{summary:{duration:1800,distance:25}}}]})})}
      const n=b.locations.length,dur=b.sources.map(()=>b.destinations.map(()=>900)),dist=b.sources.map(()=>b.destinations.map(()=>10));
      return r.fulfill({status:200,headers:CORS,contentType:'application/json',body:JSON.stringify({durations:dur,distances:dist})})});
    await pM.route(/routes\.googleapis\.com/,r=>{
      if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:CORS});
      seen.route++;seen.mask=r.request().headers()['x-goog-fieldmask'];
      return r.fulfill({status:200,headers:CORS,contentType:'application/json',body:JSON.stringify({routes:[{duration:"1200s",distanceMeters:32186}]})})});
    r=await pM.evaluate(async()=>{loadSample();routeSetCfg({key:"ORSKEY"});gSetCfg({key:"AIzaTESTKEY_1234567890abcdef"});
      RG["1.0000,1.0000>2.0000,2.0000"]={pts:[[1,1],[2,2]],min:5,mi:5,src:"g",d:dayNum()};gPurge();
      const oldGoogleLine=!!RG["1.0000,1.0000>2.0000,2.0000"];
      await warmBeforeSolve();solve();await warmPlans();
      const j=tonight.jobs.find(j=>tonight.assign[j.id]&&hasLoc(j));const t=trucksFor(j,tonight.assign[j.id]).trucks.find(t=>t.lead&&hasLoc(t.lead));const k=pk(t.lead)+">"+pk(j);
      tab="tonight";todayOpen[3]=true;render();
      const map=document.querySelector('svg.map');
      return {oldGoogleLine,line:RG[k],rc:RC[k],googleLines:Object.values(RG).filter(v=>v.src).length,poly:map?map.querySelectorAll('polyline').length:0,
        credit:(document.querySelector('svg.map')?.closest('details')?.textContent||''),warn:!!document.querySelector('#gNoOrsWarn')}});
    ok(!r.oldGoogleLine,'route lines saved from Google before this version are dropped');
    ok(r.line&&!r.line.src&&r.line.pts.length===3&&r.rc&&r.rc[2]==='g'&&Math.round(r.rc[0])===20&&r.googleLines===0,'truck route: the line comes from OpenRouteService, the minutes from Google',r);
    ok(seen.dirs>0&&seen.route>0&&!/polyline/i.test(seen.mask),'Google is asked for minutes and miles only, OpenRouteService for the line',seen);
    ok(r.poly>0&&/OpenStreetMap contributors/.test(r.credit)&&/openrouteservice/.test(r.credit),'the crew map draws the OpenRouteService line and credits the map data',{poly:r.poly,credit:r.credit.slice(-200)});
    ok(!r.warn,'no Google-only warning when OpenRouteService is set up');
    r=await pM.evaluate(async()=>{const before={dirs:0};const n0=Object.keys(RG).length;await warmPlans();return {n:Object.keys(RG).length-n0}});
    const r0=seen.route;await pM.evaluate(async()=>{routeMiss.clear();await warmPlans()});
    ok(seen.route===r0,'a truck route already timed by Google is not asked again',{before:r0,after:seen.route});
    r=await pM.evaluate(()=>{routeSetCfg({});tab="tonight";render();const w=!!document.querySelector('#gNoOrsWarn');tab="settings";render();
      return {w,credit:document.querySelector('#mapCredit')?.innerText||'',month:gMonth(),local:dayKey(new Date()).slice(0,7),cap:/Limits \(don't skip\)/.test(document.querySelector('#googleCard')?.innerHTML||'')}});
    ok(r.w,'Today says drive times are estimates when there is a Google key but no OpenRouteService key');
    ok(/OpenStreetMap contributors/.test(r.credit)&&/Google/.test(r.credit),'Settings credits the map data, Google included when a Google key is set',r.credit);
    ok(r.month===r.local,'the Google counter uses this device\'s month',r);
    ok(r.cap,'Google key setup asks for usage limits');
    ok(pM.errs.length===0,'no script errors (Google terms and costs)',pM.errs);await pM.context().close();
  }
  // ---------- 22. no real phone numbers in the public repo (Dec 15) ----------
  {
    const fs=require('fs');const files=['index.html','tests/checks.js','HANDOFF.md','CHANGELOG.md','README.md','tools/copy-jobs.gs'];
    const bad=[];for(const f of files){const t=fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');
      for(const m of t.matchAll(/\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/g))if(!/555[-. ]01\d\d/.test(m[0]))bad.push(f+': '+m[0])}
    ok(bad.length===0,'only made-up 555-01xx phone numbers in the repo',bad);
  }
  // ---------- 23. no company logo or name in the app (Dec 15) ----------
  {
    const fs=require('fs');const html=fs.readFileSync(path.resolve(__dirname,'..','index.html'),'utf8');
    const live=html.replace(/const CHANGELOG=\[[\s\S]*?\n\];/,'');   // old What's new entries may mention the old logo
    ok(!/Phoenix|Spirit Group|Helix|\bPSG\b/i.test(live),'the app shows no company logo or name');
    ok(/<link rel="icon" type="image\/png" href="data:image\/png;base64,/.test(html)&&/<link rel="apple-touch-icon" href="data:image\/png;base64,/.test(html)&&/<img class="brand" alt=""/.test(html),'the app keeps its own icon in the header, tab and home screen');
  }
  // ---------- 14. version and What's new are in step ----------
  r=await p.evaluate(()=>({v:APP_VERSION,top:CHANGELOG[0].v,shown:document.querySelector('#appVer').textContent}));
  ok(r.v===r.top&&r.shown==="v"+r.v,'APP_VERSION matches the newest What\'s new entry',r);
  const fs=require('fs');const md=fs.readFileSync(path.resolve(__dirname,'..','CHANGELOG.md'),'utf8');
  ok(md.includes('## '+r.v+' '),'CHANGELOG.md has the current version');
  ok(fs.readFileSync(path.resolve(__dirname,'..','HANDOFF.md'),'utf8').includes('**'+r.v+'**'),'HANDOFF.md names the current version');

  await b.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
