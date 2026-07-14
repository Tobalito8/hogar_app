/**
 * Home-app — Organizador del hogar
 * Servidor Express con API REST. El almacenamiento (archivo o MongoDB) lo maneja db.js.
 */
const express = require("express");
const path = require("path");
const crypto = require("crypto");
const db = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

/* ---------- utilidades ---------- */

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin caracteres ambiguos
function makeCode(len = 6) {
  let out = "";
  for (let i = 0; i < len; i++) out += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return out;
}
function id() { return crypto.randomUUID(); }
function now() { return new Date().toISOString(); }

const MEMBER_COLORS = [
  "#6366f1", "#ec4899", "#14b8a6", "#f59e0b",
  "#8b5cf6", "#ef4444", "#0ea5e9", "#84cc16",
];

/** Envuelve handlers async para que los errores lleguen al manejador de errores. */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Middleware: carga el hogar de :code o responde 404. */
const withHome = wrap(async (req, res, next) => {
  const code = (req.params.code || "").toUpperCase();
  const home = await db.getHome(code);
  if (!home) return res.status(404).json({ error: "Hogar no encontrado" });
  req.home = home;
  req.code = code;
  next();
});

function findMember(home, memberId) {
  return home.members.find((m) => m.id === memberId) || null;
}

/** Vista pública del hogar (solo campos permitidos). */
function publicHome(home) {
  return {
    code: home.code,
    name: home.name,
    currency: home.currency,
    createdAt: home.createdAt,
    members: home.members,
    tasks: home.tasks,
    shopping: home.shopping,
    transactions: home.transactions,
  };
}

/* ---------- hogares / sesión ---------- */

// Crear hogar
app.post("/api/homes", wrap(async (req, res) => {
  const name = (req.body.homeName || "").trim() || "Mi hogar";
  const memberName = (req.body.memberName || "").trim();
  if (!memberName) return res.status(400).json({ error: "Falta tu nombre" });

  let code;
  do { code = makeCode(); } while (await db.getHome(code));

  const member = { id: id(), name: memberName, color: MEMBER_COLORS[0], joinedAt: now() };
  const home = {
    code,
    name,
    currency: (req.body.currency || "$").slice(0, 3),
    createdAt: now(),
    members: [member],
    tasks: [],
    shopping: [],
    transactions: [],
  };
  await db.createHome(home);
  res.json({ home: publicHome(home), member });
}));

// Unirse a un hogar existente
app.post("/api/homes/:code/join", withHome, wrap(async (req, res) => {
  const memberName = (req.body.memberName || "").trim();
  if (!memberName) return res.status(400).json({ error: "Falta tu nombre" });

  const home = req.home;
  let member = home.members.find((m) => m.name.toLowerCase() === memberName.toLowerCase());
  if (!member) {
    member = {
      id: id(),
      name: memberName,
      color: MEMBER_COLORS[home.members.length % MEMBER_COLORS.length],
      joinedAt: now(),
    };
    await db.updateHome(req.code, (h) => h.members.push(member));
  }
  const fresh = await db.getHome(req.code);
  res.json({ home: publicHome(fresh), member });
}));

// Estado completo (para refrescar / sincronizar)
app.get("/api/homes/:code", withHome, (req, res) => {
  res.json({ home: publicHome(req.home) });
});

/* ---------- tareas ---------- */

app.post("/api/homes/:code/tasks", withHome, wrap(async (req, res) => {
  const { title, notes, priority, assignedTo, dueDate, memberId } = req.body;
  if (!title || !title.trim())
    return res.status(400).json({ error: "Falta el título de la tarea" });
  if (!findMember(req.home, memberId))
    return res.status(400).json({ error: "Miembro inválido" });

  const task = {
    id: id(),
    title: title.trim(),
    notes: (notes || "").trim(),
    priority: ["baja", "media", "alta"].includes(priority) ? priority : "media",
    assignedTo: assignedTo || null,
    dueDate: dueDate || null,
    done: false,
    createdBy: memberId,
    createdAt: now(),
    completedAt: null,
  };
  await db.updateHome(req.code, (h) => h.tasks.unshift(task));
  res.json({ task });
}));

