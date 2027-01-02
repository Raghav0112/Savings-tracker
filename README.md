# Savings & Expenses Tracker 💰🧾

A small, dependency-free web app with two trackers in one uniform design:

- **Savings** — add a product, its total price and how many months you
  want to save over, and the app instantly tells you how much to save
  **every month** (and every week, and the month you'll be done by).
- **Expenses** — two separate pages in the bottom navigation, like
  Tappy: **History** (filters, day groups, totals) and **Tap**, where
  you log everyday spending in seconds with a keypad: amount,
  category, date, note, done — saving lands you back on History.
  Credits (money in) supported too.
- **Analytics** — two separate analysis pages, **Savings Analysis**
  and **Expenses Analysis**, switched with a segmented control at the
  top of the Analytics tab. No Pro version, no paywall, everything
  unlocked. 🔓

Pure black background, dark-grey rounded cards and pills, white bold
headings — the same design system across every page, with each savings
goal's unique colour and each expense category's colour as accents.

## Features

### Savings
- **Add a goal** — product name, total amount (₹), number of months, an
  optional already-saved amount, a status, an icon, and a colour.
  Quick-pick chips for 3 / 6 / 12 / 24 months, with a live preview of
  your monthly saving, weekly saving and finish month before you save.
- **Manual status per product** — **🎯 On track to buy** (default),
  **💭 Planning**, **⏸️ On hold**, **🛍️ Bought**, or **✕ Dropped**,
  chosen when adding/editing or changed anytime from the goal card.
  Only on-track goals count toward the monthly commitment and
  still-to-save totals, and Add money is only offered for on-track goals.
- **Unique colour per product** — every goal is automatically assigned
  its own distinct colour (never shared with another goal, even with
  lots of goals), shown on its icon, progress bar and Savings Analysis rows.
  Pick a different swatch or a custom colour in the add/edit form; a
  colour already used by another goal is swapped for a unique one.
- **Goal cards** — monthly & weekly amount, progress bar and %, amount
  saved, amount left, and how many monthly deposits remain.
- **Log deposits** — type an amount or use one-tap chips (monthly
  amount, weekly amount, or "finish it"). Full savings history per
  goal, with the option to delete a deposit.
- **Edit / delete goals**, and mark a fully-funded goal as **bought**
  with one tap.
- **Summary cards** — monthly commitment across on-track goals, saved
  so far, still to save, and overall progress.

### Expenses
- **Separate History and Tap pages** — bottom navigation is
  **Savings · History · Tap · Analytics**. **History** is the expenses
  list; **Tap** (circled target icon) is the add-expense page with no
  heading or back button — just "How much?" and the keypad. Saving
  lands you on History with the new entry shown, and switching back
  to Tap always shows a fresh ₹0 form. A sliders icon at the top of
  History opens Expenses Analysis.
- **Tap keypad entry** — "How much?", a big ₹ amount, and a
  three-column numeric keypad (`1 2 3 / 4 5 6 / 7 8 9 / . 0 ←`) that
  fits one phone screen without scrolling (works with
  touch, mouse, and your physical keyboard: digits, `.`, Backspace,
  Enter to save). Save is grey until an amount is entered, then
  white. Double-tapping keys never zooms the page.
- **Categories with emoji + colour** — 🍔 Food, 🚕 Transport,
  🛍️ Shopping, 🎬 Entertainment, 🛒 Groceries, 🧾 Bills, 💊 Health,
  ✨ Other. The selected pill is outlined and tinted in its colour.
- **Today / Yesterday / Pick date**, an optional **note**, and a
  **Credit** toggle for money coming in (shown in green with a `+`).
- **History page** — filter pills **Today / This Week / This Month / All**
  (selected pill is white), entries grouped by day with day totals,
  category icon circles, notes and times, and a **Total** bar for the
  filtered period (credits offset expenses).
- **Edit any entry** — tap it to change amount, category, note, date
  or Credit, or delete it, in a bottom-sheet form.

### Analytics (unlocked, separate pages)
The **Analytics** tab opens an analysis area with a segmented switch
(**Savings Analysis | Expenses Analysis**, white selected pill) between
two separate pages; the last-selected page is remembered for the
session. There is also an **📈 Analysis** button in the Savings header
(opening Savings Analysis) and a sliders icon at the top of History
(opening Expenses Analysis).
- **Savings Analysis** — highlights (overall progress, total saved,
  still to save, monthly commitment, saved this month, saving streak,
  projected all-funded date), savings-over-time chart
  (**6M / 12M / All**), goal-status donut, per-goal pace
  (**Ahead / On track / Behind / Ready to buy**, or the goal's status)
  with projected finish dates, and recent deposits. Its own empty
  state shows until you add a goal.
- **Expenses Analysis** — spent this month, daily average, top
  category, net this month; **where it goes** category breakdown with
  amounts and %; **last-6-months** spending trend; **credits vs
  expenses** with net. Its own empty state shows until you log an
  expense.

### Design & data
- **Uniform, mobile-friendly design** — one-row, four-column bottom
  navigation (**Savings · History · Tap · Analytics**, with the two analysis
  pages under Analytics), pure black `#000`, dark-grey surfaces, very
  rounded pills and cards, white selected states, standard readable
  text sizes, safe-area-aware layout, and no double-tap zoom — on
  phone and laptop alike (content is centred with a max width on
  desktop).
- **Private by design** — everything is stored in your browser's
  `localStorage`. No account, no server, nothing is uploaded. Each
  browser/device has its own separate data.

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
> done by the 6th month. Meanwhile, tap in your daily expenses and
> check Expenses Analysis to see where the rest of your money goes,
> and Savings Analysis to watch the phone fund grow.

## Tech

Plain HTML, CSS and JavaScript (`index.html`, `styles.css`, `app.js`).
Data persists in `localStorage` under the key `savings-tracker-v1` as
`{ version: 2, goals: [...], expenses: [...] }`. Data saved by the
older savings-only version (a bare array of goals under the same key)
is migrated automatically — goals, statuses, colours and deposits are
preserved, and expenses simply start empty. Clearing your browser's
site data resets the tracker.

## License

MIT — do whatever you like with it.
