/**
 * Catalog Plus Offline Storage Engine (IndexedDB with safe in-memory fallback)
 *
 * Strictly scopes offline write capabilities to ONLY:
 *  1. ADD_CATEGORY  — Adding new product categories
 *  2. ADD_PRODUCT   — Adding single or batch products
 *  3. POS_SALE      — Completing single or batch POS sales
 *
 * All other operations remain online-only.
 */

import { __resetNetworkStatusForTests, isEffectiveOffline } from './networkStatus';

export const OFFLINE_OP_TYPES = Object.freeze({
  ADD_CATEGORY: 'ADD_CATEGORY',
  ADD_PRODUCT: 'ADD_PRODUCT',
  POS_SALE: 'POS_SALE',
});

export const ALLOWED_OFFLINE_OPS = new Set(Object.values(OFFLINE_OP_TYPES));

export const OFFLINE_QUEUE_EVENT = 'stockpro_offline_queue_changed';

const DB_NAME = 'stockpro_pwa_offline_v1';
const DB_VERSION = 1;
const STORE_SNAPSHOTS = 'snapshots';
const STORE_OUTBOX = 'outbox';
const STORE_ID_MAPS = 'idMaps';

// In-memory fallback when IndexedDB is unavailable (e.g., jsdom tests or private browsing)
const memoryFallback = {
  snapshots: new Map(),
  outbox: new Map(),
  idMaps: new Map(),
};

let dbPromise = null;

export function isIndexedDBSupported() {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

export function isBrowserOffline() {
  return isEffectiveOffline();
}

export function isNetworkError(error) {
  if (isBrowserOffline()) return true;
  if (!error) return false;
  if (error.name === 'AbortError') return false;
  if (error instanceof TypeError) return true;
  const msg = String(error.message || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('fetch failed') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('offline')
  );
}

export function generateOfflineId(prefix = 'offline') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isOfflineTempId(id) {
  return typeof id === 'string' && id.startsWith('offline-');
}

export function normalizeTenantKey(tenantId) {
  return String(tenantId ?? 'default');
}

export function emitOfflineQueueChanged(tenantKey) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(OFFLINE_QUEUE_EVENT, {
        detail: { tenantKey: normalizeTenantKey(tenantKey) },
      })
    );
  } catch {
    // Ignore event dispatch failures in restricted environments
  }
}

function openDB() {
  if (!isIndexedDBSupported()) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'tenantKey' });
        }
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          const outbox = db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
          outbox.createIndex('tenantKey', 'tenantKey', { unique: false });
          outbox.createIndex('status', 'status', { unique: false });
          outbox.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_ID_MAPS)) {
          const maps = db.createObjectStore(STORE_ID_MAPS, { keyPath: 'key' });
          maps.createIndex('tenantKey', 'tenantKey', { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function runTx(db, storeName, mode, operation) {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = operation(store);
      let resultValue;

      if (req && typeof req === 'object' && 'onsuccess' in req) {
        req.onsuccess = () => {
          resultValue = req.result;
        };
        req.onerror = () => reject(req.error);
      }

      tx.oncomplete = () => resolve(resultValue);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    } catch (err) {
      reject(err);
    }
  });
}

// ── Snapshot Cache (for offline read access in POS, Products, Categories) ───

