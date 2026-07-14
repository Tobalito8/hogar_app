/**
 * Capa de almacenamiento con dos backends:
 *   - Si existe la variable de entorno MONGODB_URI  -> MongoDB Atlas (persistente, para producción).
 *   - Si no                                          -> archivo local data.json (para desarrollo).
 *
 * Todas las funciones son asíncronas para que ambos backends sean intercambiables.
 */
const fs = require("fs");
const path = require("path");

const USE_MONGO = !!process.env.MONGODB_URI;
const DATA_FILE = path.join(__dirname, "data.json");

/* ============ Backend: MongoDB ============ */
let mongoInit = null;
let collection = null;

function initMongo() {
  if (mongoInit) return mongoInit;
  const { MongoClient } = require("mongodb");
  const client = new MongoClient(process.env.MONGODB_URI);
  mongoInit = client.connect().then(async () => {
    const dbName = process.env.MONGODB_DB || "homeapp";
    collection = client.db(dbName).collection("homes");
    try {
      await collection.createIndex({ code: 1 }, { unique: true });
    } catch (_) {}
    console.log("  🗄  Usando MongoDB para persistencia");
    return collection;
  });
  return mongoInit;
}

/* ============ Backend: archivo JSON ============ */
let cache = null;
function loadFile() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch (_) {
    cache = { homes: {} };
    saveFile();
  }
  return cache;
}
function saveFile() {
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), "utf8");
  fs.renameSync(tmp, DATA_FILE);
}

/* ============ API pública (async) ============ */

async function getHome(code) {
  if (USE_MONGO) {
    await initMongo();
    return collection.findOne({ code }, { projection: { _id: 0 } });
  }
  const db = loadFile();
  return db.homes[code] || null;
}

async function createHome(home) {
  if (USE_MONGO) {
    await initMongo();
    await collection.insertOne({ ...home });
    return home;
  }
  const db = loadFile();
  db.homes[home.code] = home;
  saveFile();
  return home;
}

/**
 * Lee el hogar, aplica `mutator(home)` (que modifica el objeto en sitio) y persiste.
 * Devuelve lo que retorne el mutator, o el hogar completo si retorna undefined.
 */
async function updateHome(code, mutator) {
  if (USE_MONGO) {
    await initMongo();
    const doc = await collection.findOne({ code });
    if (!doc) return null;
    const result = mutator(doc);
    await collection.replaceOne({ code }, doc);
    return result === undefined ? doc : result;
  }
  const db = loadFile();
  const home = db.homes[code];
  if (!home) return null;
  const result = mutator(home);
  saveFile();
  return result === undefined ? home : result;
}

module.exports = { getHome, createHome, updateHome };
