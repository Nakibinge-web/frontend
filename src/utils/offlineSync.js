/**
 * Catalog Plus Offline Queue Helpers & Dependency-Ordered Sync Engine
 *
 * Sync order on reconnect:
 *   1. ADD_CATEGORY  -> maps offline temp category ID -> real server ID
 *   2. ADD_PRODUCT   -> resolves temp category IDs -> maps offline temp product ID -> real server ID
 *   3. POS_SALE      -> resolves temp product IDs -> submits via /api/sales/bulk with X-Idempotency-Key
 */

import { API_URL as API } from '../config/api';
import { requestBackgroundSync } from '../serviceWorkerRegistration';
import {
  OFFLINE_OP_TYPES,
  enqueueOfflineOperation,
  fileToDataUrl,
  generateOfflineId,
  getIdMappings,
  getOfflineOutbox,
  isBrowserOffline,
  isNetworkError,
  isOfflineTempId,
  normalizeTenantKey,
  removeOfflineOperation,
  saveIdMapping,
  updateOfflineOperation,
} from './offlineStore';

const OP_PRIORITY = {
  [OFFLINE_OP_TYPES.ADD_CATEGORY]: 1,
  [OFFLINE_OP_TYPES.ADD_PRODUCT]: 2,
  [OFFLINE_OP_TYPES.POS_SALE]: 3,
};

const syncInFlight = new Map();

// ── Queue Creators (for the 3 allowed offline actions) ──────────────────────

export async function queueOfflineCategory({ tenantId, name, description = '' }) {
  const tempId = generateOfflineId('offline-cat');
  const trimmedName = String(name || '').trim();
  const trimmedDesc = String(description || '').trim();
  const now = new Date().toISOString();

  const optimisticCategory = {
    id: tempId,
    tenant_id: tenantId,
    name: trimmedName,
    description: trimmedDesc,
    products_count: 0,
    created_at: now,
    updated_at: now,
    _offlinePending: true,
  };

  const op = await enqueueOfflineOperation(tenantId, {
    type: OFFLINE_OP_TYPES.ADD_CATEGORY,
    summary: `Add Category: ${trimmedName}`,
    payload: {
      tempId,
      name: trimmedName,
      description: trimmedDesc,
    },
    optimisticRecords: {
      category: optimisticCategory,
    },
  });

  requestBackgroundSync().catch(() => {});

  return {
    operation: op,
    category: { ...optimisticCategory, _offlineOpId: op.id },
  };
}

