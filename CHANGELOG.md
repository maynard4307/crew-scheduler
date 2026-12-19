# Changelog

Tap the version number at the top of the app to see this inside Crew Scheduler.

## 2026.12.19-a — Dec 19, 2026

**Fixed**
- Road drive times work again. OpenRouteService moved to a new web address in early November and shut the old one, so every key looked like it was being turned down and drive times fell back to estimates (≈). The app now uses the new address. Your saved key still works: nothing to change. Address lookups through OpenRouteService use the new address too. A key that is wrong is now called wrong, instead of the message saying the daily limit was reached.

## 2026.12.16-a — Dec 16, 2026

**Fixed**
- Google can no longer run up drive-time charges on a phone or computer that doesn't have the free OpenRouteService key. Before, Google was asked for every worker-to-job drive time there, and Google charges for each one. Now, without that key, Google does no drive times at all: they are estimates (marked ≈) and Today says to add the free key. Google is still used for an address the free lookups can't find.
- New monthly limit for Google on each phone or computer (Settings → Google Maps, 300 requests unless you change it). When it's reached, Google stops on that device until the 1st, and Today and Settings say so. Raise the limit to start it again.

## 2026.12.15-c — Dec 15, 2026

**Fixed**
- The company logo is gone from the top of the app and from the home-screen icon. Crew Scheduler now has its own plain calendar icon, so it looks the same for any company.

## 2026.12.15-b — Dec 15, 2026

**Fixed**
- The Google Maps option “Include traffic at the morning drive time” is gone. Google charged about twice as much for each drive time with traffic, so truck drive times are now always asked without it. Phones and computers that had it on are switched off on their own, and their traffic drive times are looked up again the normal way.

## 2026.12.15-a — Dec 15, 2026

