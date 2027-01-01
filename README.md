# Savings Tracker 💰

A small, dependency-free web app for saving up to buy the things you want.
Add a product, its total price and how many months you want to save over —
the app instantly tells you how much to save **every month** (and every week,
and the month you'll be done by).

Black background, neon everything. 🌌

## Features

- **Add a goal** — product name, total amount (₹), number of months, an
  optional already-saved amount, a status, an icon, and a colour.
  Quick-pick chips for 3 / 6 / 12 / 24 months, with a live preview of
  your monthly saving, weekly saving and finish month before you save.
- **Manual status per product** — choose **🎯 On track to buy** (the
  default), **💭 Planning** (considering it, not actively saving yet),
  **⏸️ On hold**, **🛍️ Bought**, or **✕ Dropped** when adding
  or editing a goal, or change it anytime from the status dropdown on
  the goal card. Only on-track goals count toward the monthly
  commitment and still-to-save totals, and Add money is only offered
  for on-track goals; planning goals are slightly muted, on-hold and
  dropped goals are dimmed, and bought goals get a celebratory glow.
- **Unique colour per product** — every goal is automatically assigned
  its own distinct neon colour (never shared with another goal, even
  with lots of goals), shown on its card border/glow, icon, progress
  bar and Analysis rows. You can pick a different swatch or a custom
  colour in the add/edit form; a colour already used by another goal
  is automatically swapped for a unique one.
- **Goal cards** — monthly & weekly amount, progress bar and %, amount
  saved, amount left, and how many monthly deposits remain.
- **Log deposits** — type an amount or use one-tap chips (monthly amount,
  weekly amount, or "finish it"). Full savings history per goal, with the
  option to delete a deposit.
- **Edit / delete goals**, and mark a fully-funded goal as **bought**
  with one tap.
- **Summary band** — total monthly commitment across on-track goals,
  saved so far, still to save, and overall progress.
- **Analysis page**
  - Overall progress, total saved, still to save, monthly commitment and
    amount saved this month
  - Savings-over-time chart with **6M / 12M / All** ranges
  - Goal-status donut (on track to buy / planning / on hold / bought /
    dropped)
  - Saving streak (consecutive months with a deposit)
  - Projected date when all on-track goals will be funded
  - Per-goal pace — **Ahead / On track / Behind / Ready to buy** for
    on-track goals (planning, on-hold, bought and dropped goals show their
    status instead) — with projected finish dates, each row accented
    in that goal's unique colour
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