export async function queueOfflineProducts({
  tenantId,
  items = [],
  existingCategories = [],
  existingSuppliers = [],
}) {
  const now = new Date().toISOString();
  const categoryById = new Map(
    (existingCategories || []).map((c) => [String(c.id), c])
  );
  const supplierById = new Map(
    (existingSuppliers || []).map((s) => [String(s.id), s])
  );

  const inlineNewCats = [];
  const inlineNewCatByName = new Map();

  const serializedItems = [];
  const optimisticProducts = [];

  for (const item of items) {
    const tempId = generateOfflineId('offline-prod');
    const trimmedName = String(item.name || '').trim();
    const trimmedCode = String(item.code_value || '').trim();
    const codeType = item.code_type || 'barcode';
    const barcode = codeType === 'barcode' && trimmedCode ? trimmedCode : '';
    const qrCode = codeType === 'qr_code' && trimmedCode ? trimmedCode : '';

    let resolvedCategory = null;
    let resolvedCategoryId = null;
    let newCategoryName = '';

    if (item.category_mode === 'existing' && item.category_id) {
      resolvedCategoryId = item.category_id;
      resolvedCategory = categoryById.get(String(item.category_id)) || null;
    } else if (item.category_mode === 'new' && String(item.new_category || '').trim()) {
      newCategoryName = String(item.new_category).trim();
      const lower = newCategoryName.toLowerCase();
      if (inlineNewCatByName.has(lower)) {
        resolvedCategory = inlineNewCatByName.get(lower);
      } else {
        const inlineTempCat = {
          id: generateOfflineId('offline-cat'),
          tenant_id: tenantId,
          name: newCategoryName,
          description: '',
          products_count: 0,
          created_at: now,
          _offlinePending: true,
        };
        inlineNewCatByName.set(lower, inlineTempCat);
        inlineNewCats.push(inlineTempCat);
        resolvedCategory = inlineTempCat;
      }
      resolvedCategoryId = resolvedCategory.id;
    }

    const supplier = item.supplier_id ? supplierById.get(String(item.supplier_id)) || null : null;

    let imageDataUrl = null;
    let imageBlob = null;
    let imageName = null;
    let imageType = null;
    if (item.image && typeof item.image === 'object') {
      imageBlob = item.image;
      imageName = item.image.name || 'product-image.png';
      imageType = item.image.type || 'image/png';
      imageDataUrl = await fileToDataUrl(item.image);
    }

    const numericStock = Number(item.stock ?? 0);
    const numericPrice = Number(item.price ?? 0);
    const numericCost =
      item.cost_price !== '' && item.cost_price !== null && item.cost_price !== undefined
        ? Number(item.cost_price)
        : null;
    const numericReorder =
      item.reorder_level !== '' && item.reorder_level !== null && item.reorder_level !== undefined
        ? Number(item.reorder_level)
        : 0;

    serializedItems.push({
      tempId,
      name: trimmedName,
      sku: String(item.sku || '').trim(),
      code_type: codeType,
      barcode,
      qr_code: qrCode,
      unit: item.unit || '',
      category_mode: item.category_mode || 'existing',
      category_id: item.category_mode === 'existing' ? (item.category_id || '') : '',
      category_name: resolvedCategory?.name || newCategoryName || '',
      new_category: newCategoryName,
      supplier_id: item.supplier_id || '',
      stock: numericStock,
      cost_price: numericCost !== null && !Number.isNaN(numericCost) ? String(numericCost) : '',
      price: String(numericPrice),
      reorder_level: String(Number.isNaN(numericReorder) ? 0 : numericReorder),
      description: String(item.description || '').trim(),
      track_expiry: Boolean(item.track_expiry),
      manufacture_date: item.track_expiry ? item.manufacture_date || '' : '',
      expiry_date: item.track_expiry ? item.expiry_date || '' : '',
      imageBlob,
      imageName,
      imageType,
    });

    optimisticProducts.push({
      id: tempId,
      tenant_id: tenantId,
      name: trimmedName,
      sku: String(item.sku || '').trim() || null,
      barcode: barcode || null,
      qr_code: qrCode || null,
      code_type: codeType,
      unit: item.unit || null,
      category_id: resolvedCategoryId,
      category: resolvedCategory,
      supplier_id: item.supplier_id ? Number(item.supplier_id) || item.supplier_id : null,
      supplier,
      stock: numericStock,
      cost_price: numericCost,
      price: numericPrice,
      reorder_level: Number.isNaN(numericReorder) ? 0 : numericReorder,
      description: String(item.description || '').trim() || null,
      track_expiry: Boolean(item.track_expiry),
      manufacture_date: item.track_expiry ? item.manufacture_date || null : null,
      expiry_date: item.track_expiry ? item.expiry_date || null : null,
      image_url: imageDataUrl,
      image_path: null,
      created_at: now,
      updated_at: now,
      _offlinePending: true,
    });
  }

  const summary =
    serializedItems.length === 1
      ? `Add Product: ${serializedItems[0].name}`
      : `Add ${serializedItems.length} Products (${serializedItems.map((i) => i.name).slice(0, 2).join(', ')}${serializedItems.length > 2 ? '…' : ''})`;

  const op = await enqueueOfflineOperation(tenantId, {
    type: OFFLINE_OP_TYPES.ADD_PRODUCT,
    summary,
    payload: {
      items: serializedItems,
    },
    optimisticRecords: {
      products: optimisticProducts,
      categories: inlineNewCats,
    },
  });

  requestBackgroundSync().catch(() => {});

  const taggedProducts = optimisticProducts.map((p) => ({ ...p, _offlineOpId: op.id }));
  return {
    operation: op,
    products: taggedProducts,
    result: taggedProducts.length === 1 ? taggedProducts[0] : taggedProducts,
  };
}