**Fixed**
- The map's road lines and meet spots now come only from OpenRouteService. Google's rules don't allow its routes on a map that isn't Google's, so Google now gives each truck's drive time and miles and nothing else. Without an OpenRouteService key the map shows straight lines.
- The map now credits where its data comes from (OpenStreetMap, openrouteservice, the US Census Bureau and Photon, and Google when it's set up), under the crew map and in Settings → Connections.
- When Google is doing all the drive times on this phone or computer (no OpenRouteService key), Today now says so, because that costs much more. The Google setup steps now also say to set limits in Google's Quotas page, since a Google budget only sends an email.
- The Google request count in Settings now starts each month at local midnight instead of a few hours early.
- The example names, phone numbers and addresses in the app's help text are now made up.

## 2026.12.14-a — Dec 14, 2026

**New**
- Google Maps costs much less: drive times between everyone (each worker to each job, leads and workers) now come from the free OpenRouteService, and Google is used only for each truck's route from the lead's home to the job. With an OpenRouteService key set up, a day's crews now take a handful of Google requests instead of over a thousand.
- Settings → Google Maps shows how many Google requests this phone or computer made this month (drive times, truck routes, address lookups), so you can match it against your Google bill.

**Fixed**
- Drive times already saved are no longer looked up and paid for again when one new job or worker is added.
- A drive time saved one way (lead to worker) is used for the other way too, instead of paying for both.
- With a Google key and no OpenRouteService key, Google is asked only for the pairs still missing, leads only for workers within 30 miles, and never for meet spots (which change on every rebuild).

## 2026.12.10-c — Dec 10, 2026

**Fixed**
- Job addresses on country roads and highways now find the actual house number much more often. The free US Census lookup was being blocked by the browser and is now asked properly; it knows addresses like “300 Mill Creek Rd, Rockingham” and “12000 US 501, Aberdeen” that the map services only know as a road.
- When only the road is found (not the house number), the job now says “Found the road, but not the house number” instead of “Only matched the town center”, and a Google key (if you have one) gets a try first.
- Jobs already marked in orange: tap Look up again on the Today warning to try them with the better lookup.

## 2026.12.10-b — Dec 10, 2026

**New**
- New close-out status ➡️ Carried over: the crew worked but the job isn't finished and keeps going the next day. The four statuses are now ✅ Completed, ➡️ Carried over, 🌧 Rained out and ❌ Cancelled, and every one still takes that day's note and crew changes.
- When a carried-over or rained-out job is on the next day's jobs, it shows “↩ From yesterday” with that day's status, note, crew and crew changes. Tap Keep same crew to lock the same people to it (tap again to undo).
- Nothing gets lost: if a carried-over or rained-out job isn't on the next day's jobs, step 1 lists it with Add (or Add all) and Not coming back.
- History: a job that ran several days shows “Day 2 of 3 of this job” with every day's status, note and crew, and links to the other days.

## 2026.12.10-a — Dec 10, 2026

**Fixed**
- Google Maps in the downloaded copy: when Google turns the key down, the app now says the real reason (a key locked to the website, a wrong key, Maps JavaScript API not turned on, or the limit reached) instead of always blaming the website lock. A key with no website lock works in the downloaded copy.
- A Google key that's turned down no longer leaves address lookups (or the Settings Test button) waiting forever: the app moves on to the free lookups.

## 2026.11.30-a — Nov 30, 2026

**New**
- Google Maps (optional): paste a Google key in Settings → Google Maps. Addresses the free lookups can't match are then looked up with Google, and drive times come from Google instead of OpenRouteService. Tick “Include traffic” for drive times at the morning drive time (costs about twice as much per lookup). Google has a free amount every month that a normal month should stay within. Step-by-step key setup is on the card. Without a key nothing changes.
- If Google turns a request down (wrong key, a key locked to the website used in a downloaded copy, or the limit reached), the app says why and goes back to OpenRouteService and the free lookups.

## 2026.11.28-c — Nov 28, 2026

**New**
- Copy jobs page: pick the day. It opens on tomorrow's jobs, with Today and Tomorrow buttons and a date box for any other day. It lists only the jobs on that day, including jobs that started earlier and run several days. Paste it here and that day goes straight to the Check the jobs list, with no second day question. To get this, paste the new script into your Copy jobs project and deploy a new version (Settings → Help → Copy all jobs at once).

## 2026.11.28-b — Nov 28, 2026

**New**
- Copy jobs page: a small Google page that lists every job on the job calendar with all its details (address, PO/WO#, contacts) at once, so you don't have to click each job. Tap Copy all jobs there, then Paste from calendar here. One-time setup, about 5 minutes: Settings → Help → Copy all jobs at once.

**Fixed**
- Paste from calendar now reads more of the calendar's wording: “(Day 2/5)” that Google adds to multi-day jobs, “(3F/AB)” (3 per truck), “Meeting @ yard name, street address” (the street address is used for the map), “Working: Various Locations” (kept as a note), “PO 3600000001” and “Contact on Site:”.

## 2026.11.28-a — Nov 28, 2026

**New**
- New 📋 Paste from calendar button on Today, step 1, for when the job calendar can't be exported. In Google Calendar switch to the Schedule view, select the days you need, copy and paste. The app reads the dates, report times and job titles, and a job that runs several days shows up on each of them.
- For a job's street address, WO# and contacts, open the job in Google Calendar, copy its details box (title included) and paste it in the same box. “Meeting/Working @ …” becomes the job's address, so the map uses the real job site instead of just the town. WO#, On-Site Contact, Called in by and Bill to go into the job's calendar notes.
- Before anything is saved, a Check the jobs list shows every job it read, with time, name, address, Trucks, Per truck, county, WO# and day 2 of 4 for multi-day jobs. Anything that looks off is in orange. Fix it, untick jobs you don't want, then tap Load.
- “(3F)” at the end of a title (3 flaggers, lead included) now sets Per truck to 3, for pasted jobs and calendar files alike. Help → Paste from Google Calendar explains the steps.

## 2026.11.17-b — Nov 17, 2026

**New**
- Save backup file now keeps everything you've set up, not just workers and scheduling rules: every tick box and option in Settings (including the AI assistant and Type jobs in plain English choices), saved road drive times (so a new device doesn't have to look them up again), and the day you're scheduling (jobs, who's off, crews). When you restore it on a new device you're asked whether to load that day's jobs too. API keys are still never saved: paste them again on the new device.
- Pack & save for support now has all of History (it had only the last 60 days), the saved road drive times, saved map spots, and the rest of this device's settings, with API keys left out.

