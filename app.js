"use strict";

/* Savings & Expenses Tracker — dependency-free, data in localStorage.
   Storage format v2: { version: 2, goals: [...], expenses: [...] }
   under the same key as v1 (which stored a bare array of goals), so
   existing savings goals migrate in place and keep working. */

const STORAGE_KEY = "savings-tracker-v1";

const ICONS = ["🎯", "✈️", "📱", "💻", "👟", "🎮", "🚗", "🏠", "⌚", "🎧", "📷", "🎁", "🚲", "💍", "🎸", "🏋️"];
/* Distinct hues, assigned in order; beyond these, extra hues are
   generated (golden-angle rotation) so no two goals ever share a colour. */
const PALETTE = [
  "#00e5ff", "#39ff88", "#ff2e9a", "#9d4dff", "#ffe600", "#ff8a00",
  "#2979ff", "#b6ff00", "#ff3b5c", "#00ffb3", "#e040fb", "#ff6e40",
];

/* Manual per-goal status. Only "on-track" goals count toward the
   monthly commitment and still-to-save totals. */
const STATUSES = [
  { key: "on-track", label: "On track to buy", emoji: "🎯", color: "#30d158" },
  { key: "planning", label: "Planning", emoji: "💭", color: "#b388ff" },
  { key: "on-hold", label: "On hold", emoji: "⏸️", color: "#ffd60a" },
  { key: "bought", label: "Bought", emoji: "🛍️", color: "#64d2ff" },
  { key: "dropped", label: "Dropped", emoji: "✕", color: "#ff453a" },
];
const STATUS_BY_KEY = Object.fromEntries(STATUSES.map((s) => [s.key, s]));

/* Expense categories, each with its own accent colour. */
const CATEGORIES = [
  { key: "food", label: "Food", emoji: "🍔", color: "#ff5a5a" },
  { key: "transport", label: "Transport", emoji: "🚕", color: "#2dd4bf" },
  { key: "shopping", label: "Shopping", emoji: "🛍️", color: "#eab308" },
  { key: "entertainment", label: "Entertainment", emoji: "🎬", color: "#f97316" },
  { key: "groceries", label: "Groceries", emoji: "🛒", color: "#22c55e" },
  { key: "bills", label: "Bills", emoji: "🧾", color: "#38bdf8" },
  { key: "health", label: "Health", emoji: "💊", color: "#f472b6" },
  { key: "other", label: "Other", emoji: "✨", color: "#a78bfa" },
];
const CATEGORY_BY_KEY = Object.fromEntries(CATEGORIES.map((c) => [c.key, c]));

function categoryOf(expense) {
  return CATEGORY_BY_KEY[expense.category] || CATEGORY_BY_KEY.other;
}

/* Older saved data used "saving" / "bought"; map everything gracefully. */
function normalizeStatus(status) {
  switch (String(status || "").toLowerCase()) {
    case "on-track": case "saving": case "active":
    case "in-progress": case "in progress": case "ready":
      return "on-track";
    case "planning": case "planned": case "considering":
      return "planning";
    case "on-hold": case "on hold": case "hold": case "paused":
      return "on-hold";
    case "bought": case "purchased":
      return "bought";
    case "dropped": case "cancelled": case "canceled":
      return "dropped";
    default:
      return "on-track";
  }
}

function statusOf(goal) { return STATUS_BY_KEY[normalizeStatus(goal.status)]; }
function isOnTrack(goal) { return normalizeStatus(goal.status) === "on-track"; }

/* ---------------- unique goal colours ---------------- */

function normalizeColor(color) {
  if (typeof color !== "string") return null;
  const match = color.trim().toLowerCase().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (!match) return null;
  const hex = match[1];
  return "#" + (hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex);
}

function hueOfHex(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  let hue;
  if (max === r) hue = ((g - b) / d) % 6;
  else if (max === g) hue = (b - r) / d + 2;
  else hue = (r - g) / d + 4;
  return ((hue * 60) + 360) % 360;
}

function hslToHex(hue, saturation, lightness) {
  const s = saturation / 100, l = lightness / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let rgb;
  if (hue < 60) rgb = [c, x, 0];
  else if (hue < 120) rgb = [x, c, 0];
  else if (hue < 180) rgb = [0, c, x];
  else if (hue < 240) rgb = [0, x, c];
  else if (hue < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return "#" + rgb.map((v) => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("");
}

/* First unused palette colour, else a golden-angle hue far from used hues. */
function nextUniqueColor(existingGoals, excludeId) {
  const used = new Set();
  (existingGoals || []).forEach((g) => {
    if (excludeId && g.id === excludeId) return;
    const color = normalizeColor(g.color);
    if (color) used.add(color);
  });
  for (const color of PALETTE) if (!used.has(color)) return color;
  const usedHues = [...used].map(hueOfHex);
  for (const minGap of [18, 12, 8, 4, 0]) {
    for (let k = 1; k <= 720; k++) {
      const hue = (k * 137.508) % 360;
      const candidate = hslToHex(hue, 100, 62);
      if (used.has(candidate)) continue;
      const farEnough = usedHues.every((h) => {
        const diff = Math.abs(h - hue) % 360;
        return Math.min(diff, 360 - diff) >= minGap;
      });
      if (farEnough) return candidate;
    }
  }
  return hslToHex((used.size * 137.508) % 360, 100, 62);
}

/* Migrate goals in place: statuses + unique colours. Never drops data. */
function normalizeGoals(list) {
  let changed = false;
  const seenColors = new Set();
  list.forEach((goal) => {
    const status = normalizeStatus(goal.status);
    if (goal.status !== status) { goal.status = status; changed = true; }
    if (!Array.isArray(goal.deposits)) { goal.deposits = []; changed = true; }
    const color = normalizeColor(goal.color);
    if (!color || seenColors.has(color)) {
      goal.color = nextUniqueColor([...seenColors].map((c) => ({ color: c })));
      changed = true;
    } else if (goal.color !== color) {
      goal.color = color; changed = true;
    }
    seenColors.add(goal.color);
  });
  return changed;
}

/* ---------------- expenses: pure helpers ---------------- */

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function normalizeExpense(raw) {
  if (!raw || typeof raw !== "object") return null;
  const amount = Number(raw.amount);
  if (!(amount > 0)) return null;
  const date = new Date(raw.date);
  if (Number.isNaN(date.getTime())) return null;
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : makeId(),
    amount,
    category: CATEGORY_BY_KEY[raw.category] ? raw.category : "other",
    note: typeof raw.note === "string" ? raw.note.slice(0, 80) : "",
    credit: Boolean(raw.credit),
    date: date.toISOString(),
  };
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/* Calendar week starting Monday. */
function startOfWeek(date) {
  const day = startOfDay(date);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return day;
}

function expenseInPeriod(expense, filter, now) {
  const when = new Date(expense.date);
  switch (filter) {
    case "today":
      return startOfDay(when).getTime() === startOfDay(now).getTime();
    case "week": {
      const start = startOfWeek(now);
      return when >= start && when < new Date(start.getTime() + 7 * 864e5);
    }
    case "month":
      return when.getFullYear() === now.getFullYear() && when.getMonth() === now.getMonth();
    default:
      return true;
  }
}

function filterExpenses(list, filter, now) {
  return (list || []).filter((e) => expenseInPeriod(e, filter, now || new Date()));
}

/* spent = money out, credits = money in, net = credits − spent. */
function expenseTotals(list) {
  let spent = 0, credits = 0;
  (list || []).forEach((e) => {
    if (e.credit) credits += Number(e.amount || 0);
    else spent += Number(e.amount || 0);
  });
  return { spent, credits, net: credits - spent, count: (list || []).length };
}

/* Debit breakdown by category, biggest first, with % of total spent. */
function categoryBreakdown(list) {
  const byKey = new Map();
  let total = 0;
  (list || []).forEach((e) => {
    if (e.credit) return;
    const cat = categoryOf(e);
    byKey.set(cat.key, (byKey.get(cat.key) || 0) + Number(e.amount || 0));
    total += Number(e.amount || 0);
  });
  return [...byKey.entries()]
    .map(([key, amount]) => ({
      category: CATEGORY_BY_KEY[key],
      amount,
      pct: total ? Math.round((amount / total) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

/* Totals for each of the last `months` calendar months, oldest first. */
function monthlySpending(list, now, months) {
  const count = months || 6;
  const result = [];
  for (let i = count - 1; i >= 0; i--) {
    const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const inMonth = (list || []).filter((e) => {
      const when = new Date(e.date);
      return when.getFullYear() === monthDate.getFullYear() &&
        when.getMonth() === monthDate.getMonth();
    });
    const t = expenseTotals(inMonth);
    result.push({ date: monthDate, spent: t.spent, credits: t.credits, net: t.net });
  }
  return result;
}

/* ---------------- stored state ---------------- */

/* Parse localStorage content into { goals, expenses, migrated }.
   v1 stored a bare array of goals; v2 stores { version, goals, expenses }. */
function parseStoredState(raw) {
  const empty = { goals: [], expenses: [], migrated: false };
  if (!raw) return empty;
  let parsed;
  try { parsed = JSON.parse(raw); } catch (err) { return empty; }
  let rawGoals, rawExpenses, migrated = false;
  if (Array.isArray(parsed)) {
    rawGoals = parsed; rawExpenses = []; migrated = true;
  } else if (parsed && typeof parsed === "object") {
    rawGoals = Array.isArray(parsed.goals) ? parsed.goals : [];
    rawExpenses = Array.isArray(parsed.expenses) ? parsed.expenses : [];
    if (parsed.version !== 2) migrated = true;
  } else {
    return empty;
  }
  const goals = rawGoals.filter((g) => g && typeof g.name === "string" && Number(g.target) > 0);
  const expenses = rawExpenses.map(normalizeExpense).filter(Boolean);
  if (normalizeGoals(goals)) migrated = true;
  return { goals, expenses, migrated };
}

const IS_BROWSER = typeof document !== "undefined" && typeof localStorage !== "undefined";

let goals = [];
let expenses = [];
let stateMigrated = false;
if (IS_BROWSER) {
  const loaded = parseStoredState(localStorage.getItem(STORAGE_KEY));
  goals = loaded.goals;
  expenses = loaded.expenses;
  stateMigrated = loaded.migrated;
}

let activeTab = "savings";
/* Which separate analysis page is showing; remembered for the session. */
let activeAnalysisPage = "savings";
if (IS_BROWSER) {
  try {
    const savedAnalysisPage = sessionStorage.getItem("savings-tracker-analysis-page");
    if (savedAnalysisPage === "savings" || savedAnalysisPage === "expenses") {
      activeAnalysisPage = savedAnalysisPage;
    }
  } catch (err) { /* session storage unavailable — default to savings */ }
}
let chartRange = "12";
let expenseFilter = "month";
let selectedIcon = ICONS[0];
let selectedColor = PALETTE[0];
let openDepositId = null;
let openHistoryId = null;
let toastTimer = null;

const entry = { amountStr: "", category: "food", dateChoice: "today", pickedDate: "", credit: false };
let editCategory = "food";
let editCredit = false;

function saveState() {
  if (!IS_BROWSER) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, goals, expenses }));
  } catch (err) {
    showToast("Could not save — browser storage is unavailable.");
  }
}

/* ---------------- formatting & dates ---------------- */

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
});
const inrExact = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR",
  minimumFractionDigits: 0, maximumFractionDigits: 2,
});

