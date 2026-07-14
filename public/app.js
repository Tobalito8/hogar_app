/* ================= Home-app · Frontend ================= */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const state = {
  home: null,       // datos del hogar
  member: null,     // { id, name, color }
  view: "dashboard",
  onlyMine: false,
  charts: {},
};

/* ---------- API ---------- */
async function api(path, opts = {}) {
  const res = await fetch("/api" + path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Error de servidor");
  return data;
}

/* ---------- utilidades ---------- */
function money(n) {
  const cur = state.home?.currency || "$";
  return cur + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function memberById(id) {
  return state.home?.members.find((m) => m.id === id) || null;
}
function memberName(id) { return memberById(id)?.name || "—"; }
function memberColor(id) { return memberById(id)?.color || "#888"; }

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add("hidden"), 2200);
}

function mine(list) {
  return state.onlyMine ? list.filter((x) => x.createdBy === state.member.id) : list;
}

/* ---------- sesión ---------- */
function saveSession() {
  localStorage.setItem("homeapp.session", JSON.stringify({
    code: state.home.code, member: state.member,
  }));
}
function clearSession() { localStorage.removeItem("homeapp.session"); }

async function tryRestore() {
  const raw = localStorage.getItem("homeapp.session");
  if (!raw) return false;
  try {
    const { code, member } = JSON.parse(raw);
    const { home } = await api(`/homes/${code}`);
    if (!home.members.find((m) => m.id === member.id)) return false;
    state.home = home; state.member = member;
    return true;
  } catch { return false; }
}

/* ---------- AUTH ---------- */
$$(".tab").forEach((t) => t.addEventListener("click", () => {
  $$(".tab").forEach((x) => x.classList.remove("active"));
  t.classList.add("active");
  const which = t.dataset.authtab;
  $("#joinForm").classList.toggle("hidden", which !== "join");
  $("#createForm").classList.toggle("hidden", which !== "create");
}));

$("#createForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    const { home, member } = await api("/homes", {
      method: "POST",
      body: {
        memberName: f.memberName.value,
        homeName: f.homeName.value,
        currency: f.currency.value,
      },
    });
    state.home = home; state.member = member;
    saveSession(); enterApp();
    toast(`Hogar creado. Código: ${home.code}`);
  } catch (err) { $('[data-error="create"]').textContent = err.message; }
});

$("#joinForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    const code = f.code.value.trim().toUpperCase();
    const { home, member } = await api(`/homes/${code}/join`, {
      method: "POST",
      body: { memberName: f.memberName.value },
    });
    state.home = home; state.member = member;
    saveSession(); enterApp();
  } catch (err) { $('[data-error="join"]').textContent = err.message; }
});

$("#logout").addEventListener("click", () => {
  clearSession();
  location.reload();
});

/* ---------- NAV ---------- */
$$(".nav-btn").forEach((b) => b.addEventListener("click", () => {
  setView(b.dataset.view);
  $(".sidebar").classList.remove("open");
}));
function setView(view) {
  state.view = view;
  $$(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  $$(".view").forEach((v) => v.classList.toggle("active", v.dataset.view === view));
  render();
}
$("#menuToggle").addEventListener("click", () => $(".sidebar").classList.toggle("open"));
$("#onlyMine").addEventListener("change", (e) => { state.onlyMine = e.target.checked; render(); });
$("#codeChip").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(state.home.code); toast("Código copiado ✔"); }
  catch { toast(state.home.code); }
});

/* ---------- refresco de datos ---------- */
async function refresh() {
  try {
    const { home } = await api(`/homes/${state.home.code}`);
    state.home = home;
    render();
  } catch (err) { console.warn(err); }
}

/* ---------- entrar a la app ---------- */
function enterApp() {
  $("#auth").classList.add("hidden");
  $("#app").classList.remove("hidden");
  $("#homeName").textContent = state.home.name;
  $("#homeCode").textContent = state.home.code;
  $("#meName").textContent = state.member.name;
  $("#meDot").style.background = memberColor(state.member.id);
  render();
  // Sincroniza cada 8s para ver lo que otros agregan.
  clearInterval(enterApp._poll);
  enterApp._poll = setInterval(refresh, 8000);
}

/* ---------- render principal ---------- */
function render() {
  renderMembers();
  fillMemberSelects();
  if (state.view === "dashboard") renderDashboard();
  if (state.view === "tasks") renderTasks();
  if (state.view === "shopping") renderShopping();
  if (state.view === "finance") renderFinance();
}