## 2026.11.17-a — Nov 17, 2026

**Fixed**
- When road drive times fail, the message now says the real reason. Before, it always said “Couldn't reach OpenRouteService… use the website version”, even on the website. Now it tells apart: the key in this browser isn't accepted or today's free limit is used up (with a link to Settings → Road drive times to test or re-paste the key), the device is offline, the service can't be reached, or you're on the shared Claude page. The Test button in Settings gives the same clearer answer.

## 2026.11.16-b — Nov 16, 2026

**New**
- After you take someone off a crew with ×, the message now has a second button: Keep off this job. Tap it and a rebuild won't put that person back on that job today. They can still go to another job.
- A job's “Don't send” names now each have a small × so you can allow that person on the job again.
- On a phone, Save backup file (and the History backup) now opens the Share sheet, so you can text or email the backup to yourself, AirDrop it, or Save to Files. On a computer it still downloads as before.
- The tool that opens .kmz map files and .zip files is now built into the app, so those open with no internet, and the app no longer loads any code from another website.

**Fixed**
- If you close the Share sheet without saving the backup, the app no longer counts it as backed up.

## 2026.11.16-a — Nov 16, 2026

**New**
- Rebuild now keeps people where they already are unless moving someone saves real driving, and a message says who changed jobs. Before, a rebuild could reshuffle people who had already been told where to go.
- Taking someone off a crew with × now shows an Undo button for a few seconds, and the ×, 🔒 and tick boxes are bigger and easier to hit on a phone.
- When two people on a job have the same first name, the copied schedule adds the last initial (Mike S., Mike T.).
- When you restore a backup and already have workers, Merge is now the highlighted button, and the message explains what Merge and Replace each do.
- Pop-ups close with the Esc key, and the folded steps and job rows can be reached with the keyboard.
- Settings → Backup & restore notes that on an iPhone, Safari and the Home Screen icon each keep their own data.

**Fixed**
- A crew lead could be given a truck on a job past their mile limit: on a short-handed day a far-away lead was pulled in to fill an empty seat and ended up driving the second truck, and the extra truck option didn't check the limit at all. Now a lead past their limit never drives unless you put them there yourself. They may still ride along as a worker.
- In the “+ Add / move someone here” menu, the “past limit” note compared minutes with miles, so some leads were marked past their limit when they weren't.
- What you were typing could disappear: if the app finished looking up addresses while you were filling in Add a job or Add worker, the form went blank. The form now keeps what you typed. The temp agency boxes and the AI “Anything special today?” box no longer lose text either.
- Switching tabs with a half-filled job or worker now asks before throwing it away.
- On a phone, the More menu in step 1 ran off the right edge of the screen. It now stays on screen.
- Links were dark blue on a dark background in dark mode and hard to read. They're now light blue.
- More → Clear crews wiped the crews and locks at once. It now asks first.
- Changing Trucks or Per truck on a job before building crews didn't update the counts in step 2.
- Two jobs with the same name and time on one day could swap or lose their close-out status in History when the schedule was saved again.
- Deleting a worker left an empty “Don't send:” line on jobs and kept them in the off list.
- Loading new jobs now clears an old AI review, and applying an old suggestion no longer takes someone off their job.
- Backup and spreadsheet file names used the wrong date in the evening. The crews spreadsheet is now named for the day being scheduled.
- In plain-English job entry, the basic reader read “at 5” as 5:00p. It now reads it as 5:00a, the same as the Report time box.
- Safety: odd characters in the IDs inside a backup or support pack file are now removed when the file is loaded.

## 2026.11.15-a — Nov 15, 2026

