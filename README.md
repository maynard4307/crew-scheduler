# Crew Scheduler

> **Working on this app (person or AI)? Start with [HANDOFF.md](HANDOFF.md)** — rules, architecture, how to ship, decisions.

Builds daily crews from the job calendar: one crew lead (with the company truck) per truck, workers picked up or met along the lead's route, requested crews, and can't-work-together rules.

Open it at **https://maynard4307.github.io/crew-scheduler/** and on a phone tap Share → Add to Home Screen.

Worker and job data stays on each device (browser storage). Use **Settings → Backup & restore → Save backup file** to move it between devices or versions, and save one regularly: the app reminds you after a week. Never commit backup or support-pack files to this repository.

To update: follow the release steps in HANDOFF.md §5 (run `node tests/checks.js` first).

Also hosted here (separate side project): the [Elf tracker maker](https://maynard4307.github.io/crew-scheduler/elf-tracker/), see `elf-tracker/README.md`.