export async function saveDashboardSnapshot(tenantId, snapshot) {
  const tenantKey = normalizeTenantKey(tenantId);
  const record = {
    tenantKey,
    products: Array.isArray(snapshot?.products)
      ? snapshot.products.filter((p) => !p?._offlinePending)
      : [],
    categories: Array.isArray(snapshot?.categories)
      ? snapshot.categories.filter((c) => !c?._offlinePending)
      : [],
    customers: Array.isArray(snapshot?.customers) ? snapshot.customers : [],
    suppliers: Array.isArray(snapshot?.suppliers) ? snapshot.suppliers : [],
    sales: Array.isArray(snapshot?.sales)
      ? snapshot.sales.filter((s) => !s?._offlinePending)
      : [],
    purchases: Array.isArray(snapshot?.purchases) ? snapshot.purchases : [],
    lowStock: Array.isArray(snapshot?.lowStock) ? snapshot.lowStock : [],
    stockMovements: Array.isArray(snapshot?.stockMovements) ? snapshot.stockMovements : [],
    stats: snapshot?.stats || {
      totalProducts: 0,
      totalSales: 0,
      totalPurchases: 0,
      lowStockCount: 0,
    },
    updatedAt: new Date().toISOString(),
  };

  const db = await openDB();
  if (!db) {
    memoryFallback.snapshots.set(tenantKey, record);
    return record;
  }

  try {
    await runTx(db, STORE_SNAPSHOTS, 'readwrite', (store) => store.put(record));
  } catch {
    memoryFallback.snapshots.set(tenantKey, record);
  }
  return record;
}

export async function loadDashboardSnapshot(tenantId) {
  const tenantKey = normalizeTenantKey(tenantId);
  const db = await openDB();
  if (!db) {
    return memoryFallback.snapshots.get(tenantKey) || null;
  }

  try {
    const rec = await runTx(db, STORE_SNAPSHOTS, 'readonly', (store) => store.get(tenantKey));
    return rec || memoryFallback.snapshots.get(tenantKey) || null;
  } catch {
    return memoryFallback.snapshots.get(tenantKey) || null;
  }
}

// ── Outbox Queue (STRICTLY ADD_CATEGORY, ADD_PRODUCT, POS_SALE) ─────────────

export async function enqueueOfflineOperation(tenantId, operation) {
  if (!operation || !ALLOWED_OFFLINE_OPS.has(operation.type)) {
    throw new Error(
      `Unsupported offline operation "${operation?.type || 'unknown'}". Only POS sales, adding products, and adding categories are supported offline.`
    );
  }

  const tenantKey = normalizeTenantKey(tenantId);
  const now = new Date().toISOString();
  const entry = {
    id: operation.id || generateOfflineId('op'),
    tenantKey,
    type: operation.type,
    status: 'pending',
    createdAt: operation.createdAt || now,
    updatedAt: now,
    attempts: 0,
    lastError: null,
    idempotencyKey: operation.idempotencyKey || generateOfflineId('idem'),
    summary: operation.summary || operation.type,
    payload: operation.payload,
    optimisticRecords: operation.optimisticRecords || null,
  };

  const db = await openDB();
  if (!db) {
    memoryFallback.outbox.set(entry.id, entry);
  } else {
    try {
      await runTx(db, STORE_OUTBOX, 'readwrite', (store) => store.put(entry));
    } catch {
      memoryFallback.outbox.set(entry.id, entry);
    }
  }

  emitOfflineQueueChanged(tenantKey);
  return entry;
}

export async function getOfflineOutbox(tenantId) {
  const tenantKey = normalizeTenantKey(tenantId);
  const db = await openDB();
  let items;

  if (!db) {
    items = Array.from(memoryFallback.outbox.values()).filter((i) => i.tenantKey === tenantKey);
  } else {
    try {
      items = await runTx(db, STORE_OUTBOX, 'readonly', (store) =>
        store.index('tenantKey').getAll(tenantKey)
      );
      items = Array.isArray(items) ? items : [];
    } catch {
      items = Array.from(memoryFallback.outbox.values()).filter((i) => i.tenantKey === tenantKey);
    }
  }

  return items.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}

export async function updateOfflineOperation(id, patch) {
  const db = await openDB();
  let updated = null;

  if (!db) {
    const existing = memoryFallback.outbox.get(id);
    if (!existing) return null;
    updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    memoryFallback.outbox.set(id, updated);
  } else {
    try {
      const existing = await runTx(db, STORE_OUTBOX, 'readonly', (store) => store.get(id));
      if (!existing) return null;
      updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
      await runTx(db, STORE_OUTBOX, 'readwrite', (store) => store.put(updated));
    } catch {
      const existing = memoryFallback.outbox.get(id);
      if (!existing) return null;
      updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
      memoryFallback.outbox.set(id, updated);
    }
  }

  if (updated) {
    emitOfflineQueueChanged(updated.tenantKey);
  }
  return updated;
}