**New**
- New Temp agency setting (Settings → Temp agency). Add one or more temp agencies with their name, phone, address and a note. Off until you turn it on.
- When there aren't enough workers, the app now says so: step 2 shows how many worker spots there are to fill and how many people are available, and after Build crews a note lists how many workers each job is short. The copied schedule ends with a “SHORT-HANDED” list. If the temp agency setting is off, it offers to turn it on.
- With the temp agency setting on, open worker spots show as “Temp worker” on the crews, the copied schedule and the CSV, meeting the crew at the job before report time. The app suggests the agency closest to each job and lists who to call and how many temps for which job. Temps only fill worker spots: every truck still needs one of your crew leads.
- History notes how many temp workers a job used and from which agency.

## 2026.11.14-a — Nov 14, 2026

**New**
- Backup reminder: if your workers haven't been backed up in a week, Today shows a reminder with a Save backup file button. Settings → Backup & restore shows when the last backup was made.
- A job that runs several days on the calendar (one event from Monday to Friday), or one that repeats, now shows up on every day it covers when you open the job file. It's marked “day 2 of 5” or “repeats” in the job list.
- From 3 p.m. on, “Scheduling for” starts on Tomorrow, since the next day's jobs come in at night. Tap Today if you mean today.
- Removing a job with × now shows an Undo button for a few seconds.
- Messages at the bottom of the screen stay up longer when they're long, and you can tap one to dismiss it.

**Fixed**
- If the phone or browser ran out of storage space, changes could fail to save while the top still said “Saved”. The app now clears out old remembered lookups to make room by itself, and if a save still fails it shows a red “NOT SAVED” warning telling you to save a backup file.
- A job with no map location was left off the crews and the copied schedule without a word, and the screen still said every truck was covered. Now a red note lists any job that isn't on the schedule, and the copied schedule ends with a “NOT SCHEDULED YET” list.
- If yesterday's jobs were still loaded and you typed in new ones, the schedule went out with yesterday's date and was saved over yesterday in History. Now a red note warns when the day has already passed, with a Start new day button, and Copy schedule asks before using an old date.
- Unticking a job after crews were built left it in the crews and in the copied schedule until you rebuilt. Now it comes off right away and its people are free.
- When you load a new day's jobs, the app asks whether to keep the people who were marked off before, so nobody stays off by accident.
- A report time typed without a or p (like 7:00 or 0700) gave no leave-by times. It's now read as a morning time (7:00a) and tidied when you save, and a time that can't be read is flagged on the job.
- “Delete everything” now also clears saved map spots, remembered address lookups and drive times, the last calendar import and the support log. Only your keys stay, and the screen says so.
- The AI notes said no addresses are sent. To be exact: job-site addresses and the calendar notes are sent to the AI when you use it; workers' home addresses and phone numbers never are. The wording now says that.

## 2026.11.12-a — Nov 12, 2026

**New**
- New “Scheduling for” choice at the top of step 1 on Today: tap Today or Tomorrow, or pick any date. Jobs you add by hand go on that day, and the copied schedule and History use that date. Step 1 and 2 titles say which day you're working on.
- When you open a job file, the day list starts on the day you picked, and loading a day's jobs sets “Scheduling for” to match. If loaded calendar jobs are for a different day than the one picked, a note says so.

## 2026.11.11-d — Nov 11, 2026

**New**
- New option: type a job in plain English. Turn it on in Settings → Type jobs in plain English, then tap + Add a job and type something like “Smith mowing, 412 Oak St Raeford, 7am, 2 trucks of 3, req Marcus, no Kevin”. Tap Fill in the form and it fills in the name, time, address, trucks, crew size and who's requested, for you to check before you Save. It only fills the form: who goes where and who drives is still up to your scheduling rules.
- It uses free AI first: the AI built into newer Chrome on a PC (stays on your computer), or Google Gemini with a free key you paste in Settings. With no AI or no internet, a basic reader still picks out the time, trucks, crew size and names. Only the sentence you type is sent, never your worker list or addresses. Off until you turn it on.

## 2026.11.11-c — Nov 11, 2026