export async function queueOfflinePosSales({
  tenantId,
  user,
  salesPayloads = [],
  salePreviewMeta = [],
  idempotencyKey = null,
}) {
  const now = new Date().toISOString();
  const idemKey = idempotencyKey || generateOfflineId('pos-sale');

  const optimisticSales = salesPayloads.map((salePayload, idx) => {
    const meta = salePreviewMeta[idx] || {};
    const tempSaleId = generateOfflineId('offline-sale');
    const itemsMeta = meta.items || [];

    const saleItems = (salePayload.items || []).map((it, itemIdx) => {
      const m = itemsMeta[itemIdx] || {};
      const qty = Number(it.quantity || 0);
      const price = Number(it.price || 0);
      return {
        id: `${tempSaleId}-item-${itemIdx}`,
        sale_id: tempSaleId,
        product_id: it.product_id,
        quantity: qty,
        price,
        subtotal: qty * price,
        product: {
          id: it.product_id,
          name: m.name || `Product #${it.product_id}`,
          price,
        },
      };
    });

    const subtotal = saleItems.reduce((sum, i) => sum + Number(i.subtotal || 0), 0);
    const discount = Number(salePayload.discount_amount || 0);
    const tax = Number(salePayload.tax_amount || 0);
    const total = Math.max(0, subtotal - discount + tax);

    let customer = null;
    if (salePayload.customer_type === 'existing' && meta.customer) {
      customer = meta.customer;
    } else if (salePayload.customer_type === 'new' && salePayload.new_customer?.name) {
      customer = {
        id: generateOfflineId('offline-cust'),
        name: salePayload.new_customer.name,
        phone: salePayload.new_customer.phone || null,
        email: salePayload.new_customer.email || null,
      };
    }

    return {
      id: tempSaleId,
      user_id: user?.id || null,
      user: user ? { id: user.id, name: user.name, email: user.email } : null,
      tenant: user?.tenant || null,
      customer_id: customer?.id || null,
      customer,
      discount_type: salePayload.discount_type || null,
      discount_amount: discount || null,
      tax_amount: tax || null,
      total_amount: total,
      payment_method: salePayload.payment_method,
      notes: salePayload.notes || null,
      sale_date: now,
      created_at: now,
      sale_items: saleItems,
      saleItems,
      _offlinePending: true,
    };
  });

  const totalAmount = optimisticSales.reduce((s, sale) => s + Number(sale.total_amount || 0), 0);
  const totalItems = optimisticSales.reduce(
    (s, sale) => s + (sale.sale_items || []).reduce((k, i) => k + Number(i.quantity || 0), 0),
    0
  );

  const summary =
    optimisticSales.length === 1
      ? `POS Sale — UGX ${totalAmount.toLocaleString()} (${totalItems} item${totalItems === 1 ? '' : 's'})`
      : `POS Batch (${optimisticSales.length} sales) — UGX ${totalAmount.toLocaleString()}`;

  const op = await enqueueOfflineOperation(tenantId, {
    type: OFFLINE_OP_TYPES.POS_SALE,
    idempotencyKey: idemKey,
    summary,
    payload: {
      idempotency_key: idemKey,
      sales: salesPayloads,
    },
    optimisticRecords: {
      sales: optimisticSales,
    },
  });

  requestBackgroundSync().catch(() => {});

  const taggedSales = optimisticSales.map((s) => ({ ...s, _offlineOpId: op.id }));
  return {
    operation: op,
    sales: taggedSales,
  };
}

// ── Internal Sync Executors ─────────────────────────────────────────────────

async function syncAddCategory(op, { token, apiUrl, tenantKey, idMaps }) {
  const res = await fetch(`${apiUrl}/categories`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      name: op.payload.name,
      description: op.payload.description || '',
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.message || `Failed to sync category (HTTP ${res.status})`);
    err.httpStatus = res.status;
    throw err;
  }

  const serverCat = data?.data;
  if (serverCat?.id && op.payload.tempId) {
    idMaps.category.set(String(op.payload.tempId), serverCat.id);
    await saveIdMapping(tenantKey, 'category', op.payload.tempId, serverCat.id);
  }
  return serverCat;
}