function money(amount) {
  return Number.isInteger(amount) ? inr.format(amount) : inrExact.format(amount);
}

/* Net-spend display: positive = spent overall, negative = money in. */
function netMoney(netSpend) {
  return netSpend < 0 ? "+" + money(Math.abs(netSpend)) : money(netSpend);
}

function monthLabel(date) {
  return date.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}
function fullDate(iso) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
  });
}
function timeLabel(iso) {
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "numeric", minute: "2-digit", hour12: true,
  });
}
function startOfMonth(date) { return new Date(date.getFullYear(), date.getMonth(), 1); }
function addMonths(date, count) { return new Date(date.getFullYear(), date.getMonth() + count, 1); }
function monthKey(date) { return date.getFullYear() * 12 + date.getMonth(); }

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* ---------------- savings: derived values ---------------- */

function monthlyAmount(goal) { return Math.ceil(goal.target / goal.months); }
function weeklyAmount(goal) { return Math.round((monthlyAmount(goal) * 12) / 52); }
function savedAmount(goal) {
  return (goal.deposits || []).reduce((sum, d) => sum + Number(d.amount || 0), 0);
}
function remainingAmount(goal) { return Math.max(0, goal.target - savedAmount(goal)); }
function progressPct(goal) {
  if (!goal.target) return 0;
  return Math.min(100, Math.round((savedAmount(goal) / goal.target) * 100));
}
function depositsLeft(goal) {
  const remaining = remainingAmount(goal);
  return remaining <= 0 ? 0 : Math.ceil(remaining / monthlyAmount(goal));
}
function isReady(goal) { return isOnTrack(goal) && savedAmount(goal) >= goal.target; }
function projectedFinish(goal) {
  const left = depositsLeft(goal);
  if (left <= 0) return startOfMonth(new Date());
  return addMonths(startOfMonth(new Date()), left - 1);
}
function fullMonthsElapsed(goal) {
  const created = new Date(goal.createdAt);
  const now = new Date();
  let elapsed = monthKey(now) - monthKey(created);
  if (now.getDate() < created.getDate()) elapsed -= 1;
  return Math.max(0, elapsed);
}
function paceOf(goal) {
  const status = statusOf(goal);
  if (status.key !== "on-track") return { key: status.key, label: status.label };
  if (isReady(goal)) return { key: "ready", label: "Ready to buy" };
  const elapsed = fullMonthsElapsed(goal);
  const monthsCovered = savedAmount(goal) / monthlyAmount(goal);
  if (monthsCovered >= elapsed + 1 - 0.001) return { key: "ahead", label: "Ahead" };
  if (monthsCovered < elapsed - 0.001) return { key: "behind", label: "Behind" };
  return { key: "ontrack", label: "On track" };
}

function totals() {
  const totalTarget = goals.reduce((s, g) => s + g.target, 0);
  const totalSaved = goals.reduce((s, g) => s + savedAmount(g), 0);
  const stillToSave = goals.filter(isOnTrack)
    .reduce((s, g) => s + remainingAmount(g), 0);
  const monthlyCommitment = goals
    .filter((g) => isOnTrack(g) && remainingAmount(g) > 0)
    .reduce((s, g) => s + monthlyAmount(g), 0);
  const now = new Date();
  const savedThisMonth = goals.reduce((s, g) => s + (g.deposits || [])
    .filter((d) => monthKey(new Date(d.date)) === monthKey(now))
    .reduce((a, d) => a + Number(d.amount || 0), 0), 0);
  const overallPct = totalTarget
    ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;
  return { totalTarget, totalSaved, stillToSave, monthlyCommitment, savedThisMonth, overallPct };
}

function savingStreak() {
  const monthsWithDeposit = new Set();
  goals.forEach((g) => (g.deposits || [])
    .forEach((d) => monthsWithDeposit.add(monthKey(new Date(d.date)))));
  if (!monthsWithDeposit.size) return 0;
  let cursor = monthKey(new Date());
  if (!monthsWithDeposit.has(cursor)) cursor -= 1;
  let streak = 0;
  while (monthsWithDeposit.has(cursor)) { streak += 1; cursor -= 1; }
  return streak;
}

function allFundedLabel() {
  if (!goals.length) return "—";
  const pending = goals.filter((g) => isOnTrack(g) && remainingAmount(g) > 0);
  if (!pending.length) {
    if (goals.some(isReady)) return "Ready now 🎉";
    if (goals.every((g) => normalizeStatus(g.status) === "bought")) return "All bought 🎉";
    return "No active goals";
  }
  const latest = pending.map(projectedFinish).sort((a, b) => b - a)[0];
  return monthLabel(latest);
}