**New**
- New option in Settings → Scheduling rules: when a job has a spare crew lead, they can bring their own truck as an extra truck when they'd drive to the job alone anyway, or when it saves the crew at least 10 minutes of driving. The crew size stays the same, and workers ride with whichever truck passes closest to them. It's shown as “Truck 2 (extra)” on the crews and the schedule. Off until you turn it on.

## 2026.11.11-b — Nov 11, 2026

**New**
- New “🚚 Make driver” button: when a job has more than one crew lead, tap it next to the lead you want driving the truck. It stays that way when you rebuild, like a 🔒 lock (tap the lock to undo).

**Fixed**
- When a job had two crew leads, the one living closest to the job always got the truck, even when the other lead lived next to the workers. Now the app picks the driver that makes the least driving for the whole crew, so people near the other lead can ride along instead of driving themselves.

## 2026.11.11-a — Nov 11, 2026

**New**
- Simpler layout with four tabs: Today, Workers, History and ⚙ Settings. Crew rules and How to are now inside Settings.
- Today walks you through 3 steps: load jobs, who's working, build crews & send. After crews are built, the first two steps fold up into a one-line summary (tap Edit to open them again).
- A bar at the bottom of Today always shows the next thing to do: Open job file, Build crews, or Copy schedule.
- Copy schedule now sits at the end of the crews too, so you don't have to scroll back up to send.
- Rarely used buttons (Paste titles, Start new day, Download CSV, Clear crews) are under “More”.
- Can't work together and Work well together moved to the Workers tab, and each worker's profile shows their pairs.
- Backup & restore has one home: Settings → Backup & restore.
- How-to topics, What's new and the support pack are in Settings → Help.
- Phoenix Spirit Group logo at the top, and as the icon when you add the app to your home screen.

**Fixed**
- How-to said pickups happen within 2 miles of the lead's route. It now says the real rule: when picking up adds no more than 10 minutes (adjustable).

## 2026.11.09-j — Nov 9, 2026

**New**
- Load jobs from a support pack: Today → Open job file, pick the pack (.zip). The jobs come back as they were — report times, addresses, map spots, trucks, crew sizes, requested and don't-send people, notes and who's off. It also offers to load the pack's workers.

## 2026.11.09-i — Nov 9, 2026

**New**
- Smarter address lookup: messy addresses are cleaned up first (like “1520-1500 NC-24” → “1520 NC Highway 24”), more free map services are asked (US Census, and OpenRouteService if your routing key is set), and the result in the town or ZIP you typed is picked — not one far away.
- If the house can't be found, it falls back to the road, then the ZIP code area, before the town center.
- Fixed spots are remembered: when you paste the right location for an address, every later job or worker with that address uses it automatically. Saved spots are included in backups.
- “Look up again” button for jobs and workers marked in orange.

## 2026.11.09-h — Nov 9, 2026

**New**
- Warning when a typed address lands in the wrong place: the map found a different town than the one you typed, only the town center (not the street), or a spot far from all your workers.
- Jobs and workers with a location that looks off are marked in orange, listed at the top of the Today tab, and flagged on the crews, with how to paste the exact spot from Google Maps.

## 2026.11.09-g — Nov 9, 2026