async function syncAddProduct(op, { token, apiUrl, tenantKey, idMaps }) {
  const items = op.payload?.items || [];
  if (items.length === 0) return [];

  const resolveCategoryFields = (entry) => {
    if (entry.category_mode === 'existing' && entry.category_id) {
      const rawCatId = String(entry.category_id);
      if (isOfflineTempId(rawCatId)) {
        const mapped = idMaps.category.get(rawCatId);
        if (mapped) {
          return { category_id: String(mapped), new_category: '' };
        }
        // Fallback: if temp category wasn't mapped, pass category_name as new_category
        if (entry.category_name) {
          return { category_id: '', new_category: entry.category_name };
        }
        return { category_id: '', new_category: '' };
      }
      return { category_id: rawCatId, new_category: '' };
    }
    if (entry.new_category) {
      return { category_id: '', new_category: entry.new_category };
    }
    return { category_id: '', new_category: '' };
  };

  if (items.length === 1) {
    const entry = items[0];
    const fd = new FormData();
    fd.append('name', entry.name);
    if (entry.sku) fd.append('sku', entry.sku);
    fd.append('code_type', entry.code_type || 'barcode');
    fd.append('barcode', entry.code_type === 'barcode' ? (entry.barcode || '') : '');
    fd.append('qr_code', entry.code_type === 'qr_code' ? (entry.qr_code || '') : '');
    fd.append('unit', entry.unit || '');
    if (entry.supplier_id) fd.append('supplier_id', String(entry.supplier_id));
    fd.append('stock', String(entry.stock));
    if (entry.cost_price !== '' && entry.cost_price !== null && entry.cost_price !== undefined) {
      fd.append('cost_price', String(entry.cost_price));
    }
    fd.append('price', String(entry.price));
    fd.append('reorder_level', String(entry.reorder_level || 0));
    fd.append('description', entry.description || '');
    fd.append('track_expiry', entry.track_expiry ? 1 : 0);
    if (entry.track_expiry) {
      if (entry.manufacture_date) fd.append('manufacture_date', entry.manufacture_date);
      if (entry.expiry_date) fd.append('expiry_date', entry.expiry_date);
    }

    const { category_id, new_category } = resolveCategoryFields(entry);
    if (category_id) fd.append('category_id', category_id);
    else if (new_category) fd.append('new_category', new_category);

    if (entry.imageBlob) {
      fd.append('image', entry.imageBlob, entry.imageName || 'product-image.png');
    }

    const res = await fetch(`${apiUrl}/products`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data?.message || `Failed to sync product (HTTP ${res.status})`);
      err.httpStatus = res.status;
      throw err;
    }

    const serverProd = data?.data;
    if (serverProd?.id && entry.tempId) {
      idMaps.product.set(String(entry.tempId), serverProd.id);
      await saveIdMapping(tenantKey, 'product', entry.tempId, serverProd.id);
    }
    return [serverProd];
  }

  // Batch product sync
  const fd = new FormData();
  items.forEach((entry, idx) => {
    const pre = `products[${idx}]`;
    fd.append(`${pre}[name]`, entry.name);
    if (entry.sku) fd.append(`${pre}[sku]`, entry.sku);
    fd.append(`${pre}[code_type]`, entry.code_type || 'barcode');
    if (entry.code_type === 'barcode' && entry.barcode) fd.append(`${pre}[barcode]`, entry.barcode);
    if (entry.code_type === 'qr_code' && entry.qr_code) fd.append(`${pre}[qr_code]`, entry.qr_code);
    if (entry.unit) fd.append(`${pre}[unit]`, entry.unit);
    if (entry.supplier_id) fd.append(`${pre}[supplier_id]`, String(entry.supplier_id));
    fd.append(`${pre}[stock]`, String(entry.stock));
    if (entry.cost_price !== '' && entry.cost_price !== null && entry.cost_price !== undefined) {
      fd.append(`${pre}[cost_price]`, String(entry.cost_price));
    }
    fd.append(`${pre}[price]`, String(entry.price));
    fd.append(`${pre}[reorder_level]`, String(entry.reorder_level || 0));
    if (entry.description) fd.append(`${pre}[description]`, entry.description);
    fd.append(`${pre}[track_expiry]`, entry.track_expiry ? 1 : 0);
    if (entry.track_expiry) {
      if (entry.manufacture_date) fd.append(`${pre}[manufacture_date]`, entry.manufacture_date);
      if (entry.expiry_date) fd.append(`${pre}[expiry_date]`, entry.expiry_date);
    }

    const { category_id, new_category } = resolveCategoryFields(entry);
    if (category_id) fd.append(`${pre}[category_id]`, category_id);
    else if (new_category) fd.append(`${pre}[new_category]`, new_category);

    if (entry.imageBlob) {
      fd.append(`images[${idx}]`, entry.imageBlob, entry.imageName || `product-${idx}.png`);
    }
  });

  const res = await fetch(`${apiUrl}/products/bulk`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    body: fd,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detailMsg = Array.isArray(data?.errors)
      ? data.errors.map((e) => `"${e.name}": ${e.error}`).join('; ')
      : data?.message;
    const err = new Error(detailMsg || `Failed to sync products batch (HTTP ${res.status})`);
    err.httpStatus = res.status;
    throw err;
  }

  const createdList = Array.isArray(data?.data) ? data.data : [];
  for (let i = 0; i < items.length; i += 1) {
    const tempId = items[i]?.tempId;
    const serverProd = createdList[i];
    if (tempId && serverProd?.id) {
      idMaps.product.set(String(tempId), serverProd.id);
      await saveIdMapping(tenantKey, 'product', tempId, serverProd.id);
    }
  }

  return createdList;
}

