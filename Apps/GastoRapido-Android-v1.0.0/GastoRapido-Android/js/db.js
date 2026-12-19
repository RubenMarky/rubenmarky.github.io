/** Capa mínima sobre IndexedDB (promesas). Todo queda en el dispositivo. */

const NOMBRE = 'gastorapido';
const VERSION = 1;
export const STORES = ['gastos', 'categorias', 'kv', 'backups'];

let dbPromise = null;

export function abrir() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) {
      reject(new Error('Este navegador no permite guardar datos locales (IndexedDB).'));
      return;
    }
    const req = indexedDB.open(NOMBRE, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('gastos')) {
        const s = db.createObjectStore('gastos', { keyPath: 'id' });
        s.createIndex('fecha', 'fecha');
      }
      if (!db.objectStoreNames.contains('categorias')) db.createObjectStore('categorias', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'k' });
      if (!db.objectStoreNames.contains('backups')) db.createObjectStore('backups', { keyPath: 'fecha' });
    };
    req.onsuccess = () => {
      const db = req.result;
      // Si otra pestaña actualiza la versión, cerramos para no bloquearla.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('La base está abierta en otra pestaña con una versión anterior. Cerrala y reintentá.'));
  });
  return dbPromise;
}

const reqP = (req) => new Promise((res, rej) => {
  req.onsuccess = () => res(req.result);
  req.onerror = () => rej(req.error);
});

const txDone = (tx) => new Promise((res, rej) => {
  tx.oncomplete = () => res();
  tx.onerror = () => rej(tx.error);
  tx.onabort = () => rej(tx.error || new Error('Transacción abortada'));
});

export async function todos(store) {
  const db = await abrir();
  return reqP(db.transaction(store).objectStore(store).getAll());
}

export async function obtener(store, key) {
  const db = await abrir();
  return reqP(db.transaction(store).objectStore(store).get(key));
}

export async function guardar(store, ...objs) {
  const db = await abrir();
  const tx = db.transaction(store, 'readwrite');
  const s = tx.objectStore(store);
  for (const o of objs.flat()) s.put(o);
  return txDone(tx);
}

export async function borrar(store, ...keys) {
  const db = await abrir();
  const tx = db.transaction(store, 'readwrite');
  const s = tx.objectStore(store);
  for (const k of keys.flat()) s.delete(k);
  return txDone(tx);
}

export async function claves(store) {
  const db = await abrir();
  return reqP(db.transaction(store).objectStore(store).getAllKeys());
}

/** Reemplaza atómicamente gastos y categorías (restaurar respaldo / borrar todo). */
export async function reemplazarDatos({ gastos, categorias }) {
  const db = await abrir();
  const tx = db.transaction(['gastos', 'categorias'], 'readwrite');
  const sg = tx.objectStore('gastos');
  const sc = tx.objectStore('categorias');
  sg.clear(); sc.clear();
  for (const g of gastos) sg.put(g);
  for (const c of categorias) sc.put(c);
  return txDone(tx);
}

/* ---------- clave / valor ---------- */
export async function kvGet(k, porDefecto = null) {
  const r = await obtener('kv', k);
  return r ? r.v : porDefecto;
}
export const kvSet = (k, v) => guardar('kv', { k, v });