/* ---------------- rendering: savings ---------------- */

const $ = (id) => document.getElementById(id);

function renderSummary() {
  const t = totals();
  $("summaryMonthly").textContent = money(t.monthlyCommitment);
  $("summaryMonthlySub").textContent = goals.length
    ? "across " + goals.filter((g) => isOnTrack(g) && remainingAmount(g) > 0).length + " on-track goal(s)"
    : "across all your goals";
  $("summarySaved").textContent = money(t.totalSaved);
  $("summarySavedSub").textContent = "of " + money(t.totalTarget) + " total";
  $("summaryRemaining").textContent = money(t.stillToSave);
  $("summaryRemainingSub").textContent =
    t.stillToSave > 0 ? "keep going, one month at a time"
    : goals.some(isOnTrack) ? "all on-track goals funded 🎉"
    : goals.length ? "no on-track goals right now"
    : "you've got this";
  $("summaryProgress").textContent = t.overallPct + "%";
  $("summaryProgressBar").style.width = t.overallPct + "%";
  $("summaryProgressBarWrap").setAttribute("aria-valuenow", String(t.overallPct));
}

function goalCardHtml(goal) {
  const saved = savedAmount(goal);
  const remaining = remainingAmount(goal);
  const pct = progressPct(goal);
  const ready = isReady(goal);
  const status = statusOf(goal);
  const badge = ready
    ? '<span class="badge badge-ready">Ready to buy 🎉</span>'
    : '<span class="badge badge-status-' + status.key + '">' + status.emoji + " " + status.label + "</span>";
  const statusSelect =
    '<label class="status-picker"><span>Status</span>' +
    '<select data-status-select="' + goal.id + '" aria-label="Status for ' + escapeHtml(goal.name) + '">' +
    STATUSES.map((s) =>
      '<option value="' + s.key + '"' + (s.key === status.key ? " selected" : "") + ">" +
      s.emoji + " " + s.label + "</option>").join("") +
    "</select></label>";

  const deposits = [...(goal.deposits || [])].sort((a, b) => new Date(b.date) - new Date(a.date));
  const historyHtml = deposits.length
    ? "<ul>" + deposits.map((d) =>
        "<li>" +
        '<span class="dep-amount">+' + money(Number(d.amount)) + "</span>" +
        '<span class="dep-date">' + fullDate(d.date) +
        (d.note ? ' <span class="dep-note">(' + escapeHtml(d.note) + ")</span>" : "") +
        "</span>" +
        '<button class="icon-btn" type="button" data-action="delete-deposit" data-goal="' + goal.id +
        '" data-deposit="' + d.id + '" aria-label="Delete this deposit">🗑</button>' +
        "</li>").join("") + "</ul>"
    : '<p class="history-empty">No deposits yet — log your first one above.</p>';

  const depositForm =
    status.key === "on-track" && openDepositId === goal.id
      ? '<form class="deposit-form" data-deposit-form="' + goal.id + '">' +
        '<input type="number" name="amount" min="1" step="any" inputmode="decimal" placeholder="Amount saved (₹)" aria-label="Deposit amount in rupees" required />' +
        '<button class="btn btn-primary btn-small" type="submit">Save deposit</button>' +
        '<div class="quick-deposit">' +
        '<button class="chip" type="button" data-action="quick-deposit" data-goal="' + goal.id + '" data-amount="' + monthlyAmount(goal) + '">Monthly ' + money(monthlyAmount(goal)) + "</button>" +
        '<button class="chip" type="button" data-action="quick-deposit" data-goal="' + goal.id + '" data-amount="' + weeklyAmount(goal) + '">Weekly ' + money(weeklyAmount(goal)) + "</button>" +
        (remaining > 0
          ? '<button class="chip" type="button" data-action="quick-deposit" data-goal="' + goal.id + '" data-amount="' + remaining + '">Finish it ' + money(remaining) + "</button>"
          : "") +
        "</div></form>"
      : "";

  return (
    '<article class="goal-card is-' + status.key + (ready ? " is-ready" : "") +
    '" style="--accent:' + goal.color + '">' +
    '<div class="goal-head">' +
    '<div class="goal-icon" aria-hidden="true">' + escapeHtml(goal.icon || "🎯") + "</div>" +
    '<div class="goal-title"><h3>' + escapeHtml(goal.name) + "</h3>" +
    "<p>" + money(goal.target) + " · " + goal.months + (goal.months === 1 ? " month" : " months") +
    (status.key === "on-track" ? " · done by " + monthLabel(projectedFinish(goal))
      : status.key === "planning" ? " · considering it, not saving yet"
      : status.key === "on-hold" ? " · paused" : "") +
    "</p>" + badge + "</div>" +
    '<div class="goal-actions">' +
    '<button class="icon-btn" type="button" data-action="edit-goal" data-goal="' + goal.id + '" aria-label="Edit ' + escapeHtml(goal.name) + '">✏️</button>' +
    '<button class="icon-btn" type="button" data-action="delete-goal" data-goal="' + goal.id + '" aria-label="Delete ' + escapeHtml(goal.name) + '">🗑</button>' +
    "</div></div>" +
    statusSelect +
    '<div class="goal-monthly"><strong>' + money(monthlyAmount(goal)) + "</strong><span>/ month</span>" +
    "<span>· " + money(weeklyAmount(goal)) + " / week</span>" +
    (status.key === "on-track" ? "" : '<span class="goal-monthly-note">not counted in monthly total</span>') +
    "</div>" +
    '<div class="goal-progress">' +
    '<div class="progress-track" role="progressbar" aria-label="Progress for ' + escapeHtml(goal.name) +
    '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '">' +
    '<div class="progress-fill" style="width:' + pct + '%"></div></div>' +
    '<div class="goal-progress-meta"><span><strong>' + money(saved) + "</strong> saved</span>" +
    "<span>" + pct + "%</span>" +
    "<span><strong>" + money(remaining) + "</strong> to go</span></div></div>" +
    '<div class="goal-meta">' +
    "<div><span>Target</span><strong>" + money(goal.target) + "</strong></div>" +
    "<div><span>Left</span><strong>" + money(remaining) + "</strong></div>" +
    "<div><span>Deposits left</span><strong>" + depositsLeft(goal) + "</strong></div>" +
    "</div>" +
    depositForm +
    '<div class="goal-buttons">' +
    (status.key === "on-track"
      ? '<button class="btn btn-primary btn-small" type="button" data-action="toggle-deposit" data-goal="' + goal.id + '">＋ Add money</button>'
      : "") +
    '<button class="btn btn-outline btn-small" type="button" data-action="toggle-history" data-goal="' + goal.id + '">' +
    (openHistoryId === goal.id ? "Hide history" : "History (" + deposits.length + ")") + "</button>" +
    (ready
      ? '<button class="btn btn-outline btn-small" type="button" data-action="mark-bought" data-goal="' + goal.id + '">Mark as bought 🛍️</button>'
      : "") +
    "</div>" +
    (openHistoryId === goal.id
      ? '<div class="history"><h4>Savings history</h4>' + historyHtml + "</div>"
      : "") +
    "</article>"
  );
}

function renderGoals() {
  $("emptyState").hidden = goals.length > 0;
  $("goalsGrid").innerHTML = goals.map(goalCardHtml).join("");
}

/* ---------------- rendering: expenses history ---------------- */