export async function removeOfflineOperation(id, tenantId = null) {
  const db = await openDB();
  let resolvedTenant = tenantId;

  if (!db) {
    const existing = memoryFallback.outbox.get(id);
    if (existing && !resolvedTenant) resolvedTenant = existing.tenantKey;
    memoryFallback.outbox.delete(id);
  } else {
    try {
      const existing = await runTx(db, STORE_OUTBOX, 'readonly', (store) => store.get(id));
      if (existing && !resolvedTenant) resolvedTenant = existing.tenantKey;
      await runTx(db, STORE_OUTBOX, 'readwrite', (store) => store.delete(id));
    } catch {
      const existing = memoryFallback.outbox.get(id);
      if (existing && !resolvedTenant) resolvedTenant = existing.tenantKey;
      memoryFallback.outbox.delete(id);
    }
  }

  if (resolvedTenant !== null && resolvedTenant !== undefined) {
    emitOfflineQueueChanged(resolvedTenant);
  }
}

// ── Temp ID -> Server ID Mapping Store ──────────────────────────────────────

export async function saveIdMapping(tenantId, entityType, tempId, serverId) {
  const tenantKey = normalizeTenantKey(tenantId);
  const key = `${tenantKey}:${entityType}:${tempId}`;
  const rec = {
    key,
    tenantKey,
    entityType,
    tempId,
    serverId,
    createdAt: new Date().toISOString(),
  };

  const db = await openDB();
  if (!db) {
    memoryFallback.idMaps.set(key, rec);
    return rec;
  }

  try {
    await runTx(db, STORE_ID_MAPS, 'readwrite', (store) => store.put(rec));
  } catch {
    memoryFallback.idMaps.set(key, rec);
  }
  return rec;
}

export async function getIdMappings(tenantId) {
  const tenantKey = normalizeTenantKey(tenantId);
  const db = await openDB();
  let rows;

  if (!db) {
    rows = Array.from(memoryFallback.idMaps.values()).filter((r) => r.tenantKey === tenantKey);
  } else {
    try {
      rows = await runTx(db, STORE_ID_MAPS, 'readonly', (store) =>
        store.index('tenantKey').getAll(tenantKey)
      );
      rows = Array.isArray(rows) ? rows : [];
    } catch {
      rows = Array.from(memoryFallback.idMaps.values()).filter((r) => r.tenantKey === tenantKey);
    }
  }

  const maps = { category: new Map(), product: new Map() };
  rows.forEach((r) => {
    if (r?.entityType === 'category') maps.category.set(String(r.tempId), r.serverId);
    if (r?.entityType === 'product') maps.product.set(String(r.tempId), r.serverId);
  });
  return maps;
}

// ── Rehydrate Optimistic State from Pending Outbox onto Snapshot ────────────

