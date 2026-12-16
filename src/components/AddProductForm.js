import { useState, useRef, useCallback } from 'react';
import Button from './ui/Button';
import ProductCodeField from './ProductCodeField';
import { formatCurrencyInput, cleanCurrency, parseCurrency } from '../utils/currency';
import { getProductLimitViolation, dispatchPlanLimitModal } from '../utils/subscription';
import { API_URL as API } from '../config/api';
import {
  generateLocalSku,
  isBrowserOffline,
  isNetworkError,
  isOfflineTempId,
} from '../utils/offlineStore';
import { queueOfflineProducts } from '../utils/offlineSync';
import { PRODUCT_UNITS } from '../utils/productUnits';

const UNITS = PRODUCT_UNITS;

function createEmptyProduct() {
  return {
    _id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: '',
    sku: '',
    skuAuto: false,
    skuLoading: false,
    code_type: 'barcode',
    code_value: '',
    unit: '',
    category_id: '',
    new_category: '',
    category_mode: 'existing',
    supplier_id: '',
    stock: '',
    cost_price: '',
    price: '',
    reorder_level: '',
    description: '',
    track_expiry: false,
    manufacture_date: '',
    expiry_date: '',
    image: null,
    preview: null,
  };
}

function validateItemFields(item) {
  const errors = {};

  if (!item.name.trim()) {
    errors.name = 'Product name is required';
  } else if (item.name.trim().length < 2) {
    errors.name = 'Product name must be at least 2 characters';
  }

  if (item.code_type === 'barcode' && item.code_value.trim().length > 100) {
    errors.code_value = 'Barcode must not exceed 100 characters';
  } else if (item.code_type === 'qr_code' && item.code_value.trim().length > 500) {
    errors.code_value = 'QR code must not exceed 500 characters';
  }

  if (!item.unit) {
    errors.unit = 'Please select a unit of measure';
  }

  if (item.category_mode === 'new' && item.new_category.trim() && item.new_category.trim().length < 2) {
    errors.new_category = 'Category name must be at least 2 characters';
  }

  if (item.stock === '' || Number(item.stock) < 0) {
    errors.stock = 'Quantity is required and must be 0 or greater';
  }

  const priceNum = parseCurrency(item.price);
  if (!item.price || priceNum <= 0) {
    errors.price = 'Selling price is required and must be greater than 0';
  }

  const costNum = parseCurrency(item.cost_price);
  if (costNum > 0 && priceNum > 0 && costNum > priceNum) {
    errors.price = 'Selling price should not be less than cost price';
  }

  if (item.track_expiry && !item.expiry_date) {
    errors.expiry_date = 'Expiry date is required when tracking expiry';
  }

  if (item.manufacture_date && item.expiry_date && item.manufacture_date > item.expiry_date) {
    errors.expiry_date = 'Expiry date must be after manufacture date';
  }

  return errors;
}