function renderMembers() {
  $("#membersBox").innerHTML = state.home.members.map((m) => `
    <div class="member">
      <span class="dot" style="background:${m.color}"></span>${escapeHtml(m.name)}
      ${m.id === state.member.id ? "<small>(tú)</small>" : ""}
    </div>`).join("");
}
function fillMemberSelects() {
  const opts = `<option value="">Sin responsable</option>` +
    state.home.members.map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join("");
  $$("[data-member-select]").forEach((s) => {
    const v = s.value; s.innerHTML = opts; s.value = v;
  });
}

/* ================= TAREAS ================= */
$("#taskForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    await api(`/homes/${state.home.code}/tasks`, {
      method: "POST",
      body: {
        title: f.title.value, priority: f.priority.value,
        assignedTo: f.assignedTo.value || null, dueDate: f.dueDate.value || null,
        memberId: state.member.id,
      },
    });
    f.reset();
    await refresh();
  } catch (err) { toast(err.message); }
});

function renderTasks() {
  const list = mine(state.home.tasks);
  const el = $("#taskList");
  if (!list.length) { el.innerHTML = emptyMsg("No hay tareas todavía. ¡Agrega la primera!"); return; }
  const sorted = [...list].sort((a, b) => a.done - b.done);
  el.innerHTML = sorted.map((t) => {
    const overdue = t.dueDate && !t.done && t.dueDate < today();
    return `
    <div class="item ${t.done ? "done" : ""}">
      <button class="check ${t.done ? "on" : ""}" data-task-toggle="${t.id}" data-done="${t.done}">✓</button>
      <div class="item-body">
        <div class="item-title">${escapeHtml(t.title)}</div>
        <div class="item-meta">
          <span class="badge ${t.priority}">${t.priority}</span>
          ${t.assignedTo ? `<span class="badge who" style="border-left:3px solid ${memberColor(t.assignedTo)}">👤 ${escapeHtml(memberName(t.assignedTo))}</span>` : ""}
          ${t.dueDate ? `<span style="color:${overdue ? "#fca5a5" : ""}">📅 ${t.dueDate}${overdue ? " (vencida)" : ""}</span>` : ""}
          <span>· por ${escapeHtml(memberName(t.createdBy))}</span>
        </div>
      </div>
      <button class="icon-btn" data-task-del="${t.id}" title="Eliminar">🗑</button>
    </div>`;
  }).join("");
}
document.addEventListener("click", async (e) => {
  const tog = e.target.closest("[data-task-toggle]");
  if (tog) {
    try {
      await api(`/homes/${state.home.code}/tasks/${tog.dataset.taskToggle}`, {
        method: "PATCH", body: { done: tog.dataset.done !== "true" },
      });
      await refresh();
    } catch (err) { toast(err.message); }
  }
  const del = e.target.closest("[data-task-del]");
  if (del && confirm("¿Eliminar esta tarea?")) {
    await api(`/homes/${state.home.code}/tasks/${del.dataset.taskDel}`, { method: "DELETE" });
    await refresh();
  }
});

/* ================= COMPRAS ================= */
$("#shopForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    await api(`/homes/${state.home.code}/shopping`, {
      method: "POST",
      body: {
        name: f.name.value, qty: f.qty.value, category: f.category.value,
        price: f.price.value, memberId: state.member.id,
      },
    });
    f.reset(); f.qty.value = 1;
    await refresh();
  } catch (err) { toast(err.message); }
});

function renderShopping() {
  const list = mine(state.home.shopping);
  const pending = list.filter((i) => !i.bought);
  const totalPend = pending.reduce((s, i) => s + i.price * i.qty, 0);
  const totalBought = list.filter((i) => i.bought).reduce((s, i) => s + i.price * i.qty, 0);
  $("#shopSummary").innerHTML = `
    <div class="pill"><div class="k">Por comprar</div><div class="v">${pending.length}</div></div>
    <div class="pill"><div class="k">Costo estimado pendiente</div><div class="v">${money(totalPend)}</div></div>
    <div class="pill"><div class="k">Ya comprado</div><div class="v">${money(totalBought)}</div></div>`;

  const el = $("#shopList");
  if (!list.length) { el.innerHTML = emptyMsg("Lista vacía. Agrega lo que haga falta en casa."); return; }
  const sorted = [...list].sort((a, b) => a.bought - b.bought);
  el.innerHTML = sorted.map((i) => `
    <div class="item ${i.bought ? "done" : ""}">
      <button class="check ${i.bought ? "on" : ""}" data-shop-toggle="${i.id}" data-bought="${i.bought}">✓</button>
      <div class="item-body">
        <div class="item-title">${escapeHtml(i.name)} ${i.qty > 1 ? `<small>×${i.qty}</small>` : ""}</div>
        <div class="item-meta">
          <span class="badge who">${escapeHtml(i.category)}</span>
          ${i.price > 0 ? `<span>${money(i.price * i.qty)}</span>` : ""}
          <span>· por ${escapeHtml(memberName(i.createdBy))}</span>
        </div>
      </div>
      <button class="icon-btn" data-shop-del="${i.id}" title="Eliminar">🗑</button>
    </div>`).join("");
}
document.addEventListener("click", async (e) => {
  const tog = e.target.closest("[data-shop-toggle]");
  if (tog) {
    await api(`/homes/${state.home.code}/shopping/${tog.dataset.shopToggle}`, {
      method: "PATCH", body: { bought: tog.dataset.bought !== "true" },
    });
    await refresh();
  }
  const del = e.target.closest("[data-shop-del]");
  if (del && confirm("¿Eliminar artículo?")) {
    await api(`/homes/${state.home.code}/shopping/${del.dataset.shopDel}`, { method: "DELETE" });
    await refresh();
  }
});

/* ================= FINANZAS ================= */
$("#txForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    await api(`/homes/${state.home.code}/transactions`, {
      method: "POST",
      body: {
        type: f.type.value, amount: f.amount.value, category: f.category.value,
        description: f.description.value, date: f.date.value || undefined,
        memberId: state.member.id,
      },
    });
    f.reset();
    await refresh();
  } catch (err) { toast(err.message); }
});

function renderFinance() {
  const list = mine(state.home.transactions);
  const income = list.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const expense = list.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  const balance = income - expense;
  $("#financeSummary").innerHTML = `
    <div class="pill"><div class="k">Ganancias</div><div class="v" style="color:var(--green)">${money(income)}</div></div>
    <div class="pill"><div class="k">Gastos</div><div class="v" style="color:var(--red)">${money(expense)}</div></div>
    <div class="pill"><div class="k">Balance</div><div class="v" style="color:${balance >= 0 ? "var(--green)" : "var(--red)"}">${money(balance)}</div></div>`;

  const el = $("#txList");
  if (!list.length) { el.innerHTML = emptyMsg("Sin movimientos. Registra un gasto o una ganancia."); return; }
  const sorted = [...list].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  el.innerHTML = sorted.map((t) => `
    <div class="item">
      <div class="check ${t.type === "income" ? "on" : ""}" style="background:${t.type === "income" ? "var(--green)" : "rgba(239,68,68,.2)"};border-color:${t.type === "income" ? "var(--green)" : "var(--red)"};color:${t.type === "income" ? "#fff" : "#fca5a5"}">${t.type === "income" ? "↑" : "↓"}</div>
      <div class="item-body">
        <div class="item-title">${escapeHtml(t.category)}${t.description ? ` · <span style="font-weight:400;color:var(--muted)">${escapeHtml(t.description)}</span>` : ""}</div>
        <div class="item-meta"><span>📅 ${t.date}</span><span>· por ${escapeHtml(memberName(t.createdBy))}</span></div>
      </div>
      <div class="amount ${t.type}">${t.type === "income" ? "+" : "−"}${money(t.amount)}</div>
      <button class="icon-btn" data-tx-del="${t.id}" title="Eliminar">🗑</button>
    </div>`).join("");
}
document.addEventListener("click", async (e) => {
  const del = e.target.closest("[data-tx-del]");
  if (del && confirm("¿Eliminar movimiento?")) {
    await api(`/homes/${state.home.code}/transactions/${del.dataset.txDel}`, { method: "DELETE" });
    await refresh();
  }
});

/* ================= DASHBOARD ================= */
function renderDashboard() {
  const txAll = mine(state.home.transactions);
  const income = txAll.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const expense = txAll.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  const balance = income - expense;
  const tasks = mine(state.home.tasks);
  const pendingTasks = tasks.filter((t) => !t.done).length;
  const shop = mine(state.home.shopping);
  const pendingShop = shop.filter((i) => !i.bought).length;

  $("#statCards").innerHTML = `
    <div class="stat"><div class="label">Balance</div><div class="value ${balance >= 0 ? "green" : "red"}">${money(balance)}</div><div class="sub">Ganancias ${money(income)} · Gastos ${money(expense)}</div></div>
    <div class="stat"><div class="label">Tareas pendientes</div><div class="value">${pendingTasks}</div><div class="sub">de ${tasks.length} en total</div></div>
    <div class="stat"><div class="label">Por comprar</div><div class="value">${pendingShop}</div><div class="sub">artículos en la lista</div></div>
    <div class="stat"><div class="label">Integrantes</div><div class="value">${state.home.members.length}</div><div class="sub">en este hogar</div></div>`;

  drawMonthlyChart(txAll);
  drawCategoryChart(txAll);
  drawMembersChart(txAll);
  drawTasksChart(tasks);
}

const CHART_FONT = { color: "#9aa2b1" };
function destroyChart(key) { if (state.charts[key]) { state.charts[key].destroy(); state.charts[key] = null; } }

function drawMonthlyChart(tx) {
  const months = {};
  tx.forEach((t) => {
    const m = (t.date || "").slice(0, 7);
    if (!m) return;
    months[m] = months[m] || { income: 0, expense: 0 };
    months[m][t.type] += t.amount;
  });
  const labels = Object.keys(months).sort();
  destroyChart("monthly");
  state.charts.monthly = new Chart($("#chartMonthly"), {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Ganancias", data: labels.map((l) => months[l].income), backgroundColor: "#22c55e", borderRadius: 5 },
        { label: "Gastos", data: labels.map((l) => months[l].expense), backgroundColor: "#ef4444", borderRadius: 5 },
      ],
    },
    options: baseOpts(),
  });
}

function drawCategoryChart(tx) {
  const cats = {};
  tx.filter((t) => t.type === "expense").forEach((t) => { cats[t.category] = (cats[t.category] || 0) + t.amount; });
  const labels = Object.keys(cats);
  destroyChart("category");
  if (!labels.length) return blankChart("category", $("#chartCategory"));
  state.charts.category = new Chart($("#chartCategory"), {
    type: "doughnut",
    data: { labels, datasets: [{ data: labels.map((l) => cats[l]), backgroundColor: palette(labels.length), borderWidth: 0 }] },
    options: { plugins: { legend: { position: "right", labels: CHART_FONT } }, cutout: "62%" },
  });
}

function drawMembersChart(tx) {
  const labels = state.home.members.map((m) => m.name);
  const data = state.home.members.map((m) =>
    tx.filter((t) => t.type === "expense" && t.createdBy === m.id).reduce((s, t) => s + t.amount, 0));
  destroyChart("members");
  state.charts.members = new Chart($("#chartMembers"), {
    type: "bar",
    data: { labels, datasets: [{ label: "Gasto aportado", data, backgroundColor: state.home.members.map((m) => m.color), borderRadius: 5 }] },
    options: baseOpts(false),
  });
}

function drawTasksChart(tasks) {
  const done = tasks.filter((t) => t.done).length;
  const pending = tasks.length - done;
  destroyChart("tasks");
  if (!tasks.length) return blankChart("tasks", $("#chartTasks"));
  state.charts.tasks = new Chart($("#chartTasks"), {
    type: "doughnut",
    data: { labels: ["Completadas", "Pendientes"], datasets: [{ data: [done, pending], backgroundColor: ["#22c55e", "#f59e0b"], borderWidth: 0 }] },
    options: { plugins: { legend: { position: "right", labels: CHART_FONT } }, cutout: "62%" },
  });
}

function baseOpts(legend = true) {
  return {
    plugins: { legend: legend ? { labels: CHART_FONT } : { display: false } },
    scales: {
      x: { ticks: CHART_FONT, grid: { color: "#2a2f3c" } },
      y: { ticks: CHART_FONT, grid: { color: "#2a2f3c" }, beginAtZero: true },
    },
  };
}
function blankChart(key, canvas) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#9aa2b1"; ctx.font = "14px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("Sin datos aún", canvas.width / 2, canvas.height / 2);
}
function palette(n) {
  const base = ["#6366f1", "#ec4899", "#14b8a6", "#f59e0b", "#8b5cf6", "#ef4444", "#0ea5e9", "#84cc16"];
  return Array.from({ length: n }, (_, i) => base[i % base.length]);
}

/* ---------- helpers ---------- */
function today() { return new Date().toISOString().slice(0, 10); }
function emptyMsg(t) { return `<div class="empty">${t}</div>`; }
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- arranque ---------- */
(async function init() {
  if (await tryRestore()) enterApp();
})();
