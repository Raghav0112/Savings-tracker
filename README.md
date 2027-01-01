# Savings Tracker 💰

A small, dependency-free web app for saving up to buy the things you want.
Add a product, its total price and how many months you want to save over —
the app instantly tells you how much to save **every month** (and every week,
and the month you'll be done by).

Black background, neon everything. 🌌

## Features

- **Add a goal** — product name, total amount (₹), number of months, an
  optional already-saved amount, and an icon. Quick-pick chips for
  3 / 6 / 12 / 24 months, with a live preview of your monthly saving,
  weekly saving and finish month before you save.
- **Goal cards** — monthly & weekly amount, progress bar and %, amount
  saved, amount left, and how many monthly deposits remain.
- **Log deposits** — type an amount or use one-tap chips (monthly amount,
  weekly amount, or "finish it"). Full savings history per goal, with the
  option to delete a deposit.
- **Edit / delete goals**, and mark a fully-funded goal as **bought**
  (or move it back to saving).
- **Summary band** — total monthly commitment across all goals, saved so
  far, still to save, and overall progress.
- **Analysis page**
  - Overall progress, total saved, still to save, monthly commitment and
    amount saved this month
  - Savings-over-time chart with **6M / 12M / All** ranges
  - Goal-status donut (in progress / ready to buy / bought)
  - Saving streak (consecutive months with a deposit)
  - Projected date when all goals will be funded
  - Per-goal pace — **Ahead / On track / Behind / Ready to buy** — with
    projected finish dates
  - Recent deposits across all goals
- **Private by design** — everything is stored in your browser's
  `localStorage`. No account, no server, nothing is uploaded.
- **Responsive & mobile-first** — works nicely on a phone or desktop.

## How to run

No build step, no dependencies. Either:

1. **Just open it** — download/clone this repo and open `index.html`
   in any modern browser.
2. **Serve it locally** (optional):
   ```bash
   python3 -m http.server 8000
   # then visit http://localhost:8000
   ```
3. **GitHub Pages** — in the repository, go to
   *Settings → Pages → Build and deployment*, choose
   *Deploy from a branch*, pick the `main` branch and `/ (root)`,
   and save. The app will be live at
   `https://<your-username>.github.io/<repo-name>/`.

## Example

Want a ₹60,000 phone in 6 months?

> Save **₹10,000 every month** — about ₹2,308 a week — and you'll be
> done by the 6th month. Log each deposit as you go and watch the
> progress bar fill up.

## Tech

Plain HTML, CSS and JavaScript (`index.html`, `styles.css`, `app.js`).
Data persists in `localStorage` under the key `savings-tracker-v1`;
clearing your browser's site data resets the tracker.

## License

MIT — do whatever you like with it.