export default function AddProductForm({
  token,
  tenantId = null,
  categories,
  suppliers,
  existingProducts = [],
  tenant = null,
  user = null,
  currentProductCount = 0,
  isOnline = true,
  onSuccess,
  onCancel,
}) {
  const [items, setItems] = useState(() => [createEmptyProduct()]);
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [initializedFirst, setInitializedFirst] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [itemErrors, setItemErrors] = useState({});

  const firstId = items[0]?._id;
  const effectiveExpanded = initializedFirst
    ? expandedIds
    : new Set(firstId ? [firstId] : []);

  const isExpanded = (id) => effectiveExpanded.has(id);

  const toggleExpand = (id) => {
    const next = new Set(effectiveExpanded);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setInitializedFirst(true);
    setExpandedIds(next);
  };

  const updateItem = useCallback((idx, patch) => {
    setItems(prev => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }, []);

  const clearItemFieldError = useCallback((itemId, field) => {
    setItemErrors(prev => {
      if (!prev[itemId]?.[field]) return prev;
      return { ...prev, [itemId]: { ...prev[itemId], [field]: null } };
    });
  }, []);

  const handleFieldChange = (idx, e) => {
    const { name, type, checked } = e.target;
    let value = type === 'checkbox' ? checked : e.target.value;
    if (name === 'cost_price' || name === 'price') {
      value = formatCurrencyInput(value);
    }
    const targetItem = items[idx];
    const patch = { [name]: value };
    if (name === 'sku') patch.skuAuto = false;
    updateItem(idx, patch);
    if (targetItem) clearItemFieldError(targetItem._id, name);
  };

  const handleNameBlur = useCallback(async (idx, rawName) => {
    const name = String(rawName || '').trim();
    if (!name) return;
    const item = items[idx];
    if (!item || (item.sku && !item.skuAuto)) return;

    if (!isOnline || isBrowserOffline()) {
      const localSku = generateLocalSku(name, existingProducts);
      updateItem(idx, { sku: localSku, skuAuto: true, skuLoading: false });
      return;
    }

    updateItem(idx, { skuLoading: true });
    try {
      const res = await fetch(`${API}/products/generate-sku?name=${encodeURIComponent(name)}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      const data = await res.json();
      if (data.success) {
        updateItem(idx, { sku: data.sku, skuAuto: true, skuLoading: false });
        return;
      }
    } catch (err) {
      if (isNetworkError(err)) {
        const localSku = generateLocalSku(name, existingProducts);
        updateItem(idx, { sku: localSku, skuAuto: true, skuLoading: false });
        return;
      }
      /* silent — user can still type SKU manually */
    }
    updateItem(idx, { skuLoading: false });
  }, [items, token, isOnline, existingProducts, updateItem]);

  const addAnotherProduct = () => {
    if (items.length >= 50) {
      setError('You can add up to 50 products in a single batch.');
      return;
    }
    const nextItem = createEmptyProduct();
    setItems(prev => [...prev, nextItem]);
    setInitializedFirst(true);
    setExpandedIds(new Set([nextItem._id]));
    setError(null);
  };

  const removeProduct = (idx) => {
    if (items.length <= 1) return;
    const removed = items[idx];
    const remaining = items.filter((_, i) => i !== idx);
    setItems(remaining);
    setItemErrors(prev => {
      const copy = { ...prev };
      if (removed) delete copy[removed._id];
      return copy;
    });
    setInitializedFirst(true);
    const nextExp = new Set(effectiveExpanded);
    if (removed) nextExp.delete(removed._id);
    if (nextExp.size === 0 && remaining[0]) {
      nextExp.add(remaining[0]._id);
    }
    setExpandedIds(nextExp);
  };

  const submit = async (e) => {
    e.preventDefault();

    const nextAllErrors = {};
    const idsToExpand = new Set(effectiveExpanded);
    let hasErrors = false;

    items.forEach((item) => {
      const errs = validateItemFields(item);
      if (Object.keys(errs).length > 0) {
        hasErrors = true;
        nextAllErrors[item._id] = errs;
        idsToExpand.add(item._id);
      }
    });

    if (hasErrors) {
      setItemErrors(nextAllErrors);
      setInitializedFirst(true);
      setExpandedIds(idsToExpand);
      setError(
        items.length === 1
          ? 'Please fix the errors below before submitting'
          : 'Please complete the highlighted required fields on all products before saving'
      );
      return;
    }

    if (tenant) {
      const quotaMsg = getProductLimitViolation(tenant, currentProductCount, items.length, user);
      if (quotaMsg) {
        onCancel?.();
        dispatchPlanLimitModal({ code: 'PRODUCT_LIMIT_REACHED', message: quotaMsg });
        return;
      }
    }

    setLoading(true);
    setError(null);
    setItemErrors({});

    const resolvedTenantId = tenantId ?? tenant?.id ?? user?.tenant_id ?? 'default';
    const buildOfflineQueueItems = () =>
      items.map((form) => ({
        ...form,
        sku: form.sku.trim() || generateLocalSku(form.name, existingProducts),
        cost_price: cleanCurrency(form.cost_price),
        price: cleanCurrency(form.price),
        reorder_level: form.reorder_level || 0,
      }));

    const referencesOfflineCategory = items.some(
      (form) => form.category_mode === 'existing' && isOfflineTempId(String(form.category_id || ''))
    );

    const queueProductsForSync = async () => {
      const queued = await queueOfflineProducts({
        tenantId: resolvedTenantId,
        items: buildOfflineQueueItems(),
        existingCategories: categories,
        existingSuppliers: suppliers,
      });
      onSuccess(queued.result);
    };

    if (!isOnline || isBrowserOffline() || referencesOfflineCategory) {
      try {
        await queueProductsForSync();
      } catch {
        setError('Could not save product offline.');
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      if (items.length === 1) {
        const form = items[0];
        const trimmedCode = form.code_value.trim();
        const fd = new FormData();
        fd.append('name',          form.name);
        fd.append('sku',           form.sku);
        fd.append('code_type',     form.code_type);
        fd.append('barcode',       form.code_type === 'barcode' ? trimmedCode : '');
        fd.append('qr_code',       form.code_type === 'qr_code' ? trimmedCode : '');
        fd.append('unit',          form.unit);
        fd.append('supplier_id',   form.supplier_id);
        fd.append('stock',         form.stock);
        fd.append('cost_price',    cleanCurrency(form.cost_price));
        fd.append('price',         cleanCurrency(form.price));
        fd.append('reorder_level', form.reorder_level || 0);
        fd.append('description',   form.description);
        fd.append('track_expiry',  form.track_expiry ? 1 : 0);
        if (form.track_expiry) {
          fd.append('manufacture_date', form.manufacture_date);
          fd.append('expiry_date',      form.expiry_date);
        }

        if (form.category_mode === 'existing') {
          if (form.category_id) fd.append('category_id', form.category_id);
        } else if (form.category_mode === 'new' && form.new_category.trim()) {
          fd.append('new_category', form.new_category.trim());
        }

        if (form.image) fd.append('image', form.image);

        const res = await fetch(`${API}/products`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          body: fd,
        });
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 403 && data?.code === 'PRODUCT_LIMIT_REACHED') {
            onCancel?.();
          }
          setError(data?.message || `Error ${res.status}`);
        } else {
          onSuccess(data.data);
        }
      } else {
        const fd = new FormData();
        items.forEach((form, idx) => {
          const pre = `products[${idx}]`;
          const trimmedCode = form.code_value.trim();
          fd.append(`${pre}[name]`,          form.name.trim());
          if (form.sku.trim())       fd.append(`${pre}[sku]`,          form.sku.trim());
          fd.append(`${pre}[code_type]`,     form.code_type);
          if (form.code_type === 'barcode' && trimmedCode) fd.append(`${pre}[barcode]`, trimmedCode);
          if (form.code_type === 'qr_code' && trimmedCode) fd.append(`${pre}[qr_code]`, trimmedCode);
          if (form.unit)             fd.append(`${pre}[unit]`,         form.unit);
          if (form.supplier_id)      fd.append(`${pre}[supplier_id]`,  form.supplier_id);
          fd.append(`${pre}[stock]`,         form.stock);
          const cleanedCost = cleanCurrency(form.cost_price);
          if (cleanedCost !== '')    fd.append(`${pre}[cost_price]`,   cleanedCost);
          fd.append(`${pre}[price]`,         cleanCurrency(form.price));
          fd.append(`${pre}[reorder_level]`, form.reorder_level || 0);
          if (form.description.trim()) fd.append(`${pre}[description]`, form.description.trim());
          fd.append(`${pre}[track_expiry]`,  form.track_expiry ? 1 : 0);
          if (form.track_expiry) {
            if (form.manufacture_date) fd.append(`${pre}[manufacture_date]`, form.manufacture_date);
            if (form.expiry_date)      fd.append(`${pre}[expiry_date]`,      form.expiry_date);
          }

          if (form.category_mode === 'existing') {
            if (form.category_id) fd.append(`${pre}[category_id]`, form.category_id);
          } else if (form.category_mode === 'new' && form.new_category.trim()) {
            fd.append(`${pre}[new_category]`, form.new_category.trim());
          }

          if (form.image) fd.append(`images[${idx}]`, form.image);
        });

        const res = await fetch(`${API}/products/bulk`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          body: fd,
        });
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 403 && data?.code === 'PRODUCT_LIMIT_REACHED') {
            onCancel?.();
          }
          const detailMsg = Array.isArray(data?.errors)
            ? data.errors.map(err => `"${err.name}": ${err.error}`).join('\n')
            : data?.message;
          setError(detailMsg || `Error ${res.status}`);
        } else {
          onSuccess(data.data);
        }
      }
    } catch (err) {
      if (isNetworkError(err)) {
        try {
          await queueProductsForSync();
          return;
        } catch {
          setError('Failed to save product offline.');
          return;
        }
      }
      setError('Failed to add product. Check your connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} style={s.form}>
      {items.length > 1 && (
        <div style={s.multiBanner} data-testid="bulk-products-banner">
          <div>
            <strong style={{ color: '#3730a3', fontSize: 13 }}>
              Adding {items.length} products in batch
            </strong>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              Click any product header to expand or collapse details before saving all at once.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              style={s.miniBtn}
              onClick={() => {
                setInitializedFirst(true);
                setExpandedIds(new Set(items.map(i => i._id)));
              }}
            >
              Expand All
            </button>
            <button
              type="button"
              style={s.miniBtn}
              onClick={() => {
                setInitializedFirst(true);
                setExpandedIds(new Set());
              }}
            >
              Collapse All
            </button>
          </div>
        </div>
      )}

      {items.map((form, idx) => {
        const fieldErrors = itemErrors[form._id] || {};
        const open = items.length === 1 || isExpanded(form._id);
        const isReady = Boolean(form.name.trim() && form.unit && form.stock !== '' && parseCurrency(form.price) > 0);
        const hasItemError = Object.values(fieldErrors).some(Boolean);

        return (
          <div
            key={form._id}
            data-testid={`product-entry-card-${idx}`}
            style={items.length > 1 ? { ...s.multiCard, borderColor: hasItemError ? '#fca5a5' : '#e2e8f0' } : undefined}
          >
            {items.length > 1 && (
              <div
                style={s.multiCardHeader}
                onClick={() => toggleExpand(form._id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleExpand(form._id);
                  }
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span style={{
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    background: isReady ? '#dcfce7' : '#eef2ff',
                    color: isReady ? '#166534' : '#4338ca',
                    fontSize: 12,
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    {idx + 1}
                  </span>
                  <span style={{ fontWeight: 600, fontSize: 14, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {form.name.trim() || `Product #${idx + 1}`}
                  </span>
                  {isReady && (
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#15803d', background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '1px 8px', borderRadius: 20 }}>
                      Ready
                    </span>
                  )}
                  {hasItemError && (
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#b91c1c', background: '#fef2f2', border: '1px solid #fecaca', padding: '1px 8px', borderRadius: 20 }}>
                      Needs attention
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); removeProduct(idx); }}
                    style={s.removeCardBtn}
                    title={`Remove Product #${idx + 1}`}
                    aria-label={`Remove product ${idx + 1}`}
                  >
                    ✕ Remove
                  </button>
                  <span style={{ fontSize: 12, color: '#64748b', userSelect: 'none' }}>
                    {open ? '▲' : '▼'}
                  </span>
                </div>
              </div>
            )}

            {open && (
              <div style={items.length > 1 ? s.multiCardBody : { display: 'flex', flexDirection: 'column', gap: 20 }}>
                <ProductItemFields
                  form={form}
                  fieldErrors={fieldErrors}
                  categories={categories}
                  suppliers={suppliers}
                  onHandleChange={(e) => handleFieldChange(idx, e)}
                  onNameBlur={(e) => handleNameBlur(idx, e.target.value)}
                  onCodeTypeChange={(nextType) => {
                    updateItem(idx, { code_type: nextType });
                    clearItemFieldError(form._id, 'code_value');
                  }}
                  onCodeValueChange={(nextVal) => {
                    updateItem(idx, { code_value: nextVal });
                    clearItemFieldError(form._id, 'code_value');
                  }}
                  onCategoryModeChange={(m) => updateItem(idx, { category_mode: m })}
                  onImageSelected={(file, previewUrl) => updateItem(idx, { image: file, preview: previewUrl })}
                  onImageRemoved={() => {
                    if (form.preview) URL.revokeObjectURL(form.preview);
                    updateItem(idx, { image: null, preview: null });
                  }}
                />
              </div>
            )}
          </div>
        );
      })}

      {/* ── Add Another Product button ── */}
      <button
        type="button"
        onClick={addAnotherProduct}
        data-testid="add-another-product-btn"
        style={s.addAnotherBtn}
        onMouseEnter={e => { e.currentTarget.style.borderColor = '#4f46e5'; e.currentTarget.style.background = '#eef2ff'; e.currentTarget.style.color = '#4338ca'; }}
        onMouseLeave={e => { e.currentTarget.style.borderColor = '#c7d2fe'; e.currentTarget.style.background = '#fafbff'; e.currentTarget.style.color = '#4f46e5'; }}
      >
        <span style={{ fontSize: 16, lineHeight: 1 }}>➕</span>
        <span>Add Another Product ({items.length} queued)</span>
      </button>

      {error && <div style={{ ...s.error, whiteSpace: 'pre-line' }}>⚠️ {error}</div>}

      {/* ── Footer ── */}
      <div style={s.footer}>
        <Button type="button" variant="secondary" onClick={onCancel} style={{ flex: 1, padding: '12px' }}>
          Cancel
        </Button>
        <Button type="submit" variant="success" loading={loading} style={{ flex: 1.4, padding: '12px' }}>
          {loading
            ? (items.length === 1 ? 'Saving Product…' : `Saving ${items.length} Products…`)
            : (items.length === 1 ? '✓ Add Product to Inventory' : `✓ Save ${items.length} Products to Inventory`)
          }
        </Button>
      </div>
    </form>
  );
}