**Fixed**
- Opening a backup file with Workers → Import list now restores it properly. Before, it turned every line of the backup into a fake “worker” (like “{” or “name: …”) and the real people didn't come in.
- Restoring a backup also clears out those fake rows if an earlier import left them behind.
- Opening a backup file in the Today tab now says to use Restore backup instead of making junk jobs.

## 2026.11.09-f — Nov 9, 2026

**Fixed**
- A worker whose meet point would be basically at the job site (or barely closer than the job) is now told to drive straight to the job instead.

## 2026.11.09-e — Nov 9, 2026

**New**
- Pickups are now decided by time: a lead picks a worker up at home if it adds no more than 10 minutes to the drive (adjustable); otherwise the worker meets the truck along the way.
- Real road drive times (free OpenRouteService key, set in Crew rules): matching, pickups and meet points now follow actual roads and minutes, not straight lines.
- Leave-by times for everyone: when each lead leaves home, when each pickup should be ready, and when each worker leaves to meet the truck.
- Arrive-early buffer (15 min) and minutes per pickup or meet stop (5 min) — both adjustable in Crew rules.
- Without a routing key, times are estimated (shown with ≈) at an adjustable average speed.

## 2026.11.09-d — Nov 9, 2026

**New**
- New History tab: every day's schedule is saved when you copy or send it — who was on each truck, for which job.
- Close out each job the next morning: Completed, Rained out or Cancelled, with a note and crew changes (sent home, no-show, swapped in).
- Month calendar with colored dots, a search box (person, client or town) and spreadsheet export for any date range.
- On a PC (Chrome or Edge): connect a history file once and it's kept up to date automatically.
- History is included in backups and kept forever.

## 2026.11.09-c — Nov 9, 2026

**New**
- “Download this app” button (How to tab and Crew rules) on the website version: saves a copy you can open on a computer without internet setup, named with its version number.

## 2026.11.09-b — Nov 9, 2026

**New**
- What's new: tap the version number at the top to see what changed. It also pops up once after each update.

## 2026.11.09-a — Nov 9, 2026

**New**
- Version number shown in the top bar on every screen.
- Separate delete choices in Crew rules → Delete data: today's crews, today's jobs & crews, all workers & crew rules, or everything.
- “Delete all workers…” on the Workers tab, with a “Save backup first” option.

## 2026.11.08-ai1 — Nov 8, 2026

**New**
- AI assistant (optional, needs a Claude API key): “Read job notes with AI” pulls trucks, crew size, requested and “don't send” people and key notes from calendar text.
- “Review with AI” checks the built crews, takes today's special instructions, and suggests fixes you can apply with one tap.
- “Don't send” list per job — those people are never put on that job.

**Fixed**
- Calendar notes are now kept in full (up to 1,500 characters) so nothing important is cut off.

## 2026.11.07-g — Nov 7, 2026

**New**
- Max distance from a crew lead's home to the job, with an optional limit per lead.
- “Pack & save for support”: one .zip with everything needed to troubleshoot a problem.
- A log of recent errors and actions, included in support packs.

**Fixed**
- Checkbox labels no longer wrap onto their own line on phones.

## 2026.11.07-c — Nov 7, 2026

**New**
- Requested crew: people named in a calendar event (e.g. “Req: Marcus, Lena”) are put on that job automatically. You can also pick them by hand.
- Option to include store & gas station lots (Walmart, Food Lion…) as meet spots, marked with a towing warning.

## 2026.11.07-b — Nov 7, 2026

**New**
- Workers are picked up at home if they live on the lead's way to the job, or meet the truck along the route.
- Workers are matched to the lead whose route passes closest to them.
- Optional meet spots: finds Park & Ride lots and public parking near the route.
- Schedule shows each worker's pickup or meet spot with a map link.

## 2026.11.07-a — Nov 7, 2026

**New**
- Backup & restore of all workers, leads and crew rules — move them to another phone or a newer version.
- Merge or replace when restoring.
- Export workers as a spreadsheet (CSV).

**Fixed**
- Saving files now works in the downloaded/website version (it used to only show text to copy).

## 2026.11.06 — Nov 6, 2026

**New**
- Every truck gets exactly one crew lead (they have the company truck), then workers.
- Jobs can need several trucks; set Trucks and People per truck on each job.
- Truck counts like “2 trucks” or “3 man crew” are read from the calendar.
- “Tonight” renamed to “Today”; calendar import picks today's jobs by default.

## 2026.11.03-b — Nov 3, 2026

**New**
- Import jobs from the Google Calendar export (.ics or .zip), choosing the day.
- Reads titles like “7a-Pine Electric/Chris Ward-Raeford, NC” into time, job and town; skips headings like “***Fayetteville Schedule***”.
- Finds job towns and worker home addresses on the map automatically.

## 2026.11.03 — Nov 3, 2026

**New**
- First version: workers with home locations, “can't work together” and “work well together” rules, build crews by distance, copy or download the schedule.