export function applyPendingOutboxToSnapshot(baseSnapshot, outboxItems = []) {
  const base = baseSnapshot || {
    products: [],
    categories: [],
    customers: [],
    suppliers: [],
    sales: [],
    purchases: [],
    lowStock: [],
    stockMovements: [],
    stats: { totalProducts: 0, totalSales: 0, totalPurchases: 0, lowStockCount: 0 },
  };

  const categories = [...(base.categories || [])];
  const products = [...(base.products || [])];
  const customers = [...(base.customers || [])];
  const sales = [...(base.sales || [])];

  const categoryIds = new Set(categories.map((c) => String(c.id)));
  const productIds = new Set(products.map((p) => String(p.id)));
  const saleIds = new Set(sales.map((s) => String(s.id)));

  const activeItems = (outboxItems || []).filter((item) => item.status !== 'synced');

  // 1. Apply pending categories first
  activeItems
    .filter((i) => i.type === OFFLINE_OP_TYPES.ADD_CATEGORY)
    .forEach((op) => {
      const cat = op.optimisticRecords?.category;
      if (cat && !categoryIds.has(String(cat.id))) {
        categoryIds.add(String(cat.id));
        categories.push({ ...cat, _offlinePending: true, _offlineOpId: op.id });
      }
    });

  // 2. Apply pending products (and any inline new categories they declared)
  activeItems
    .filter((i) => i.type === OFFLINE_OP_TYPES.ADD_PRODUCT)
    .forEach((op) => {
      const newCats = op.optimisticRecords?.categories || [];
      newCats.forEach((cat) => {
        if (cat && !categoryIds.has(String(cat.id))) {
          categoryIds.add(String(cat.id));
          categories.push({ ...cat, _offlinePending: true, _offlineOpId: op.id });
        }
      });

      const newProds = op.optimisticRecords?.products || [];
      newProds.forEach((prod) => {
        if (prod && !productIds.has(String(prod.id))) {
          productIds.add(String(prod.id));
          products.push({ ...prod, _offlinePending: true, _offlineOpId: op.id });
        }
      });
    });

  // 3. Apply pending POS sales & deduct optimistic stock
  const qtyDeductions = {};
  const pendingSales = [];

  activeItems
    .filter((i) => i.type === OFFLINE_OP_TYPES.POS_SALE)
    .forEach((op) => {
      const opSales = op.optimisticRecords?.sales || [];
      opSales.forEach((sale) => {
        if (sale && !saleIds.has(String(sale.id))) {
          saleIds.add(String(sale.id));
          pendingSales.push({ ...sale, _offlinePending: true, _offlineOpId: op.id });
          const items = sale.sale_items || sale.saleItems || [];
          items.forEach((it) => {
            const key = String(it.product_id);
            qtyDeductions[key] = (qtyDeductions[key] || 0) + Number(it.quantity || 0);
          });
        }
      });
    });

  const adjustedProducts = products.map((p) => {
    const deducted = qtyDeductions[String(p.id)] || 0;
    if (deducted <= 0) return p;
    return {
      ...p,
      stock: Math.max(0, Number(p.stock || 0) - deducted),
    };
  });

  const mergedSales = [...pendingSales.reverse(), ...sales];
  const lowStock = adjustedProducts.filter(
    (p) => Number(p.stock || 0) <= Number(p.reorder_level || 10)
  );

  return {
    ...base,
    products: adjustedProducts,
    categories,
    customers,
    sales: mergedSales,
    lowStock,
    stats: {
      totalProducts: adjustedProducts.length,
      totalSales: mergedSales.reduce((sum, s) => sum + parseFloat(s.total_amount || 0), 0),
      totalPurchases: (base.purchases || []).reduce(
        (sum, p) => sum + parseFloat(p.total_amount || 0),
        0
      ),
      lowStockCount: lowStock.length,
    },
  };
}

// ── Utility helpers for Offline Product & File capture ──────────────────────

export function generateLocalSku(name, existingProducts = []) {
  const clean = String(name || '').trim().replace(/\s+/g, ' ');
  let prefix = 'XX';
  if (clean.length > 0) {
    const words = clean.split(' ');
    prefix = words.length >= 2 ? `${words[0][0]}${words[1][0]}` : clean.slice(0, 2);
  }
  const existingSkus = new Set(
    (existingProducts || []).map((p) => String(p?.sku || '').trim().toLowerCase())
  );
  for (let n = 1; n <= 9999; n += 1) {
    const candidate = `${prefix}-${String(n).padStart(3, '0')}`;
    if (!existingSkus.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `${prefix}-${Date.now().toString().slice(-4)}`;
}

export function fileToDataUrl(file) {
  return new Promise((resolve) => {
    if (!file || typeof FileReader === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    } catch {
      resolve(null);
    }
  });
}

// Test helper to reset in-memory state cleanly between Vitest tests
export function __resetOfflineStoreForTests() {
  memoryFallback.snapshots.clear();
  memoryFallback.outbox.clear();
  memoryFallback.idMaps.clear();
  dbPromise = null;
  __resetNetworkStatusForTests();
}