function ProductItemFields({
  form,
  fieldErrors,
  categories,
  suppliers,
  onHandleChange,
  onNameBlur,
  onCodeTypeChange,
  onCodeValueChange,
  onCategoryModeChange,
  onImageSelected,
  onImageRemoved,
}) {
  const fileRef = useRef();

  const handleImage = e => {
    const file = e.target.files[0];
    if (!file) return;
    onImageSelected(file, URL.createObjectURL(file));
  };

  return (
    <>
      {/* ── Section 1: Basic Information ── */}
      <SectionHeader
        icon="🏷️"
        title="Basic Information"
        subtitle="Primary identification, naming and measurement unit"
      />

      {/* Row 1: Name + SKU */}
      <div className="product-form-row" style={s.row}>
        <Field label="Product Name" required error={fieldErrors.name}>
          <input
            className="product-modal-input"
            style={{ ...s.input, borderColor: fieldErrors.name ? '#dc2626' : '#cbd5e1' }}
            name="name"
            placeholder="e.g., Memory Foam Mattress Queen, Bedding Sheet King Size"
            value={form.name}
            onChange={onHandleChange}
            onBlur={onNameBlur}
          />
        </Field>
        <Field
          label="SKU Code"
          optional
          hint={
            form.skuLoading ? (
              <span style={s.skuLoading}>generating…</span>
            ) : form.skuAuto ? (
              <span style={s.skuAutoBadge}>AUTO</span>
            ) : null
          }
        >
          <input
            className="product-modal-input"
            style={{ ...s.input, background: form.skuAuto ? '#fafbff' : '#fff', borderColor: form.skuAuto ? '#c4b5fd' : '#cbd5e1' }}
            name="sku"
            placeholder={form.skuLoading ? 'Generating…' : 'e.g., MAT-QN-001, BED-KG-050'}
            value={form.sku}
            onChange={onHandleChange}
            title={form.skuAuto ? 'Auto-generated from product name. You can edit this.' : ''}
          />
        </Field>
      </div>

      {/* Row 2: Product Code (Barcode / QR Code) + Unit */}
      <div className="product-form-row" style={s.row}>
        <ProductCodeField
          codeType={form.code_type}
          value={form.code_value}
          error={fieldErrors.code_value}
          onCodeTypeChange={onCodeTypeChange}
          onValueChange={onCodeValueChange}
        />
        <Field label="Unit of Measure" required error={fieldErrors.unit}>
          <select
            className="product-modal-input"
            style={{ ...s.input, borderColor: fieldErrors.unit ? '#dc2626' : '#cbd5e1' }}
            name="unit"
            value={form.unit}
            onChange={onHandleChange}
          >
            <option value="">— Select measurement unit —</option>
            {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        </Field>
      </div>

      {/* ── Section 2: Category & Supplier ── */}
      <SectionHeader
        icon="📂"
        title="Category & Supplier"
        subtitle="Organize in store catalog and assign preferred supplier"
      />

      <div style={s.categorySupplierBox}>
        <Field label="Product Category" optional error={fieldErrors.category_id || fieldErrors.new_category}>
          <div style={s.segmented}>
            {['existing', 'new'].map(m => (
              <button
                key={m}
                type="button"
                style={{ ...s.seg, ...(form.category_mode === m ? s.segActive : {}) }}
                onClick={() => onCategoryModeChange(m)}
              >
                {m === 'existing' ? '📂 Existing Category' : '➕ Create New Category'}
              </button>
            ))}
          </div>
          {form.category_mode === 'existing' ? (
            <select
              className="product-modal-input"
              style={{ ...s.input, marginTop: 10, borderColor: fieldErrors.category_id ? '#dc2626' : '#cbd5e1' }}
              name="category_id"
              value={form.category_id}
              onChange={onHandleChange}
            >
              <option value="">— No category (Optional) —</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          ) : (
            <input
              className="product-modal-input"
              style={{ ...s.input, marginTop: 10, borderColor: fieldErrors.new_category ? '#dc2626' : '#cbd5e1' }}
              name="new_category"
              placeholder="e.g., Spring Mattresses, Orthopedic, Premium Bedding"
              value={form.new_category}
              onChange={onHandleChange}
            />
          )}
        </Field>

        <Field label="Product Supplier" optional>
          <select
            className="product-modal-input"
            style={s.input}
            name="supplier_id"
            value={form.supplier_id}
            onChange={onHandleChange}
          >
            <option value="">— No supplier assigned —</option>
            {suppliers.map(sup => <option key={sup.id} value={sup.id}>{sup.name}</option>)}
          </select>
        </Field>
      </div>

      {/* ── Section 3: Inventory & Pricing ── */}
      <SectionHeader
        icon="💰"
        title="Inventory & Pricing"
        subtitle="Stock levels, alert thresholds, cost and selling prices"
      />

      <div className="product-form-row" style={s.row}>
        <Field label="Initial Stock Quantity" required error={fieldErrors.stock}>
          <input
            className="product-modal-input"
            style={{ ...s.input, borderColor: fieldErrors.stock ? '#dc2626' : '#cbd5e1' }}
            name="stock"
            type="number"
            min="0"
            placeholder="Enter current stock quantity"
            value={form.stock}
            onChange={onHandleChange}
          />
        </Field>
        <Field label="Low Stock Alert Level" optional>
          <input
            className="product-modal-input"
            style={s.input}
            name="reorder_level"
            type="number"
            min="0"
            placeholder="e.g., 5 (alert when stock is below this)"
            value={form.reorder_level}
            onChange={onHandleChange}
          />
        </Field>
      </div>

      <div className="product-form-row" style={s.row}>
        <Field label="Purchase Cost Price (UGX)" optional>
          <input
            className="product-modal-input"
            style={s.input}
            name="cost_price"
            type="text"
            inputMode="decimal"
            placeholder="e.g. 50,000"
            value={form.cost_price}
            onChange={onHandleChange}
          />
        </Field>
        <Field label="Selling Price (UGX)" required error={fieldErrors.price}>
          <input
            className="product-modal-input"
            style={{ ...s.input, borderColor: fieldErrors.price ? '#dc2626' : '#cbd5e1' }}
            name="price"
            type="text"
            inputMode="decimal"
            placeholder="e.g. 75,000"
            value={form.price}
            onChange={onHandleChange}
          />
        </Field>
      </div>

      {/* ── Section 4: Details & Media ── */}
      <SectionHeader
        icon="📝"
        title="Description & Media"
        subtitle="Product photo, details and warranty/expiry tracking"
      />

      <Field label="Product Description" optional>
        <textarea
          className="product-modal-input"
          style={{ ...s.input, minHeight: 84, resize: 'vertical', lineHeight: 1.5 }}
          name="description"
          placeholder="e.g., 12-inch memory foam with cooling gel, hypoallergenic cover"
          value={form.description}
          onChange={onHandleChange}
        />
      </Field>

      <Field label="Product Photo" optional>
        <div
          style={s.imageArea}
          onClick={() => fileRef.current.click()}
          onMouseEnter={e => { e.currentTarget.style.borderColor = '#6366f1'; e.currentTarget.style.background = '#faf5ff'; }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = '#cbd5e1'; e.currentTarget.style.background = '#f8fafc'; }}
        >
          {form.preview ? (
            <img src={form.preview} alt="preview" style={s.imagePreview} />
          ) : (
            <div style={s.imagePlaceholder}>
              <div style={s.imageIconCircle}>🖼️</div>
              <span style={s.imageHint}>Click to upload product photo</span>
              <span style={s.imageHint2}>PNG, JPG or WEBP format, maximum 2 MB</span>
            </div>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImage} />
        {form.preview && (
          <button
            type="button"
            style={s.removeImg}
            onClick={() => {
              if (fileRef.current) fileRef.current.value = '';
              onImageRemoved();
            }}
          >
            ✕ Remove photo
          </button>
        )}
      </Field>

      <label style={s.toggle}>
        <div style={{ ...s.toggleTrack, background: form.track_expiry ? '#4f46e5' : '#cbd5e1' }}>
          <div style={{ ...s.toggleThumb, transform: form.track_expiry ? 'translateX(20px)' : 'translateX(2px)' }} />
        </div>
        <input
          type="checkbox"
          name="track_expiry"
          checked={form.track_expiry}
          onChange={onHandleChange}
          style={{ display: 'none' }}
        />
        <div style={{ flex: 1 }}>
          <div style={s.toggleLabel}>Track Warranty / Expiry Date for this Product</div>
          <div style={s.toggleSub}>Enable if this product has a warranty period or expiration date</div>
        </div>
      </label>

      {form.track_expiry && (
        <div style={s.expiryBox}>
          <div style={s.expiryHeader}>
            <span style={{ fontSize: 14 }}>📅</span>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Warranty &amp; Expiry Configuration
            </span>
          </div>
          <div className="product-form-row" style={s.row}>
            <Field label="Manufacture Date" optional>
              <input
                className="product-modal-input"
                style={s.input}
                name="manufacture_date"
                type="date"
                value={form.manufacture_date}
                onChange={onHandleChange}
              />
            </Field>
            <Field label="Warranty / Expiry Date" required error={fieldErrors.expiry_date}>
              <input
                className="product-modal-input"
                style={{ ...s.input, borderColor: fieldErrors.expiry_date ? '#dc2626' : '#cbd5e1' }}
                name="expiry_date"
                type="date"
                value={form.expiry_date}
                onChange={onHandleChange}
                min={form.manufacture_date || undefined}
              />
            </Field>
          </div>
        </div>
      )}
    </>
  );
}

function SectionHeader({ icon, title, subtitle }) {
  return (
    <div style={s.sectionHeader}>
      <div style={s.sectionTitleWrap}>
        <span style={s.sectionIcon}>{icon}</span>
        <div>
          <h3 style={s.sectionTitle}>{title}</h3>
          {subtitle && <p style={s.sectionSubtitle}>{subtitle}</p>}
        </div>
      </div>
      <div style={s.sectionDivider} />
    </div>
  );
}

function Field({ label, required, optional, hint, children, error }) {
  return (
    <div style={s.field}>
      {label && (
        <label style={s.label}>
          <span style={s.labelText}>{label}</span>
          {required && <span style={s.requiredBadge}>Required</span>}
          {optional && <span style={s.optionalTag}>(Optional)</span>}
          {hint && <span style={s.fieldHint}>{hint}</span>}
        </label>
      )}
      {children}
      {error && (
        <span style={s.fieldError}>
          {error}
        </span>
      )}
    </div>
  );
}

const s = {
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 18,
  },
  multiBanner: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    padding: '12px 16px',
    borderRadius: 10,
    background: '#eef2ff',
    border: '1px solid #c7d2fe',
  },
  miniBtn: {
    padding: '5px 10px',
    fontSize: 12,
    fontWeight: 600,
    borderRadius: 6,
    border: '1px solid #c7d2fe',
    background: '#fff',
    color: '#4338ca',
    cursor: 'pointer',
  },
  multiCard: {
    border: '1.5px solid #e2e8f0',
    borderRadius: 0,
    overflow: 'hidden',
    background: '#ffffff',
    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
  },
  multiCardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 16px',
    background: '#f8fafc',
    borderBottom: '1px solid #e2e8f0',
    cursor: 'pointer',
    gap: 12,
  },
  multiCardBody: {
    padding: '18px 18px 20px',
    display: 'flex',
    flexDirection: 'column',
    gap: 18,
  },
  removeCardBtn: {
    background: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: 6,
    color: '#dc2626',
    padding: '4px 10px',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  },
  addAnotherBtn: {
    width: '100%',
    padding: '12px 16px',
    borderRadius: 10,
    border: '2px dashed #c7d2fe',
    background: '#fafbff',
    color: '#4f46e5',
    fontSize: 13.5,
    fontWeight: 700,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    transition: 'all 0.15s ease',
  },
  sectionHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
    marginBottom: 2,
  },
  sectionTitleWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: 9,
    flexShrink: 0,
  },
  sectionIcon: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: 28,
    borderRadius: 7,
    background: '#f1f5f9',
    fontSize: 14,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: 700,
    color: '#0f172a',
    letterSpacing: '-0.01em',
    margin: 0,
    lineHeight: 1.2,
  },
  sectionSubtitle: {
    fontSize: 11,
    color: '#64748b',
    margin: '2px 0 0 0',
    fontWeight: 400,
  },
  sectionDivider: {
    flex: 1,
    height: 1,
    background: 'linear-gradient(90deg, #e2e8f0 0%, #f1f5f9 100%)',
  },
  row: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '16px 20px',
  },
  categorySupplierBox: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  label: {
    fontSize: 13,
    fontWeight: 600,
    color: '#1e293b',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  labelText: {
    color: '#0f172a',
    fontWeight: 600,
  },
  requiredBadge: {
    fontSize: 10,
    fontWeight: 700,
    color: '#e11d48',
    background: '#ffe4e6',
    border: '1px solid #fecdd3',
    padding: '1px 6px',
    borderRadius: 4,
    letterSpacing: '0.02em',
    textTransform: 'uppercase',
  },
  optionalTag: {
    fontSize: 11,
    fontWeight: 400,
    color: '#94a3b8',
  },
  fieldHint: {
    marginLeft: 'auto',
    display: 'flex',
    alignItems: 'center',
  },
  skuLoading: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: 500,
  },
  skuAutoBadge: {
    fontSize: 10,
    fontWeight: 700,
    background: '#ede9fe',
    color: '#7c3aed',
    padding: '1px 7px',
    borderRadius: 20,
    letterSpacing: '0.04em',
  },
  input: {
    padding: '10px 14px',
    border: '1.5px solid #cbd5e1',
    borderRadius: 9,
    fontSize: 14,
    fontFamily: 'inherit',
    outline: 'none',
    width: '100%',
    boxSizing: 'border-box',
    background: '#fff',
    color: '#0f172a',
  },
  fieldError: {
    fontSize: 12,
    color: '#dc2626',
    fontWeight: 500,
    marginTop: 2,
    display: 'block',
  },
  segmented: {
    display: 'flex',
    gap: 8,
  },
  seg: {
    flex: 1,
    padding: '9px 14px',
    border: '1.5px solid #e2e8f0',
    borderRadius: 9,
    background: '#f8fafc',
    fontSize: 13,
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    color: '#64748b',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segActive: {
    background: '#ede9fe',
    borderColor: '#7c3aed',
    color: '#4f46e5',
    fontWeight: 600,
    boxShadow: '0 1px 3px rgba(124, 58, 237, 0.12)',
  },
  imageArea: {
    border: '2px dashed #cbd5e1',
    borderRadius: 0,
    padding: '20px 16px',
    cursor: 'pointer',
    textAlign: 'center',
    transition: 'all 0.2s ease',
    background: '#f8fafc',
    minHeight: 110,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagePlaceholder: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 6,
  },
  imageIconCircle: {
    width: 44,
    height: 44,
    borderRadius: '50%',
    background: '#ede9fe',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 22,
    marginBottom: 2,
  },
  imageHint:  { fontSize: 13, color: '#1e293b', fontWeight: 600 },
  imageHint2: { fontSize: 12, color: '#94a3b8' },
  imagePreview: {
    maxHeight: 130,
    maxWidth: '100%',
    borderRadius: 8,
    objectFit: 'contain',
    boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
  },
  removeImg: {
    marginTop: 8,
    alignSelf: 'flex-start',
    background: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: 6,
    color: '#dc2626',
    padding: '4px 10px',
    fontSize: 12,
    cursor: 'pointer',
    fontWeight: 600,
  },
  toggle: {
    display: 'flex',
    alignItems: 'center',
    gap: 14,
    cursor: 'pointer',
    padding: '14px 16px',
    background: '#f8fafc',
    borderRadius: 11,
    border: '1.5px solid #e2e8f0',
    transition: 'all 0.15s ease',
  },
  toggleTrack: {
    width: 44,
    height: 24,
    borderRadius: 12,
    position: 'relative',
    flexShrink: 0,
    transition: 'background 0.25s ease',
  },
  toggleThumb: {
    position: 'absolute',
    top: 2,
    width: 20,
    height: 20,
    background: '#fff',
    borderRadius: '50%',
    boxShadow: '0 1px 4px rgba(0,0,0,0.2)',
    transition: 'transform 0.25s ease',
  },
  toggleLabel: { fontSize: 13, fontWeight: 600, color: '#0f172a' },
  toggleSub:   { fontSize: 12, color: '#64748b', marginTop: 2 },
  expiryBox: {
    padding: '16px',
    background: '#f0fdf4',
    border: '1.5px solid #bbf7d0',
    borderRadius: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  expiryHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    marginBottom: -2,
  },
  error: {
    padding: '12px 16px',
    background: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: 9,
    color: '#b91c1c',
    fontSize: 13,
    fontWeight: 500,
  },
  footer: {
    display: 'flex',
    gap: 12,
    paddingTop: 16,
    marginTop: 6,
    borderTop: '1px solid #e2e8f0',
  },
};