app.patch("/api/homes/:code/tasks/:id", withHome, wrap(async (req, res) => {
  const updated = await db.updateHome(req.code, (h) => {
    const t = h.tasks.find((x) => x.id === req.params.id);
    if (!t) return null;
    const b = req.body;
    if (typeof b.done === "boolean") {
      t.done = b.done;
      t.completedAt = b.done ? now() : null;
    }
    if (typeof b.title === "string" && b.title.trim()) t.title = b.title.trim();
    if (typeof b.notes === "string") t.notes = b.notes.trim();
    if (["baja", "media", "alta"].includes(b.priority)) t.priority = b.priority;
    if ("assignedTo" in b) t.assignedTo = b.assignedTo || null;
    if ("dueDate" in b) t.dueDate = b.dueDate || null;
    return t;
  });
  if (!updated) return res.status(404).json({ error: "Tarea no encontrada" });
  res.json({ task: updated });
}));

app.delete("/api/homes/:code/tasks/:id", withHome, wrap(async (req, res) => {
  await db.updateHome(req.code, (h) => { h.tasks = h.tasks.filter((x) => x.id !== req.params.id); });
  res.json({ ok: true });
}));

/* ---------- compras ---------- */

app.post("/api/homes/:code/shopping", withHome, wrap(async (req, res) => {
  const { name, qty, category, price, memberId } = req.body;
  if (!name || !name.trim())
    return res.status(400).json({ error: "Falta el nombre del artículo" });
  if (!findMember(req.home, memberId))
    return res.status(400).json({ error: "Miembro inválido" });

  const item = {
    id: id(),
    name: name.trim(),
    qty: Number(qty) > 0 ? Number(qty) : 1,
    category: (category || "General").trim(),
    price: Number(price) >= 0 ? Number(price) : 0,
    bought: false,
    createdBy: memberId,
    createdAt: now(),
  };
  await db.updateHome(req.code, (h) => h.shopping.unshift(item));
  res.json({ item });
}));

app.patch("/api/homes/:code/shopping/:id", withHome, wrap(async (req, res) => {
  const updated = await db.updateHome(req.code, (h) => {
    const it = h.shopping.find((x) => x.id === req.params.id);
    if (!it) return null;
    const b = req.body;
    if (typeof b.bought === "boolean") it.bought = b.bought;
    if (typeof b.name === "string" && b.name.trim()) it.name = b.name.trim();
    if (b.qty != null && Number(b.qty) > 0) it.qty = Number(b.qty);
    if (typeof b.category === "string" && b.category.trim()) it.category = b.category.trim();
    if (b.price != null && Number(b.price) >= 0) it.price = Number(b.price);
    return it;
  });
  if (!updated) return res.status(404).json({ error: "Artículo no encontrado" });
  res.json({ item: updated });
}));

app.delete("/api/homes/:code/shopping/:id", withHome, wrap(async (req, res) => {
  await db.updateHome(req.code, (h) => { h.shopping = h.shopping.filter((x) => x.id !== req.params.id); });
  res.json({ ok: true });
}));

/* ---------- transacciones (gastos / ganancias) ---------- */

app.post("/api/homes/:code/transactions", withHome, wrap(async (req, res) => {
  const { type, amount, category, description, date, memberId } = req.body;
  if (!["income", "expense"].includes(type))
    return res.status(400).json({ error: "Tipo inválido" });
  if (!(Number(amount) > 0))
    return res.status(400).json({ error: "El monto debe ser mayor a 0" });
  if (!findMember(req.home, memberId))
    return res.status(400).json({ error: "Miembro inválido" });

  const tx = {
    id: id(),
    type,
    amount: Number(amount),
    category: (category || (type === "income" ? "Ingreso" : "General")).trim(),
    description: (description || "").trim(),
    date: date || now().slice(0, 10),
    createdBy: memberId,
    createdAt: now(),
  };
  await db.updateHome(req.code, (h) => h.transactions.unshift(tx));
  res.json({ transaction: tx });
}));

app.delete("/api/homes/:code/transactions/:id", withHome, wrap(async (req, res) => {
  await db.updateHome(req.code, (h) => { h.transactions = h.transactions.filter((x) => x.id !== req.params.id); });
  res.json({ ok: true });
}));

/* ---------- fallback SPA ---------- */
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

/* ---------- manejador de errores ---------- */
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Error interno del servidor" });
});

app.listen(PORT, () => {
  console.log(`\n  🏠 Home-app corriendo en http://localhost:${PORT}\n`);
});