function dayHeading(date, now) {
  if (startOfDay(date).getTime() === startOfDay(now).getTime()) return "Today";
  const yesterday = startOfDay(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (startOfDay(date).getTime() === yesterday.getTime()) return "Yesterday";
  return date.toLocaleDateString("en-IN", {
    weekday: "long", day: "numeric", month: "short",
    ...(date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

function renderExpenses() {
  const now = new Date();
  document.querySelectorAll("[data-expense-filter]").forEach((btn) =>
    btn.classList.toggle("is-active", btn.dataset.expenseFilter === expenseFilter));

  const visible = filterExpenses(expenses, expenseFilter, now)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  $("expensesEmpty").hidden = visible.length > 0;
  $("expensesTotalBar").hidden = visible.length === 0;

  const groups = new Map();
  visible.forEach((expense) => {
    const key = startOfDay(new Date(expense.date)).toISOString();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(expense);
  });

  $("expensesList").innerHTML = [...groups.values()].map((dayExpenses) => {
    const dayDate = new Date(dayExpenses[0].date);
    const dayTotals = expenseTotals(dayExpenses);
    const dayNetSpend = dayTotals.spent - dayTotals.credits;
    const rows = dayExpenses.map((expense) => {
      const cat = categoryOf(expense);
      return (
        '<button type="button" class="expense-row" data-action="edit-expense" data-expense="' +
        expense.id + '" style="--accent:' + cat.color + '" aria-label="Edit ' +
        escapeHtml(cat.label) + " " + money(expense.amount) + '">' +
        '<span class="expense-icon" aria-hidden="true">' + cat.emoji + "</span>" +
        '<span class="expense-main"><span class="expense-cat">' + cat.label + "</span>" +
        (expense.note
          ? '<span class="expense-note">' + escapeHtml(expense.note) + "</span>"
          : expense.credit ? '<span class="expense-note">Credit</span>' : "") +
        "</span>" +
        '<span class="expense-side"><span class="expense-amount' +
        (expense.credit ? " is-credit" : "") + '">' +
        (expense.credit ? "+" : "") + money(expense.amount) + "</span>" +
        '<span class="expense-time">' + timeLabel(expense.date) + "</span></span>" +
        "</button>"
      );
    }).join("");
    return (
      '<div class="day-head"><span>' + dayHeading(dayDate, now) + "</span>" +
      '<span class="day-total' + (dayNetSpend < 0 ? " is-credit" : "") + '">' +
      netMoney(dayNetSpend) + "</span></div>" + rows
    );
  }).join("");

  const t = expenseTotals(visible);
  const netSpend = t.spent - t.credits;
  const totalEl = $("expensesTotal");
  totalEl.textContent = netMoney(netSpend);
  totalEl.classList.toggle("is-credit", netSpend < 0);
}

/* ---------------- category pills (shared) ---------------- */

function categoryPillsHtml(selectedKey, dataAttr) {
  return CATEGORIES.map((cat) =>
    '<button type="button" class="category-pill' +
    (cat.key === selectedKey ? " is-selected" : "") +
    '" role="radio" aria-checked="' + (cat.key === selectedKey) + '" ' +
    dataAttr + '="' + cat.key + '" style="--accent:' + cat.color + '">' +
    '<span class="cat-emoji" aria-hidden="true">' + cat.emoji + "</span>" +
    cat.label + "</button>").join("");
}

/* ---------------- expense entry (keypad) ---------------- */

function entryAmountValue() {
  const value = Number(entry.amountStr);
  return Number.isFinite(value) ? value : 0;
}

function renderEntry() {
  $("entryCategories").innerHTML = categoryPillsHtml(entry.category, "data-entry-category");
  document.querySelectorAll("[data-entry-date]").forEach((btn) =>
    btn.classList.toggle("is-active", btn.dataset.entryDate === entry.dateChoice));
  $("entryDateInput").hidden = entry.dateChoice !== "pick";
  if (entry.pickedDate) $("entryDateInput").value = entry.pickedDate;

  const amount = entryAmountValue();
  const display = entry.amountStr === "" ? "0" : entry.amountStr;
  const amountEl = $("entryAmount");
  amountEl.textContent = "₹ " + display;
  amountEl.classList.toggle("is-credit", entry.credit);

  const creditBtn = $("entryCreditToggle");
  creditBtn.classList.toggle("is-on", entry.credit);
  creditBtn.setAttribute("aria-pressed", String(entry.credit));

  $("entrySaveBtn").disabled = !(amount > 0);
}

function openExpenseEntry() {
  entry.amountStr = "";
  entry.category = "food";
  entry.dateChoice = "today";
  entry.pickedDate = "";
  entry.credit = false;
  $("entryNote").value = "";
  $("entryNote").hidden = true;
  $("entryAddNoteBtn").hidden = false;
  renderEntry();
  selectTab("tap");
}

/* After saving (or Esc), land on History like the video. */
function goToHistory() {
  selectTab("history");
}

function pressKey(key) {
  if (key === "back") {
    entry.amountStr = entry.amountStr.slice(0, -1);
  } else if (key === ".") {
    if (!entry.amountStr.includes(".")) {
      entry.amountStr = (entry.amountStr === "" ? "0" : entry.amountStr) + ".";
    }
  } else if (/^[0-9]$/.test(key)) {
    const [whole, decimals] = entry.amountStr.split(".");
    if (decimals !== undefined && decimals.length >= 2) return;
    if (decimals === undefined && whole.replace(/^0+/, "").length >= 9) return;
    entry.amountStr = entry.amountStr === "0" ? key : entry.amountStr + key;
  }
  renderEntry();
}

function entryDate() {
  const now = new Date();
  if (entry.dateChoice === "yesterday") {
    const date = new Date(now);
    date.setDate(date.getDate() - 1);
    return date;
  }
  if (entry.dateChoice === "pick" && entry.pickedDate) {
    const [y, m, d] = entry.pickedDate.split("-").map(Number);
    return new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds());
  }
  return now;
}

function saveEntryExpense() {
  const amount = entryAmountValue();
  if (!(amount > 0)) return;
  const expense = {
    id: makeId(),
    amount: Math.round(amount * 100) / 100,
    category: entry.category,
    note: $("entryNote").value.trim().slice(0, 80),
    credit: entry.credit,
    date: entryDate().toISOString(),
  };
  expenses.unshift(expense);
  saveState();
  render();
  goToHistory();
  const cat = categoryOf(expense);
  showToast(
    (expense.credit ? "Credit added: +" : "Added ") + money(expense.amount) +
    " · " + cat.emoji + " " + cat.label
  );
}

/* ---------------- edit expense sheet ---------------- */

function renderEditExpense() {
  $("expenseCategories").innerHTML = categoryPillsHtml(editCategory, "data-edit-category");
  const creditBtn = $("expenseCreditToggle");
  creditBtn.classList.toggle("is-on", editCredit);
  creditBtn.setAttribute("aria-pressed", String(editCredit));
}

function openExpenseModal(expense) {
  $("expenseId").value = expense.id;
  $("expenseAmount").value = expense.amount;
  $("expenseNote").value = expense.note || "";
  const date = new Date(expense.date);
  const pad = (n) => String(n).padStart(2, "0");
  $("expenseDate").value =
    date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  editCategory = categoryOf(expense).key;
  editCredit = Boolean(expense.credit);
  $("expenseFormError").hidden = true;
  renderEditExpense();
  $("expenseModal").hidden = false;
}

function closeExpenseModal() { $("expenseModal").hidden = true; }

function submitExpenseForm(event) {
  event.preventDefault();
  const id = $("expenseId").value;
  const expense = expenses.find((e) => e.id === id);
  if (!expense) { closeExpenseModal(); return; }
  const amount = Number($("expenseAmount").value);
  const error = $("expenseFormError");
  if (!(amount > 0)) {
    error.textContent = "Enter an amount greater than ₹0.";
    error.hidden = false;
    return;
  }
  error.hidden = true;
  expense.amount = Math.round(amount * 100) / 100;
  expense.category = editCategory;
  expense.credit = editCredit;
  expense.note = $("expenseNote").value.trim().slice(0, 80);
  const dateValue = $("expenseDate").value;
  if (dateValue) {
    const [y, m, d] = dateValue.split("-").map(Number);
    const old = new Date(expense.date);
    expense.date = new Date(y, m - 1, d, old.getHours(), old.getMinutes(), old.getSeconds())
      .toISOString();
  }
  saveState();
  closeExpenseModal();
  render();
  showToast("Expense updated.");
}

function deleteCurrentExpense() {
  const id = $("expenseId").value;
  const expense = expenses.find((e) => e.id === id);
  if (!expense) { closeExpenseModal(); return; }
  if (!confirm("Delete this " + categoryOf(expense).label + " entry of " + money(expense.amount) + "?")) return;
  expenses = expenses.filter((e) => e.id !== id);
  saveState();
  closeExpenseModal();
  render();
  showToast("Expense deleted.");
}

/* ---------------- rendering: analytics — spending ---------------- */

function breakdownBarHtml(name, emoji, amount, pct, color, valueText) {
  return (
    '<div class="breakdown-row" style="--accent:' + color + '">' +
    '<div class="breakdown-head"><span class="bd-name">' +
    (emoji ? emoji + " " : "") + escapeHtml(name) + "</span>" +
    '<span class="bd-value"><strong>' + money(amount) + "</strong> · " + pct + "%</span></div>" +
    '<div class="breakdown-bar"><div class="breakdown-fill" style="width:' +
    Math.max(pct, amount > 0 ? 2 : 0) + '%"></div></div>' +
    (valueText ? '<p class="panel-note">' + valueText + "</p>" : "") +
    "</div>"
  );
}

function renderSpendingAnalytics() {
  const now = new Date();
  const hasExpenses = expenses.length > 0;
  $("spendingEmpty").hidden = hasExpenses;
  $("spendingContent").hidden = !hasExpenses;
  if (!hasExpenses) return;

  const thisMonth = filterExpenses(expenses, "month", now);
  const t = expenseTotals(thisMonth);
  const breakdown = categoryBreakdown(thisMonth);
  const top = breakdown[0];

  $("spentThisMonth").textContent = money(t.spent);
  $("spentThisMonthSub").textContent =
    monthLabel(now) + " · " + thisMonth.filter((e) => !e.credit).length + " expense(s)";
  $("dailyAverage").textContent = money(Math.round(t.spent / now.getDate()));
  $("topCategory").textContent = top ? top.category.emoji + " " + top.category.label : "—";
  $("topCategorySub").textContent = top
    ? money(top.amount) + " · " + top.pct + "% of spending"
    : "no spending this month";
  const netEl = $("netThisMonth");
  netEl.textContent = (t.net > 0 ? "+" : t.net < 0 ? "−" : "") + money(Math.abs(t.net));
  netEl.style.color = t.net > 0 ? "var(--green)" : t.net < 0 ? "var(--red)" : "";
  $("netThisMonthSub").textContent =
    money(t.credits) + " in − " + money(t.spent) + " out";

  $("categoryBreakdown").innerHTML = breakdown.length
    ? breakdown.map((row) =>
        breakdownBarHtml(row.category.label, row.category.emoji, row.amount, row.pct, row.category.color)
      ).join("")
    : '<p class="history-empty">No spending this month yet.</p>';

  const trend = monthlySpending(expenses, now, 6);
  const maxSpent = Math.max.apply(null, trend.map((m) => m.spent).concat([0]));
  $("spendingTrend").innerHTML = trend.map((m, i) => {
    const heightPct = maxSpent ? Math.round((m.spent / maxSpent) * 100) : 0;
    return (
      '<div class="trend-col' + (i === trend.length - 1 ? " is-current" : "") + '">' +
      '<span class="trend-value">' + (m.spent ? money(m.spent) : "") + "</span>" +
      '<div class="trend-bar" style="height:' +
      Math.max(Math.round(heightPct * 1.1), m.spent ? 5 : 3) +
      'px" title="' + monthLabel(m.date) + ": " + money(m.spent) + ' spent"></div>' +
      '<span class="trend-label">' +
      m.date.toLocaleDateString("en-IN", { month: "short" }) + "</span></div>"
    );
  }).join("");
  const trendTotal = trend.reduce((s, m) => s + m.spent, 0);
  $("spendingTrendNote").textContent =
    "Total spent over the last 6 months: " + money(trendTotal) +
    " (average " + money(Math.round(trendTotal / 6)) + " a month).";

  const vsTotal = t.credits + t.spent;
  const creditPct = vsTotal ? Math.round((t.credits / vsTotal) * 100) : 0;
  const spentPct = vsTotal ? 100 - creditPct : 0;
  $("creditsVsExpenses").innerHTML =
    '<div class="vs-row">' +
    breakdownBarHtml("Credits (money in)", "💚", t.credits, creditPct, "#30d158") +
    "</div>" +
    '<div class="vs-row">' +
    breakdownBarHtml("Expenses (money out)", "💸", t.spent, spentPct, "#ff5a5a") +
    "</div>" +
    '<p class="panel-note">Net this month: <strong>' +
    (t.net >= 0 ? "+" : "−") + money(Math.abs(t.net)) + "</strong>" +
    (t.net >= 0 ? " — more came in than went out 🎉" : " — spending is ahead of credits.") +
    "</p>";
}

/* ---------------- rendering: analytics — savings ---------------- */

function chartData() {
  const now = startOfMonth(new Date());
  let start;
  if (chartRange === "all") {
    const times = [];
    goals.forEach((g) => {
      times.push(new Date(g.createdAt).getTime());
      (g.deposits || []).forEach((d) => times.push(new Date(d.date).getTime()));
    });
    start = times.length ? startOfMonth(new Date(Math.min.apply(null, times))) : addMonths(now, -11);
    if (monthKey(now) - monthKey(start) < 5) start = addMonths(now, -5);
  } else {
    start = addMonths(now, -(Number(chartRange) - 1));
  }
  const months = [];
  for (let d = new Date(start); monthKey(d) <= monthKey(now); d = addMonths(d, 1)) {
    months.push(new Date(d));
  }
  const allDeposits = [];
  goals.forEach((g) => (g.deposits || []).forEach((d) => allDeposits.push(d)));
  return months.map((monthDate) => {
    const key = monthKey(monthDate);
    const cumulative = allDeposits
      .filter((d) => monthKey(new Date(d.date)) <= key)
      .reduce((s, d) => s + Number(d.amount || 0), 0);
    const inMonth = allDeposits
      .filter((d) => monthKey(new Date(d.date)) === key)
      .reduce((s, d) => s + Number(d.amount || 0), 0);
    return { date: monthDate, cumulative, inMonth };
  });
}

function renderChart() {
  const data = chartData();
  const wrap = $("chartWrap");
  const max = Math.max.apply(null, data.map((d) => d.cumulative).concat([0]));
  if (!goals.length || max <= 0) {
    wrap.innerHTML = '<div class="chart-empty">Log a deposit and your savings curve will show up here 📈</div>';
    $("chartNote").textContent = "";
    return;
  }
  const width = Math.max(640, data.length * 52);
  const height = 260, padL = 8, padR = 8, padT = 28, padB = 34;
  const plotW = width - padL - padR, plotH = height - padT - padB;
  const slot = plotW / data.length;
  const barW = Math.min(38, slot * 0.62);
  const labelEvery = data.length > 14 ? Math.ceil(data.length / 12) : 1;

  let grid = "";
  for (let i = 0; i <= 4; i++) {
    const y = padT + (plotH / 4) * i;
    const value = max * (1 - i / 4);
    grid +=
      '<line x1="' + padL + '" y1="' + y + '" x2="' + (width - padR) + '" y2="' + y +
      '" stroke="#2c2c2e" stroke-width="1" />' +
      '<text x="' + padL + '" y="' + (y - 4) + '" fill="#98989f" font-size="11">' +
      money(Math.round(value)) + "</text>";
  }

  const bars = data.map((d, i) => {
    const h = max ? (d.cumulative / max) * plotH : 0;
    const x = padL + slot * i + (slot - barW) / 2;
    const y = padT + plotH - h;
    const isLast = i === data.length - 1;
    const label = i % labelEvery === 0 || isLast
      ? '<text x="' + (x + barW / 2) + '" y="' + (height - 12) +
        '" fill="#98989f" font-size="11" text-anchor="middle">' +
        d.date.toLocaleDateString("en-IN", { month: "short" }) +
        (d.date.getMonth() === 0 || i === 0 ? " ’" + String(d.date.getFullYear()).slice(2) : "") +
        "</text>"
      : "";
    const valueLabel = d.cumulative > 0 && (data.length <= 12 || isLast)
      ? '<text x="' + (x + barW / 2) + '" y="' + (y - 6) +
        '" fill="#ffffff" font-size="11" font-weight="700" text-anchor="middle">' +
        money(d.cumulative) + "</text>"
      : "";
    return (
      "<g><title>" + monthLabel(d.date) + ": " + money(d.cumulative) + " saved in total" +
      (d.inMonth ? " (+" + money(d.inMonth) + " that month)" : "") + "</title>" +
      '<rect x="' + x + '" y="' + y + '" width="' + barW + '" height="' +
      Math.max(h, d.cumulative > 0 ? 3 : 0) + '" rx="6" fill="' +
      (isLast ? "#ffffff" : "#48484a") + '" />' +
      valueLabel + label + "</g>"
    );
  }).join("");

  wrap.innerHTML =
    '<svg viewBox="0 0 ' + width + " " + height + '" role="img" aria-label="Bar chart of total savings over time">' +
    grid + bars + "</svg>";
  $("chartNote").textContent =
    "Total saved by the end of each month. Latest: " + money(data[data.length - 1].cumulative) + ".";
}

function renderDonut() {
  const total = goals.length;
  const segments = STATUSES.map((status) => ({
    label: status.emoji + " " + status.label,
    count: goals.filter((g) => normalizeStatus(g.status) === status.key).length,
    color: status.color,
  }));
  const r = 62;
  const circumference = 2 * Math.PI * r;
  let offset = 0;
  const circles = total
    ? segments.filter((s) => s.count > 0).map((s) => {
        const fraction = s.count / total;
        const dash = Math.max(fraction * circumference - 3, 1);
        const circle =
          '<circle cx="80" cy="80" r="' + r + '" fill="none" stroke="' + s.color +
          '" stroke-width="20" stroke-dasharray="' + dash + " " + (circumference - dash) +
          '" stroke-dashoffset="' + -offset + '" transform="rotate(-90 80 80)" />' +
          "<title>" + s.label + ": " + s.count + "</title>";
        offset += fraction * circumference;
        return circle;
      }).join("")
    : '<circle cx="80" cy="80" r="' + r + '" fill="none" stroke="#2c2c2e" stroke-width="20" />';
  $("donutWrap").innerHTML =
    '<svg width="160" height="160" viewBox="0 0 160 160" role="img" aria-label="Donut chart of goal status">' +
    circles +
    '<text x="80" y="76" text-anchor="middle" fill="#ffffff" font-size="26" font-weight="800">' + total + "</text>" +
    '<text x="80" y="98" text-anchor="middle" fill="#98989f" font-size="12">' +
    (total === 1 ? "goal" : "goals") + "</text></svg>";
  $("donutLegend").innerHTML = segments.map((s) =>
    '<li><span class="dot" style="background:' + s.color + '"></span>' + s.label +
    ' <span class="count">· ' + s.count + "</span></li>").join("");
}

function renderHighlights() {
  const t = totals();
  const streak = savingStreak();
  const rows = [
    ["Overall progress", t.overallPct + "%"],
    ["Total saved", money(t.totalSaved) + " of " + money(t.totalTarget)],
    ["Still to save", money(t.stillToSave)],
    ["Monthly commitment", money(t.monthlyCommitment) + " / month"],
    ["Saved this month", money(t.savedThisMonth)],
    ["Saving streak", streak === 0 ? "Start one today" : streak + (streak === 1 ? " month 🔥" : " months 🔥")],
    ["All goals funded by", allFundedLabel()],
  ];
  $("highlights").innerHTML = rows.map((r) =>
    '<li><span class="hl-label">' + r[0] + '</span><span class="hl-value">' + r[1] + "</span></li>"
  ).join("");
}

function renderPace() {
  $("paceList").innerHTML = goals.map((goal) => {
    const pace = paceOf(goal);
    const status = statusOf(goal);
    const base = money(savedAmount(goal)) + " of " + money(goal.target) +
      " (" + progressPct(goal) + "%)";
    const detail =
      status.key === "bought" ? money(savedAmount(goal)) + " saved · bought 🛍️"
      : status.key === "planning" ? base + " · considering it, not in monthly total"
      : status.key === "on-hold" ? base + " · paused, not in monthly total"
      : status.key === "dropped" ? base + " · dropped"
      : base + " · " + money(monthlyAmount(goal)) + "/month · finish by " +
        monthLabel(projectedFinish(goal));
    return (
      '<div class="pace-row" style="--accent:' + goal.color + '">' +
      '<span class="pace-icon" aria-hidden="true">' + escapeHtml(goal.icon || "🎯") + "</span>" +
      '<div class="pace-main"><strong>' + escapeHtml(goal.name) + "</strong><span>" + detail + "</span></div>" +
      '<span class="pace-badge pace-' + pace.key + '">' + pace.label + "</span></div>"
    );
  }).join("");
}

function renderRecentDeposits() {
  const recent = [];
  goals.forEach((g) => (g.deposits || []).forEach((d) => recent.push({ goal: g, deposit: d })));
  recent.sort((a, b) => new Date(b.deposit.date) - new Date(a.deposit.date));
  $("recentDeposits").innerHTML = recent.length
    ? '<ul class="recent-list">' + recent.slice(0, 8).map((item) =>
        '<li style="--accent:' + item.goal.color + '"><span class="recent-icon" aria-hidden="true">' +
        escapeHtml(item.goal.icon || "🎯") + "</span>" +
        '<span class="dep-amount">+' + money(Number(item.deposit.amount)) + "</span>" +
        '<span class="dep-goal">' + escapeHtml(item.goal.name) + "</span>" +
        (item.deposit.note ? '<span class="dep-date">(' + escapeHtml(item.deposit.note) + ")</span>" : "") +
        '<span class="dep-date">' + fullDate(item.deposit.date) + "</span></li>").join("") + "</ul>"
    : '<p class="history-empty">No deposits yet — your latest savings will appear here.</p>';
}

function renderSavingsAnalytics() {
  const hasGoals = goals.length > 0;
  $("analysisEmpty").hidden = hasGoals;
  $("analysisContent").hidden = !hasGoals;
  if (!hasGoals) return;
  renderChart();
  renderDonut();
  renderHighlights();
  renderPace();
  renderRecentDeposits();
}

/* Keep the segmented switch and the two analysis pages in sync. */
function syncAnalysisPage() {
  const isSavings = activeAnalysisPage !== "expenses";
  $("savingsAnalysisPage").hidden = !isSavings;
  $("expensesAnalysisPage").hidden = isSavings;
  $("analysisSavingsBtn").classList.toggle("is-active", isSavings);
  $("analysisSavingsBtn").setAttribute("aria-pressed", String(isSavings));
  $("analysisExpensesBtn").classList.toggle("is-active", !isSavings);
  $("analysisExpensesBtn").setAttribute("aria-pressed", String(!isSavings));
}

function renderAnalytics() {
  syncAnalysisPage();
  if (activeAnalysisPage === "expenses") renderSpendingAnalytics();
  else renderSavingsAnalytics();
}

function selectAnalysisPage(page) {
  activeAnalysisPage = page === "expenses" ? "expenses" : "savings";
  try {
    sessionStorage.setItem("savings-tracker-analysis-page", activeAnalysisPage);
  } catch (err) { /* session storage unavailable — keep it in memory */ }
  renderAnalytics();
}

/* Direct entry points: Savings header button, History sliders icon. */
function openAnalysis(page) {
  selectAnalysisPage(page);
  selectTab("analytics");
}

function render() {
  renderSummary();
  renderGoals();
  renderExpenses();
  renderAnalytics();
}

/* ---------------- toast ---------------- */

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3200);
}

/* ---------------- goal sheet ---------------- */

function colorUsedByOther(color, excludeId) {
  const normalized = normalizeColor(color);
  return goals.some((g) => g.id !== excludeId && normalizeColor(g.color) === normalized);
}

function renderColorPicker() {
  const editingId = $("goalId").value || null;
  const options = PALETTE.filter((color) => !colorUsedByOther(color, editingId));
  if (!options.includes(selectedColor)) options.unshift(selectedColor);
  $("colorPicker").innerHTML = options.map((color) =>
    '<button type="button" class="color-option' + (color === selectedColor ? " is-selected" : "") +
    '" role="radio" aria-checked="' + (color === selectedColor) + '" data-color="' + color +
    '" style="--swatch:' + color + '" aria-label="Colour ' + color + '"></button>').join("");
  $("goalColor").value = selectedColor;
  $("colorNote").textContent = colorUsedByOther(selectedColor, editingId)
    ? "That colour is already used by another goal — a unique colour will be assigned instead."
    : "Auto-assigned a colour no other goal is using. Pick another swatch or a custom colour if you like.";
}

function renderIconPicker() {
  $("iconPicker").innerHTML = ICONS.map((icon) =>
    '<button type="button" class="icon-option' + (icon === selectedIcon ? " is-selected" : "") +
    '" role="radio" aria-checked="' + (icon === selectedIcon) + '" data-icon="' + icon +
    '" aria-label="Icon ' + icon + '">' + icon + "</button>").join("");
}

function updatePlanPreview() {
  const target = Number($("goalTarget").value);
  const months = Number($("goalMonths").value);
  const already = Number($("goalAlreadySaved").value || 0);
  const preview = $("planPreview");
  document.querySelectorAll(".quick-months .chip").forEach((chip) =>
    chip.classList.toggle("is-active", Number(chip.dataset.months) === months));
  if (!(target > 0) || !(months >= 1)) {
    preview.textContent = "Enter an amount and months to see your monthly saving.";
    return;
  }
  const monthly = Math.ceil(target / months);
  const weekly = Math.round((monthly * 12) / 52);
  const remaining = Math.max(0, target - (already > 0 ? already : 0));
  const depositsNeeded = remaining > 0 ? Math.ceil(remaining / monthly) : 0;
  const finish = depositsNeeded > 0
    ? monthLabel(addMonths(startOfMonth(new Date()), depositsNeeded - 1))
    : "right now 🎉";
  preview.innerHTML =
    '<span class="plan-big">Save <strong>' + money(monthly) + "</strong> every month</span>" +
    "That's about <strong>" + money(weekly) + "</strong> a week · you'll be done by <strong>" +
    finish + "</strong>" +
    (already > 0 ? " · " + money(already) + " already saved gives you a head start" : "") + ".";
}

function openGoalModal(goal) {
  const editing = Boolean(goal);
  $("goalModalTitle").textContent = editing ? "Edit goal" : "Add something to save for";
  $("saveGoalBtn").textContent = editing ? "Save changes" : "Add goal";
  $("goalId").value = editing ? goal.id : "";
  $("goalName").value = editing ? goal.name : "";
  $("goalTarget").value = editing ? goal.target : "";
  $("goalMonths").value = editing ? goal.months : "";
  $("goalAlreadySaved").value = "";
  $("alreadySavedField").hidden = editing;
  $("goalStatus").value = editing ? normalizeStatus(goal.status) : "on-track";
  selectedIcon = editing ? goal.icon || ICONS[0] : ICONS[0];
  selectedColor = editing
    ? normalizeColor(goal.color) || nextUniqueColor(goals, goal.id)
    : nextUniqueColor(goals);
  $("formError").hidden = true;
  renderIconPicker();
  renderColorPicker();
  updatePlanPreview();
  $("goalModal").hidden = false;
  $("goalName").focus();
}

function closeGoalModal() { $("goalModal").hidden = true; }

function submitGoalForm(event) {
  event.preventDefault();
  const id = $("goalId").value;
  const name = $("goalName").value.trim();
  const target = Number($("goalTarget").value);
  const months = Number($("goalMonths").value);
  const already = Number($("goalAlreadySaved").value || 0);
  const status = normalizeStatus($("goalStatus").value);
  let color = normalizeColor(selectedColor) || nextUniqueColor(goals, id || null);
  let colorAdjusted = false;
  if (colorUsedByOther(color, id || null)) {
    color = nextUniqueColor(goals, id || null);
    colorAdjusted = true;
  }
  const error = $("formError");
  let message = "";
  if (!name) message = "Give your goal a product name.";
  else if (!(target > 0)) message = "Enter a total amount greater than ₹0.";
  else if (!Number.isInteger(months) || months < 1 || months > 120)
    message = "Number of months must be a whole number between 1 and 120.";
  else if (!id && (already < 0 || already > target))
    message = "Already saved can't be more than the total amount.";
  if (message) {
    error.textContent = message;
    error.hidden = false;
    return;
  }
  error.hidden = true;

  if (id) {
    const goal = goals.find((g) => g.id === id);
    if (goal) {
      goal.name = name; goal.target = target; goal.months = months;
      goal.icon = selectedIcon; goal.status = status; goal.color = color;
      showToast("Goal updated — " + STATUS_BY_KEY[status].label + ", " +
        money(monthlyAmount(goal)) + "/month for " + name + "." +
        (colorAdjusted ? " Colour adjusted to a unique one." : ""));
    }
  } else {
    const goal = {
      id: makeId(), name, target, months, icon: selectedIcon, color, status,
      createdAt: new Date().toISOString(),
      deposits: already > 0
        ? [{ id: makeId(), amount: already, date: new Date().toISOString(), note: "Already saved" }]
        : [],
    };
    goals.unshift(goal);
    showToast("Added " + name + " (" + STATUS_BY_KEY[status].label + ") — save " +
      money(monthlyAmount(goal)) + " every month." +
      (colorAdjusted ? " Colour adjusted to a unique one." : ""));
  }
  saveState();
  closeGoalModal();
  render();
}

/* ---------------- actions ---------------- */

function findGoal(id) { return goals.find((g) => g.id === id); }

function addDeposit(goal, amount) {
  if (!(amount > 0)) return;
  goal.deposits = goal.deposits || [];
  goal.deposits.push({ id: makeId(), amount, date: new Date().toISOString() });
  saveState();
  openDepositId = null;
  openHistoryId = goal.id;
  render();
  showToast(isReady(goal)
    ? "🎉 " + goal.name + " is fully funded — ready to buy!"
    : "Saved " + money(amount) + " toward " + goal.name + " · " + progressPct(goal) + "% there.");
}

function selectTab(which) {
  activeTab = which;
  /* Bottom nav like the video: Savings · History · Tap · Analytics.
     History and Tap are separate pages. */
  const panels = {
    savings: "panelSavings", history: "panelExpenses",
    tap: "panelAddExpense", analytics: "panelAnalytics",
  };
  const navs = {
    savings: "navSavings", history: "navHistory",
    tap: "navTap", analytics: "navAnalytics",
  };
  const activeNav = which;
  /* Render the destination while it is still hidden, then swap
     visibility synchronously: exactly one page is ever on screen,
     with no stale-content flash or overlapping transition. */
  if (which === "analytics") renderAnalytics();
  if (which === "history") renderExpenses();
  Object.keys(panels).forEach((key) => { $(panels[key]).hidden = key !== which; });
  Object.keys(navs).forEach((key) => {
    $(navs[key]).classList.toggle("is-active", key === activeNav);
    if (key === activeNav) $(navs[key]).setAttribute("aria-current", "page");
    else $(navs[key]).removeAttribute("aria-current");
  });
  window.scrollTo(0, 0);
}

if (IS_BROWSER) {
  /* Double-tapping (e.g. keypad numbers) must never zoom the page.
     touch-action: manipulation in CSS handles the gesture; this stops
     any residual dblclick zoom/selection. Pinch zoom still works. */
  document.addEventListener("dblclick", (event) => event.preventDefault());

  document.addEventListener("click", (event) => {
    const keyBtn = event.target.closest("[data-key]");
    if (keyBtn && !$("panelAddExpense").hidden) { pressKey(keyBtn.dataset.key); return; }

    const entryCat = event.target.closest("[data-entry-category]");
    if (entryCat) { entry.category = entryCat.dataset.entryCategory; renderEntry(); return; }

    const editCat = event.target.closest("[data-edit-category]");
    if (editCat) { editCategory = editCat.dataset.editCategory; renderEditExpense(); return; }

    const dateBtn = event.target.closest("[data-entry-date]");
    if (dateBtn) {
      entry.dateChoice = dateBtn.dataset.entryDate;
      renderEntry();
      if (entry.dateChoice === "pick") $("entryDateInput").focus();
      return;
    }

    const analysisPageBtn = event.target.closest("[data-analysis-page]");
    if (analysisPageBtn) { selectAnalysisPage(analysisPageBtn.dataset.analysisPage); return; }

    const openAnalysisBtn = event.target.closest("[data-open-analysis]");
    if (openAnalysisBtn) { openAnalysis(openAnalysisBtn.dataset.openAnalysis); return; }

    const filterBtn = event.target.closest("[data-expense-filter]");
    if (filterBtn) { expenseFilter = filterBtn.dataset.expenseFilter; renderExpenses(); return; }

    const iconBtn = event.target.closest("[data-icon]");
    if (iconBtn) { selectedIcon = iconBtn.dataset.icon; renderIconPicker(); return; }

    const colorBtn = event.target.closest("[data-color]");
    if (colorBtn) { selectedColor = colorBtn.dataset.color; renderColorPicker(); return; }

    const monthChip = event.target.closest(".quick-months .chip");
    if (monthChip) {
      $("goalMonths").value = monthChip.dataset.months;
      updatePlanPreview();
      return;
    }

    const rangeBtn = event.target.closest(".range-btn");
    if (rangeBtn) {
      chartRange = rangeBtn.dataset.range;
      document.querySelectorAll(".range-btn").forEach((b) =>
        b.classList.toggle("is-active", b === rangeBtn));
      renderChart();
      return;
    }

    const trigger = event.target.closest("[data-action]");
    if (!trigger) return;
    const action = trigger.dataset.action;
    const goal = trigger.dataset.goal ? findGoal(trigger.dataset.goal) : null;

    switch (action) {
      case "open-add": openGoalModal(null); break;
      case "open-expense-entry": openExpenseEntry(); break;
      case "edit-expense": {
        const expense = expenses.find((e) => e.id === trigger.dataset.expense);
        if (expense) openExpenseModal(expense);
        break;
      }
      case "edit-goal": if (goal) openGoalModal(goal); break;
      case "delete-goal":
        if (goal && confirm('Delete "' + goal.name + '" and its savings history?')) {
          goals = goals.filter((g) => g.id !== goal.id);
          saveState(); render();
          showToast("Deleted " + goal.name + ".");
        }
        break;
      case "toggle-deposit":
        openDepositId = openDepositId === goal.id ? null : goal.id;
        renderGoals();
        if (openDepositId) {
          const input = document.querySelector('[data-deposit-form="' + goal.id + '"] input');
          if (input) input.focus();
        }
        break;
      case "toggle-history":
        openHistoryId = openHistoryId === goal.id ? null : goal.id;
        renderGoals();
        break;
      case "quick-deposit":
        if (goal) addDeposit(goal, Number(trigger.dataset.amount));
        break;
      case "delete-deposit":
        if (goal && confirm("Delete this deposit?")) {
          goal.deposits = (goal.deposits || []).filter((d) => d.id !== trigger.dataset.deposit);
          saveState(); render();
          showToast("Deposit removed.");
        }
        break;
      case "mark-bought":
        if (goal) {
          goal.status = "bought";
          saveState(); render();
          showToast("🛍️ Enjoy your " + goal.name + "!");
        }
        break;
      default: break;
    }
  });

  document.addEventListener("change", (event) => {
    const select = event.target.closest("[data-status-select]");
    if (select) {
      const goal = findGoal(select.dataset.statusSelect);
      if (!goal) return;
      goal.status = normalizeStatus(select.value);
      if (goal.status !== "on-track" && openDepositId === goal.id) openDepositId = null;
      saveState(); render();
      showToast(goal.name + " is now “" + statusOf(goal).label + "”.");
      return;
    }
    if (event.target.id === "goalColor") {
      selectedColor = normalizeColor(event.target.value) || selectedColor;
      renderColorPicker();
    }
    if (event.target.id === "entryDateInput") {
      entry.pickedDate = event.target.value;
      entry.dateChoice = "pick";
      renderEntry();
    }
  });

  document.addEventListener("input", (event) => {
    if (event.target.id === "goalColor") {
      selectedColor = normalizeColor(event.target.value) || selectedColor;
      renderColorPicker();
    }
  });

  document.addEventListener("submit", (event) => {
    const form = event.target.closest("[data-deposit-form]");
    if (!form) return;
    event.preventDefault();
    const goal = findGoal(form.dataset.depositForm);
    const amount = Number(new FormData(form).get("amount"));
    if (goal && amount > 0) addDeposit(goal, amount);
  });

  /* keyboard support for the keypad entry screen */
  document.addEventListener("keydown", (event) => {
    if (!$("panelAddExpense").hidden) {
      const tag = (event.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") {
        if (event.key === "Escape") goToHistory();
        return;
      }
      if (/^[0-9.]$/.test(event.key)) { pressKey(event.key); event.preventDefault(); }
      else if (event.key === "Backspace") { pressKey("back"); event.preventDefault(); }
      else if (event.key === "Enter") { saveEntryExpense(); event.preventDefault(); }
      else if (event.key === "Escape") goToHistory();
      return;
    }
    if (event.key === "Escape") {
      if (!$("goalModal").hidden) closeGoalModal();
      if (!$("expenseModal").hidden) closeExpenseModal();
    }
  });

  /* bottom nav */
  $("navSavings").addEventListener("click", () => selectTab("savings"));
  $("navHistory").addEventListener("click", () => selectTab("history"));
  /* Tap always opens a fresh ₹0 form, like the video. */
  $("navTap").addEventListener("click", openExpenseEntry);
  $("navAnalytics").addEventListener("click", () => selectTab("analytics"));

  /* expenses wiring */
  $("entrySaveBtn").addEventListener("click", saveEntryExpense);
  $("entryCreditToggle").addEventListener("click", () => {
    entry.credit = !entry.credit;
    renderEntry();
  });
  $("entryAddNoteBtn").addEventListener("click", () => {
    $("entryAddNoteBtn").hidden = true;
    $("entryNote").hidden = false;
    $("entryNote").focus();
  });
  $("expenseForm").addEventListener("submit", submitExpenseForm);
  $("cancelExpenseBtn").addEventListener("click", closeExpenseModal);
  $("deleteExpenseBtn").addEventListener("click", deleteCurrentExpense);
  $("expenseCreditToggle").addEventListener("click", () => {
    editCredit = !editCredit;
    renderEditExpense();
  });
  $("expenseModal").addEventListener("click", (event) => {
    if (event.target === $("expenseModal")) closeExpenseModal();
  });

  /* goal sheet wiring */
  $("addGoalBtn").addEventListener("click", () => openGoalModal(null));
  $("closeModalBtn").addEventListener("click", closeGoalModal);
  $("cancelModalBtn").addEventListener("click", closeGoalModal);
  $("goalModal").addEventListener("click", (event) => {
    if (event.target === $("goalModal")) closeGoalModal();
  });
  $("goalForm").addEventListener("submit", submitGoalForm);
  ["goalTarget", "goalMonths", "goalAlreadySaved"].forEach((id) =>
    $(id).addEventListener("input", updatePlanPreview));

  /* go */
  if (stateMigrated) saveState();
  render();
}

/* Exported for node-based logic tests; unused in the browser. */
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    CATEGORIES, STATUSES, PALETTE,
    normalizeStatus, normalizeColor, nextUniqueColor, normalizeGoals,
    normalizeExpense, expenseInPeriod, filterExpenses, expenseTotals,
    categoryBreakdown, monthlySpending, parseStoredState, categoryOf,
  };
}