async function syncPosSale(op, { token, apiUrl, idMaps }) {
  const rawSales = op.payload?.sales || [];
  if (rawSales.length === 0) return [];

  const resolvedSales = rawSales.map((sale) => {
    const resolvedItems = (sale.items || []).map((item) => {
      const rawPid = item.product_id;
      if (isOfflineTempId(String(rawPid))) {
        const mapped = idMaps.product.get(String(rawPid));
        if (!mapped) {
          const err = new Error(
            'This sale includes a product created offline that has not synced yet. Sync or resolve the product first.'
          );
          err.httpStatus = 422;
          throw err;
        }
        return {
          product_id: Number(mapped),
          quantity: Number(item.quantity),
          price: Number(item.price),
        };
      }
      return {
        product_id: Number(rawPid),
        quantity: Number(item.quantity),
        price: Number(item.price),
      };
    });

    return {
      ...sale,
      items: resolvedItems,
    };
  });

  const idemKey = op.payload?.idempotency_key || op.idempotencyKey;

  const res = await fetch(`${apiUrl}/sales/bulk`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Idempotency-Key': idemKey,
    },
    body: JSON.stringify({
      idempotency_key: idemKey,
      sales: resolvedSales,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.message || `Failed to sync POS sale (HTTP ${res.status})`);
    err.httpStatus = res.status;
    throw err;
  }

  return data?.data || [];
}

// ── Main Sync Runner ────────────────────────────────────────────────────────

export async function syncOfflineQueue({
  tenantId,
  token,
  apiUrl = API,
  includeFailed = false,
} = {}) {
  const tenantKey = normalizeTenantKey(tenantId);

  if (!token || isBrowserOffline()) {
    return { synced: 0, failed: 0, remaining: 0, stoppedOffline: true };
  }

  if (syncInFlight.has(tenantKey)) {
    return syncInFlight.get(tenantKey);
  }

  const runPromise = (async () => {
    const allItems = await getOfflineOutbox(tenantKey);
    const queue = allItems
      .filter((item) =>
        includeFailed
          ? item.status === 'pending' || item.status === 'failed'
          : item.status === 'pending'
      )
      .sort((a, b) => {
        const pa = OP_PRIORITY[a.type] || 99;
        const pb = OP_PRIORITY[b.type] || 99;
        if (pa !== pb) return pa - pb;
        return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
      });

    if (queue.length === 0) {
      return { synced: 0, failed: 0, remaining: allItems.length, stoppedOffline: false };
    }

    const idMaps = await getIdMappings(tenantKey);
    let synced = 0;
    let failed = 0;
    let stoppedOffline = false;
    let authRequired = false;

    for (const op of queue) {
      if (isBrowserOffline()) {
        stoppedOffline = true;
        break;
      }

      await updateOfflineOperation(op.id, { status: 'syncing', lastError: null });

      try {
        if (op.type === OFFLINE_OP_TYPES.ADD_CATEGORY) {
          await syncAddCategory(op, { token, apiUrl, tenantKey, idMaps });
        } else if (op.type === OFFLINE_OP_TYPES.ADD_PRODUCT) {
          await syncAddProduct(op, { token, apiUrl, tenantKey, idMaps });
        } else if (op.type === OFFLINE_OP_TYPES.POS_SALE) {
          await syncPosSale(op, { token, apiUrl, idMaps });
        } else {
          throw new Error(`Unsupported offline operation: ${op.type}`);
        }

        await removeOfflineOperation(op.id, tenantKey);
        synced += 1;
      } catch (err) {
        if (err?.httpStatus === 401) {
          await updateOfflineOperation(op.id, {
            status: 'pending',
            lastError: 'Session expired. Sign in to resume syncing.',
          });
          authRequired = true;
          break;
        }

        if (!err?.httpStatus && isNetworkError(err)) {
          await updateOfflineOperation(op.id, {
            status: 'pending',
            lastError: null,
          });
          stoppedOffline = true;
          break;
        }

        await updateOfflineOperation(op.id, {
          status: 'failed',
          attempts: (op.attempts || 0) + 1,
          lastError: err?.message || 'Sync failed on server.',
        });
        failed += 1;
      }
    }

    const remainingList = await getOfflineOutbox(tenantKey);
    return {
      synced,
      failed,
      remaining: remainingList.length,
      stoppedOffline,
      authRequired,
    };
  })();

  syncInFlight.set(tenantKey, runPromise);
  try {
    return await runPromise;
  } finally {
    syncInFlight.delete(tenantKey);
  }
}
