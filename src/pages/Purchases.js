import React, { useState, useCallback } from 'react';
import { MobileCardList } from '../components/ui/DataTable';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import ModuleGuideButtons from '../components/ui/ModuleGuideButtons';
import ProductCodeField from '../components/ProductCodeField';
import styles, { supS } from '../styles/dashboardStyles';
import { formatCurrencyInput, parseCurrency } from '../utils/currency';
import { PRODUCT_UNITS } from '../utils/productUnits';
import { generateLocalSku, isBrowserOffline, isNetworkError } from '../utils/offlineStore';
import { API_URL } from '../config/api';
import { formatDate } from '../utils/dateFormat';

function formatAutofilledCost(rawCost) {
  if (rawCost === null || rawCost === undefined || rawCost === '') return '';
  const num = Number(rawCost);
  if (!Number.isFinite(num) || num <= 0) return '';
  return formatCurrencyInput(String(num));
}

function createEmptyPurchaseLine(mode = 'existing') {
  return {
    mode,                       // 'existing' | 'new'
    product_id: '',             // used when mode === 'existing'
    // new product fields (parity with AddProductForm)
    np_name: '',
    np_sku: '',
    np_sku_auto: false,
    np_sku_loading: false,
    np_code_type: 'barcode',
    np_code_value: '',
    np_unit: '',
    np_category_id: '',
    np_category_mode: 'existing',
    np_new_category: '',
    np_price: '',
    np_reorder: '',
    np_description: '',
    np_track_expiry: false,
    np_manufacture_date: '',
    np_expiry_date: '',
    np_image: null,
    np_preview: null,
    // shared
    quantity: '',
    cost_price: '',
  };
}

function PurchasesTab({ purchases, loading, token, suppliers = [], products = [], categories = [], toast, onPurchaseAdded, onPurchaseUpdated, onPurchaseDeleted, canCreate = true, canEdit = true, canDelete = true }) {
  const [showModal, setShowModal] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [lines, setLines] = useState(() => [createEmptyPurchaseLine('existing')]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [expandedId, setExpandedId] = useState(null);
  const [search, setSearch] = useState('');

  // Edit state
  const [editingPurchase, setEditingPurchase] = useState(null);
  const [editSupplierId, setEditSupplierId] = useState('');
  const [editLines, setEditLines] = useState([]);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState(null);
  // Delete state
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Date filter
  const [dateFilter, setDateFilter] = useState('all');

  // Custom day lookup
  const [customPurchaseDate, setCustomPurchaseDate] = useState('');
  const [customDayPurchases, setCustomDayPurchases] = useState(null);

  // Custom week lookup
  const [customPurchaseWeekDate, setCustomPurchaseWeekDate] = useState('');
  const [customWeekPurchases, setCustomWeekPurchases] = useState(null);
  const [customPurchaseWeekRange, setCustomPurchaseWeekRange] = useState(null);

  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' };

  const inp = {
    width: '100%', padding: '8px 10px', border: '1.5px solid #cbd5e1',
    borderRadius: 0, fontSize: 13, fontFamily: 'inherit', outline: 'none',
    background: '#fff', boxSizing: 'border-box',
  };

  const dateInputStyle = {
    flex: 1,
    minWidth: 0,
    padding: '9px 12px',
    border: '1.5px solid #e2e8f0',
    borderRadius: 0,
    fontSize: 13,
    fontFamily: 'inherit',
    outline: 'none',
    background: '#fff',
    color: '#0f172a',
    cursor: 'pointer',
    boxSizing: 'border-box',
  };

  const quickSelectBtnStyle = {
    padding: '4px 10px',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
    background: '#f8fafc',
    color: '#475569',
    fontSize: 12,
    fontWeight: 500,
    cursor: 'pointer',
  };

  const getSupplierBadgeStyle = (hasSupplier) => ({
    padding: '3px 10px',
    borderRadius: 0,
    fontSize: 12,
    fontWeight: 600,
    background: hasSupplier ? '#eff6ff' : '#f1f5f9',
    color: hasSupplier ? '#2563eb' : '#64748b',
    border: hasSupplier ? '1px solid #bfdbfe' : '1px solid #e2e8f0',
  });

  const renderSupplierBadge = (p) => (
    <span className="purchases-supplier-badge" data-testid="purchases-supplier-badge" style={getSupplierBadgeStyle(!!p.supplier?.name)}>
      {p.supplier?.name || 'No Supplier'}
    </span>
  );

  const renderPurchaseItemsCount = (p) =>
    `${p.purchase_items?.length || 0} item${(p.purchase_items?.length || 0) !== 1 ? 's' : ''}`;

  const purchaseColumns = [
    {
      key: 'purchase_date',
      title: 'Date',
      render: (value) => formatDate(value, '-'),
    },
    {
      key: 'supplier',
      title: 'Supplier',
      render: (_, p) => renderSupplierBadge(p),
    },
    {
      key: 'purchase_items',
      title: 'Items',
      render: (_, p) => renderPurchaseItemsCount(p),
    },
    {
      key: 'total_amount',
      title: 'Total Amount',
      render: (value) => (
        <span style={{ fontWeight: 700, color: '#0f172a' }}>
          UGX {parseFloat(value || 0).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'details',
      title: 'Details',
      render: (_, p) => (
        <button
          className="purchases-details-btn"
          onClick={() => setExpandedId(expandedId === p.id ? null : p.id)}
          style={{ padding: '5px 12px', borderRadius: 0, border: '1px solid #e2e8f0', background: '#f8fafc', color: '#475569', cursor: 'pointer', fontSize: 13, fontWeight: 500 }}
        >
          {expandedId === p.id ? '▲ Hide' : '▼ View'}
        </button>
      ),
    },
    ...((canEdit || canDelete) ? [{
      key: 'actions',
      title: 'Actions',
      render: (_, p) => (
        <div className="purchases-table-actions" style={{ display: 'flex', gap: 6, flexWrap: 'nowrap', alignItems: 'center' }}>
          {canEdit && (
            <button
              onClick={() => openEdit(p)}
              style={{ padding: '5px 11px', borderRadius: 0, border: '1px solid #3b82f6', background: '#eff6ff', color: '#3b82f6', cursor: 'pointer', fontSize: 13, fontWeight: 500 }}
            >
              Edit
            </button>
          )}
          {canDelete && (
            <button
              onClick={() => setConfirmDelete(p)}
              style={{ padding: '5px 11px', borderRadius: 0, border: '1px solid #ef4444', background: '#fef2f2', color: '#ef4444', cursor: 'pointer', fontSize: 13, fontWeight: 500 }}
            >
              Delete
            </button>
          )}
        </div>
      ),
    }] : []),
  ];

  const dayPurchaseColumns = [
    { key: 'supplier', title: 'Supplier', render: (_, p) => renderSupplierBadge(p) },
    {
      key: 'purchase_items',
      title: 'Items',
      render: (_, p) => (
        <>
          {renderPurchaseItemsCount(p)}
          {(p.purchase_items || []).length > 0 && (
            <ul style={{ margin: '6px 0 0', paddingLeft: 16, listStyle: 'disc', textAlign: 'left', display: 'inline-block' }}>
              {(p.purchase_items || []).map((item, idx) => (
                <li key={idx} style={{ fontSize: 12, color: '#64748b' }}>
                  {item.product?.name || `Product #${item.product_id}`} × {item.quantity} @ UGX {parseFloat(item.cost_price || 0).toLocaleString()}
                </li>
              ))}
            </ul>
          )}
        </>
      ),
    },
    {
      key: 'total_amount',
      title: 'Total Amount',
      render: (value) => (
        <span style={{ fontWeight: 700, color: '#0f172a', fontFamily: "'DM Mono', monospace, sans-serif" }}>
          UGX {parseFloat(value || 0).toLocaleString()}
        </span>
      ),
    },
  ];

  const weekPurchaseColumns = [
    {
      key: 'purchase_date',
      title: 'Date',
      render: (_, p) => formatDate((p.purchase_date || p.created_at || '').slice(0, 10), '-'),
    },
    { key: 'supplier', title: 'Supplier', render: (_, p) => renderSupplierBadge(p) },
    { key: 'purchase_items', title: 'Items', render: (_, p) => renderPurchaseItemsCount(p) },
    {
      key: 'total_amount',
      title: 'Total Amount',
      render: (value) => (
        <span style={{ fontWeight: 700, color: '#0f172a', fontFamily: "'DM Mono', monospace, sans-serif" }}>
          UGX {parseFloat(value || 0).toLocaleString()}
        </span>
      ),
    },
  ];

  const openModal = () => {
    setSupplierId('');
    setLines([createEmptyPurchaseLine('existing')]);
    setFormError(null);
    setFieldErrors({});
    setShowModal(true);
  };

  const patchLine = useCallback((i, patch) => {
    setLines(prev => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }, []);

  const setLine = (i, key, val) => {
    if (key === 'product_id') {
      const selectedProduct = products.find(p => String(p.id) === String(val));
      const autofilledCost = selectedProduct ? formatAutofilledCost(selectedProduct.cost_price) : '';
      patchLine(i, { product_id: val, cost_price: autofilledCost });
      setFieldErrors(prev => {
        if (!prev[`line_${i}_product`] && !prev[`line_${i}_cost`]) return prev;
        return {
          ...prev,
          [`line_${i}_product`]: null,
          ...(autofilledCost ? { [`line_${i}_cost`]: null } : {}),
        };
      });
      return;
    }

    let finalVal = val;
    if (key === 'cost_price' || key === 'np_price') {
      finalVal = formatCurrencyInput(val);
    }
    const patch = { [key]: finalVal };
    if (key === 'np_sku') {
      patch.np_sku_auto = false;
    }
    patchLine(i, patch);

    // Clear line-specific errors
    const errKeyMap = {
      np_name: 'name',
      np_unit: 'unit',
      np_price: 'price',
      np_code_value: 'code',
      np_new_category: 'category',
      np_expiry_date: 'expiry',
      cost_price: 'cost',
      quantity: 'quantity',
    };
    const mappedErr = errKeyMap[key] || key;
    if (fieldErrors[`line_${i}_${mappedErr}`]) {
      setFieldErrors(prev => ({ ...prev, [`line_${i}_${mappedErr}`]: null }));
    }
  };

  const handleNewProductNameBlur = useCallback(async (i, rawName) => {
    const name = String(rawName || '').trim();
    if (!name) return;
    const line = lines[i];
    if (!line || line.mode !== 'new' || (line.np_sku && !line.np_sku_auto)) return;

    const existingWithLines = [
      ...products,
      ...lines
        .filter((other, idx) => idx !== i && other.np_sku)
        .map(other => ({ sku: other.np_sku })),
    ];

    if (isBrowserOffline()) {
      const localSku = generateLocalSku(name, existingWithLines);
      patchLine(i, { np_sku: localSku, np_sku_auto: true, np_sku_loading: false });
      return;
    }

    patchLine(i, { np_sku_loading: true });
    try {
      const res = await fetch(`${API_URL}/products/generate-sku?name=${encodeURIComponent(name)}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      const data = await res.json();
      if (data?.success && data?.sku) {
        patchLine(i, { np_sku: data.sku, np_sku_auto: true, np_sku_loading: false });
        return;
      }
    } catch (err) {
      if (isNetworkError(err)) {
        const localSku = generateLocalSku(name, existingWithLines);
        patchLine(i, { np_sku: localSku, np_sku_auto: true, np_sku_loading: false });
        return;
      }
      /* silent — user can still enter SKU manually */
    }
    patchLine(i, { np_sku_loading: false });
  }, [lines, products, token, patchLine]);

  const setLineMode = (i, nextMode) => {
    setLines(prev => prev.map((l, idx) => {
      if (idx !== i || l.mode === nextMode) return l;
      if (l.np_preview) URL.revokeObjectURL(l.np_preview);
      return createEmptyPurchaseLine(nextMode);
    }));
  };

  const addLine = () => setLines(prev => [...prev, createEmptyPurchaseLine('existing')]);
  const removeLine = (i) => setLines(prev => {
    const removed = prev[i];
    if (removed?.np_preview) URL.revokeObjectURL(removed.np_preview);
    return prev.filter((_, idx) => idx !== i);
  });

  const lineTotal = (l) => (parseFloat(l.quantity) || 0) * parseCurrency(l.cost_price);
  const grandTotal = lines.reduce((s, l) => s + lineTotal(l), 0);

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validate form (supplier is optional)
    const errors = {};

    // Validate lines
    let hasValidLine = false;
    lines.forEach((l, i) => {
      if (l.mode === 'existing') {
        if (!l.product_id) {
          errors[`line_${i}_product`] = 'Select a product';
        }
        if (!l.quantity || Number(l.quantity) <= 0) {
          errors[`line_${i}_quantity`] = 'Quantity required';
        }
        if (!l.cost_price || parseCurrency(l.cost_price) <= 0) {
          errors[`line_${i}_cost`] = 'Cost price required';
        }
        if (l.product_id && Number(l.quantity) > 0 && parseCurrency(l.cost_price) > 0) {
          hasValidLine = true;
        }
      } else {
        // new product — matching AddProductForm validation
        const trimmedName = (l.np_name || '').trim();
        const trimmedCode = (l.np_code_value || '').trim();
        const trimmedNewCat = (l.np_new_category || '').trim();
        const priceNum = parseCurrency(l.np_price);
        const costNum = parseCurrency(l.cost_price);

        if (!trimmedName) {
          errors[`line_${i}_name`] = 'Product name is required';
        } else if (trimmedName.length < 2) {
          errors[`line_${i}_name`] = 'Product name must be at least 2 characters';
        }

        if (l.np_code_type === 'barcode' && trimmedCode.length > 100) {
          errors[`line_${i}_code`] = 'Barcode must not exceed 100 characters';
        } else if (l.np_code_type === 'qr_code' && trimmedCode.length > 500) {
          errors[`line_${i}_code`] = 'QR code must not exceed 500 characters';
        }

        if (!l.np_unit) {
          errors[`line_${i}_unit`] = 'Please select a unit of measure';
        }

        if (l.np_category_mode === 'new' && trimmedNewCat && trimmedNewCat.length < 2) {
          errors[`line_${i}_category`] = 'Category name must be at least 2 characters';
        }

        if (!l.quantity || Number(l.quantity) <= 0) {
          errors[`line_${i}_quantity`] = 'Purchase quantity is required';
        }

        if (!l.cost_price || costNum <= 0) {
          errors[`line_${i}_cost`] = 'Purchase cost price is required';
        }

        if (!l.np_price || priceNum <= 0) {
          errors[`line_${i}_price`] = 'Selling price is required and must be greater than 0';
        } else if (costNum > 0 && costNum > priceNum) {
          errors[`line_${i}_price`] = 'Selling price should not be less than cost price';
        }

        if (l.np_track_expiry && !l.np_expiry_date) {
          errors[`line_${i}_expiry`] = 'Expiry date is required when tracking expiry';
        } else if (l.np_track_expiry && l.np_manufacture_date && l.np_expiry_date && l.np_manufacture_date > l.np_expiry_date) {
          errors[`line_${i}_expiry`] = 'Expiry date must be after manufacture date';
        }

        if (trimmedName.length >= 2 && l.np_unit && priceNum > 0 && Number(l.quantity) > 0 && costNum > 0) {
          hasValidLine = true;
        }
      }
    });

    if (!hasValidLine) {
      setFormError('Add at least one complete product line with all required fields');
      setFieldErrors(errors);
      return;
    }

    if (Object.keys(errors).length > 0) {
      setFormError('Please fix the highlighted errors in the form');
      setFieldErrors(errors);
      return;
    }

    const validLines = lines.filter(l => {
      if (l.mode === 'existing') return l.product_id && Number(l.quantity) > 0 && parseCurrency(l.cost_price) > 0;
      return (l.np_name || '').trim() && l.np_unit && parseCurrency(l.np_price) > 0 && Number(l.quantity) > 0 && parseCurrency(l.cost_price) > 0;
    });

    const hasImageFiles = validLines.some(l => l.mode === 'new' && l.np_image);

    setSaving(true);
    setFormError(null);
    try {
      let res;
      if (hasImageFiles) {
        const fd = new FormData();
        if (supplierId) fd.append('supplier_id', supplierId);
        validLines.forEach((l, idx) => {
          const pre = `items[${idx}]`;
          fd.append(`${pre}[quantity]`, String(parseInt(l.quantity, 10)));
          fd.append(`${pre}[cost_price]`, String(parseCurrency(l.cost_price)));
          if (l.mode === 'existing') {
            fd.append(`${pre}[product_id]`, String(l.product_id));
          } else {
            const np = `${pre}[new_product]`;
            const trimmedCode = (l.np_code_value || '').trim();
            fd.append(`${np}[name]`, l.np_name.trim());
            if ((l.np_sku || '').trim()) fd.append(`${np}[sku]`, l.np_sku.trim());
            fd.append(`${np}[code_type]`, l.np_code_type || 'barcode');
            if (l.np_code_type === 'barcode' && trimmedCode) fd.append(`${np}[barcode]`, trimmedCode);
            if (l.np_code_type === 'qr_code' && trimmedCode) fd.append(`${np}[qr_code]`, trimmedCode);
            if (l.np_unit) fd.append(`${np}[unit]`, l.np_unit);
            if (l.np_category_mode === 'existing' && l.np_category_id) {
              fd.append(`${np}[category_id]`, String(l.np_category_id));
            } else if (l.np_category_mode === 'new' && (l.np_new_category || '').trim()) {
              fd.append(`${np}[new_category]`, l.np_new_category.trim());
            }
            fd.append(`${np}[price]`, String(parseCurrency(l.np_price)));
            if (l.np_reorder !== '' && l.np_reorder != null) {
              fd.append(`${np}[reorder_level]`, String(parseFloat(l.np_reorder)));
            }
            if ((l.np_description || '').trim()) {
              fd.append(`${np}[description]`, l.np_description.trim());
            }
            fd.append(`${np}[track_expiry]`, l.np_track_expiry ? '1' : '0');
            if (l.np_track_expiry) {
              if (l.np_manufacture_date) fd.append(`${np}[manufacture_date]`, l.np_manufacture_date);
              if (l.np_expiry_date) fd.append(`${np}[expiry_date]`, l.np_expiry_date);
            }
            if (l.np_image) {
              fd.append(`images[${idx}]`, l.np_image);
            }
          }
        });

        res = await fetch(`${API_URL}/purchases`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          body: fd,
        });
      } else {
        const items = validLines.map(l => {
          if (l.mode === 'existing') {
            return {
              product_id: l.product_id,
              quantity: parseInt(l.quantity, 10),
              cost_price: parseCurrency(l.cost_price),
            };
          }
          const trimmedCode = (l.np_code_value || '').trim();
          const codeType = l.np_code_type || 'barcode';
          return {
            quantity: parseInt(l.quantity, 10),
            cost_price: parseCurrency(l.cost_price),
            new_product: {
              name: l.np_name.trim(),
              sku: (l.np_sku || '').trim() || undefined,
              code_type: codeType,
              barcode: codeType === 'barcode' && trimmedCode ? trimmedCode : undefined,
              qr_code: codeType === 'qr_code' && trimmedCode ? trimmedCode : undefined,
              unit: l.np_unit || undefined,
              category_id: l.np_category_mode === 'existing' ? (l.np_category_id || undefined) : undefined,
              new_category: l.np_category_mode === 'new' ? ((l.np_new_category || '').trim() || undefined) : undefined,
              price: parseCurrency(l.np_price),
              reorder_level: l.np_reorder !== '' && l.np_reorder != null ? parseFloat(l.np_reorder) : undefined,
              description: (l.np_description || '').trim() || undefined,
              track_expiry: l.np_track_expiry ? 1 : 0,
              manufacture_date: l.np_track_expiry ? (l.np_manufacture_date || undefined) : undefined,
              expiry_date: l.np_track_expiry ? (l.np_expiry_date || undefined) : undefined,
            },
          };
        });

        res = await fetch(`${API_URL}/purchases`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ supplier_id: supplierId || null, items }),
        });
      }

      const json = await res.json();
      if (!res.ok) {
        if (res.status === 403 && json?.code === 'PRODUCT_LIMIT_REACHED') {
          setShowModal(false);
        }
        setFormError(json?.message || 'Something went wrong.');
        return;
      }
      onPurchaseAdded(json.data, json.new_products || [], json.new_categories || []);
      toast.success('Purchase recorded', `UGX ${parseFloat(json.data.total_amount || 0).toLocaleString()} purchase recorded.`);
      setShowModal(false);
    } catch { setFormError('Could not reach the server.'); }
    finally { setSaving(false); }
  };

  const filtered = purchases.filter(p => {
    // Search filter
    const matchesSearch =
      p.supplier?.name?.toLowerCase().includes(search.toLowerCase()) ||
      formatDate(p.purchase_date, '').includes(search);
    if (!matchesSearch) return false;

    // Date filter
    if (dateFilter === 'all') return true;
    const raw = (p.purchase_date || p.created_at || '').slice(0, 10);
    const [y, m, d] = raw.split('-').map(Number);
    const purchaseDate = new Date(y, m - 1, d);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (dateFilter === 'today') return purchaseDate.getTime() === today.getTime();
    if (dateFilter === 'week') {
      const startOfWeek = new Date(today);
      startOfWeek.setDate(today.getDate() - today.getDay());
      return purchaseDate >= startOfWeek;
    }
    if (dateFilter === 'month') {
      return purchaseDate.getMonth() === today.getMonth() && purchaseDate.getFullYear() === today.getFullYear();
    }
    return true;
  });

  const openEdit = (p) => {
    setEditingPurchase(p);
    setEditSupplierId(String(p.supplier_id || p.supplier?.id || ''));
    setEditLines((p.purchase_items || []).map(item => ({
      ...createEmptyPurchaseLine('existing'),
      product_id: String(item.product_id),
      quantity: String(item.quantity),
      cost_price: formatCurrencyInput(String(item.cost_price)),
    })));
    setEditError(null);
  };

  const setEditLine = (i, key, val) => {
    if (key === 'product_id') {
      const selectedProduct = products.find(p => String(p.id) === String(val));
      const autofilledCost = selectedProduct ? formatAutofilledCost(selectedProduct.cost_price) : '';
      setEditLines(prev => prev.map((l, idx) => idx === i ? { ...l, product_id: val, cost_price: autofilledCost } : l));
      return;
    }
    const finalVal = key === 'cost_price' ? formatCurrencyInput(val) : val;
    setEditLines(prev => prev.map((l, idx) => idx === i ? { ...l, [key]: finalVal } : l));
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    const validLines = editLines.filter(l => l.product_id && l.quantity && parseCurrency(l.cost_price) > 0);
    if (validLines.length === 0) { setEditError('Add at least one complete product line.'); return; }
    setEditSaving(true);
    setEditError(null);
    try {
      const res = await fetch(`${API_URL}/purchases/${editingPurchase.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          supplier_id: editSupplierId || null,
          items: validLines.map(l => ({
            product_id: parseInt(l.product_id),
            quantity: parseInt(l.quantity),
            cost_price: parseCurrency(l.cost_price),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) { setEditError(json?.message || 'Failed to update purchase.'); return; }
      onPurchaseUpdated(json.data);
      toast.success('Purchase updated', 'The purchase has been corrected successfully.');
      setEditingPurchase(null);
    } catch { setEditError('Could not reach the server.'); }
    finally { setEditSaving(false); }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_URL}/purchases/${confirmDelete.id}`, { method: 'DELETE', headers });
      if (!res.ok) { const j = await res.json(); toast.error('Delete failed', j?.message || 'Failed to delete purchase.'); return; }
      onPurchaseDeleted(confirmDelete.id, confirmDelete);
      toast.success('Purchase deleted', 'Stock levels have been reversed.');
      setConfirmDelete(null);
    } catch { toast.error('Delete failed', 'Could not reach the server.'); }
    finally { setDeleting(false); }
  };

  return (
    <div style={styles.pageContainer}>
      {/* Header banner */}
      <div className="section-hero" style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 100%)',
        borderRadius: 0, padding: '28px 32px', marginBottom: 28,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        boxShadow: '0 4px 24px rgba(15,23,42,0.14)',
      }}>
        <div>
          <p style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Procurement</p>
          <h1 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 700, color: '#f8fafc', letterSpacing: '-0.3px' }}>Purchases</h1>
          <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>{purchases.length} purchase{purchases.length !== 1 ? 's' : ''} recorded</p>
          <ModuleGuideButtons moduleId="purchases" variant="light" />
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', maxWidth: '100%' }}>
          {purchases.length > 0 && (
            <input
              style={{ padding: '9px 14px', borderRadius: 0, border: '1px solid #334155', background: '#1e293b', color: '#f1f5f9', fontSize: 13, outline: 'none', width: 220, maxWidth: '100%', boxSizing: 'border-box' }}
              placeholder="Search by supplier or date…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          )}
          {canCreate && (
            <button
              className="purchases-record-btn"
              onClick={openModal}
              style={{ padding: '9px 20px', borderRadius: 0, border: 'none', background: '#4f46e5', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}
              onMouseEnter={e => e.currentTarget.style.background = '#4338ca'}
              onMouseLeave={e => e.currentTarget.style.background = '#4f46e5'}
            >
              + Record Purchase
            </button>
          )}
        </div>
      </div>

      {/* KPI summary cards */}
      {!loading && purchases.length > 0 && (
        <div className="kpi-grid-3">
          {[
            { label: 'Total Purchases', value: filtered.length, icon: '🧾', color: '#4f46e5', bg: '#eef2ff' },
            { label: 'Total Spent', value: `UGX ${filtered.reduce((s, p) => s + parseFloat(p.total_amount || 0), 0).toLocaleString()}`, icon: '💸', color: '#dc2626', bg: '#fef2f2' },
            { label: 'Average Purchase', value: `UGX ${filtered.length ? Math.round(filtered.reduce((s, p) => s + parseFloat(p.total_amount || 0), 0) / filtered.length).toLocaleString() : 0}`, icon: '📊', color: '#0891b2', bg: '#ecfeff' },
          ].map(s => (
            <div key={s.label} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 0, padding: '18px 22px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 44, height: 44, borderRadius: 11, background: s.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>{s.icon}</div>
              <div>
                <p style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{s.label}</p>
                <p style={{ margin: 0, fontSize: 20, fontWeight: 700, color: '#0f172a' }}>{s.value}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Purchases table */}
      <div style={styles.contentCard}>

        {/* Date filter bar */}
        {!loading && purchases.length > 0 && (
          <div
            data-testid="purchases-table-filter-bar"
            className="purchases-table-filter-bar"
            style={{ display: 'flex', gap: 6, marginBottom: 20, padding: '4px', background: '#f1f5f9', borderRadius: 0, width: 'fit-content', maxWidth: '100%', boxSizing: 'border-box' }}
          >
            {[
              { key: 'all', label: 'All Purchases', icon: '⊞' },
              { key: 'today', label: 'Today', icon: '◎' },
              { key: 'week', label: 'This Week', icon: '▦' },
              { key: 'month', label: 'This Month', icon: '▤' },
            ].map(f => (
              <button
                key={f.key}
                onClick={() => setDateFilter(f.key)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '7px 16px', borderRadius: 0, border: 'none',
                  fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  background: dateFilter === f.key ? '#fff' : 'transparent',
                  color: dateFilter === f.key ? '#4f46e5' : '#64748b',
                  boxShadow: dateFilter === f.key ? '0 1px 4px rgba(0,0,0,0.10)' : 'none',
                  transition: 'all 0.15s',
                }}
              >
                <span style={{ fontSize: 11, opacity: 0.7 }}>{f.icon}</span> {f.label}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>Loading purchases…</div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title={search || dateFilter !== 'all' ? 'No purchases match your filters' : 'No purchases yet'}
            description={search || dateFilter !== 'all' ? 'Try a different supplier, date, or filter.' : 'Record purchases from suppliers to track inventory costs.'}
            actionLabel={search || dateFilter !== 'all' ? 'Clear Filters' : (canCreate ? 'Record First Purchase' : undefined)}
            onAction={search || dateFilter !== 'all' ? () => { setSearch(''); setDateFilter('all'); } : (canCreate ? openModal : undefined)}
          />
        ) : (
          <>
            <div className="dt-desktop-table table-scroll-x">
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #f1f5f9' }}>
                    {purchaseColumns.map(col => (
                      <th key={col.key} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{col.title}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(p => (
                    <React.Fragment key={p.id}>
                      <tr style={{ borderBottom: expandedId === p.id ? 'none' : '1px solid #f8fafc', background: expandedId === p.id ? '#fafbff' : 'transparent' }}>
                        {purchaseColumns.map(col => (
                          <td key={col.key} style={{ padding: '14px', color: '#475569', fontSize: 14 }}>
                            {col.render(p[col.key], p)}
                          </td>
                        ))}
                      </tr>
                      {expandedId === p.id && (
                        <tr key={`${p.id}-exp`}>
                          <td colSpan={canEdit || canDelete ? 6 : 5} style={{ padding: '0 14px 16px', background: '#fafbff' }}>
                            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 0, overflow: 'hidden' }}>
                              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead>
                                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                                    {['Product', 'Qty', 'Cost Price', 'Subtotal'].map(h => (
                                      <th key={h} style={{ padding: '8px 14px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#64748b' }}>{h}</th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {(p.purchase_items || []).map((item, idx) => (
                                    <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                      <td style={{ padding: '10px 14px', fontSize: 14, color: '#0f172a' }}>{item.product?.name || `Product #${item.product_id}`}</td>
                                      <td style={{ padding: '10px 14px', fontSize: 14, color: '#475569' }}>{item.quantity}</td>
                                      <td style={{ padding: '10px 14px', fontSize: 14, color: '#475569' }}>UGX {parseFloat(item.cost_price || 0).toLocaleString()}</td>
                                      <td style={{ padding: '10px 14px', fontSize: 14, fontWeight: 600, color: '#0f172a' }}>UGX {(item.quantity * item.cost_price).toLocaleString()}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <MobileCardList
              columns={purchaseColumns}
              rows={filtered}
              renderExpanded={(p) => expandedId === p.id ? (
                <div data-testid={`purchase-card-items-${p.id}`} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 0 }}>
                  {(p.purchase_items || []).map((item, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10,
                        padding: '8px 10px',
                        borderBottom: idx < (p.purchase_items || []).length - 1 ? '1px solid #e2e8f0' : 'none',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a' }}>{item.product?.name || `Product #${item.product_id}`}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                          Qty: {item.quantity} × UGX {parseFloat(item.cost_price || 0).toLocaleString()}
                        </div>
                      </div>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                        UGX {(item.quantity * item.cost_price).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            />
          </>
        )}
      </div>

      {/* ── Purchases Query Filters Grid (Day & Week side-by-side) ── */}
      <div className="purchases-query-filters-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 16, marginTop: 24, alignItems: 'stretch' }}>
        
        {/* Card 1: Purchases by Specific Day */}
        <div className="purchases-query-card" style={{ 
          background: '#fff', 
          border: customDayPurchases !== null ? '1.5px solid #6366f1' : '1px solid #e2e8f0', 
          borderRadius: 0, 
          padding: 20,
          boxShadow: customDayPurchases !== null ? '0 4px 14px -2px rgba(99, 102, 241, 0.12)' : '0 1px 3px rgba(0,0,0,0.03)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 16,
          minWidth: 0,
          transition: 'all 0.2s ease'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: '#fef3c7', color: '#b45309', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0 }}>
                  🔍
                </div>
                <div>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', margin: 0 }}>Purchases by Specific Day</h3>
                  <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0' }}>Select any single date to view all purchases</p>
                </div>
              </div>
              {customDayPurchases !== null && (
                <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 20, background: '#e0e7ff', color: '#4338ca', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#4f46e5' }}></span>
                  Active
                </span>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Select Date
              </label>
              <div className="purchases-date-filter-row" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="date"
                  value={customPurchaseDate}
                  onChange={e => { setCustomPurchaseDate(e.target.value); setCustomDayPurchases(null); }}
                  style={dateInputStyle}
                />
                <button
                  className="purchases-query-action-btn"
                  data-testid="purchases-view-day-btn"
                  onClick={() => {
                    if (!customPurchaseDate) return;
                    const [y, m, d] = customPurchaseDate.split('-').map(Number);
                    const target = new Date(y, m - 1, d);
                    const results = purchases.filter(p => {
                      const raw = (p.purchase_date || p.created_at || '').slice(0, 10);
                      const [py, pm, pd] = raw.split('-').map(Number);
                      return new Date(py, pm - 1, pd).getTime() === target.getTime();
                    });
                    setCustomWeekPurchases(null);
                    setCustomPurchaseWeekRange(null);
                    setCustomDayPurchases(results);
                  }}
                  style={{ 
                    padding: '9px 18px', 
                    borderRadius: 0, 
                    border: 'none', 
                    background: customPurchaseDate ? '#4f46e5' : '#f1f5f9', 
                    color: customPurchaseDate ? '#fff' : '#94a3b8', 
                    fontSize: 13, 
                    fontWeight: 700, 
                    cursor: customPurchaseDate ? 'pointer' : 'not-allowed', 
                    transition: 'all 0.15s',
                    whiteSpace: 'nowrap',
                    boxShadow: customPurchaseDate ? '0 1px 2px rgba(79, 70, 229, 0.2)' : 'none'
                  }}
                >
                  View Purchases
                </button>
                {customDayPurchases !== null && (
                  <button
                    className="purchases-query-clear-btn"
                    onClick={() => { setCustomDayPurchases(null); setCustomPurchaseDate(''); }}
                    style={{ padding: '9px 13px', borderRadius: 0, border: '1.5px solid #e2e8f0', background: '#fff', color: '#64748b', fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Quick presets for Day */}
          <div className="purchases-quick-select" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8' }}>Quick Select:</span>
            <button
              type="button"
              className="purchases-query-quick-btn"
              onClick={() => {
                const today = new Date().toISOString().slice(0, 10);
                setCustomPurchaseDate(today);
                const [y, m, d] = today.split('-').map(Number);
                const target = new Date(y, m - 1, d);
                const results = purchases.filter(p => {
                  const raw = (p.purchase_date || p.created_at || '').slice(0, 10);
                  const [py, pm, pd] = raw.split('-').map(Number);
                  return new Date(py, pm - 1, pd).getTime() === target.getTime();
                });
                setCustomWeekPurchases(null);
                setCustomPurchaseWeekRange(null);
                setCustomDayPurchases(results);
              }}
              style={quickSelectBtnStyle}
            >
              Today
            </button>
            <button
              type="button"
              className="purchases-query-quick-btn"
              onClick={() => {
                const dObj = new Date();
                dObj.setDate(dObj.getDate() - 1);
                const yest = dObj.toISOString().slice(0, 10);
                setCustomPurchaseDate(yest);
                const [y, m, d] = yest.split('-').map(Number);
                const target = new Date(y, m - 1, d);
                const results = purchases.filter(p => {
                  const raw = (p.purchase_date || p.created_at || '').slice(0, 10);
                  const [py, pm, pd] = raw.split('-').map(Number);
                  return new Date(py, pm - 1, pd).getTime() === target.getTime();
                });
                setCustomWeekPurchases(null);
                setCustomPurchaseWeekRange(null);
                setCustomDayPurchases(results);
              }}
              style={quickSelectBtnStyle}
            >
              Yesterday
            </button>
          </div>
        </div>

        {/* Card 2: Purchases by Specific Week */}
        <div className="purchases-query-card" style={{ 
          background: '#fff', 
          border: customWeekPurchases !== null ? '1.5px solid #3b82f6' : '1px solid #e2e8f0', 
          borderRadius: 0, 
          padding: 20,
          boxShadow: customWeekPurchases !== null ? '0 4px 14px -2px rgba(59, 130, 246, 0.12)' : '0 1px 3px rgba(0,0,0,0.03)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 16,
          minWidth: 0,
          transition: 'all 0.2s ease'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0 }}>
                  📅
                </div>
                <div>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', margin: 0 }}>Purchases by Specific Week</h3>
                  <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0' }}>Pick any date — shows full week (Mon – Sun)</p>
                </div>
              </div>
              {customWeekPurchases !== null && (
                <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 20, background: '#dbeafe', color: '#1d4ed8', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#2563eb' }}></span>
                  Active
                </span>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Any Date In The Week
              </label>
              <div className="purchases-date-filter-row" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="date"
                  value={customPurchaseWeekDate}
                  onChange={e => { setCustomPurchaseWeekDate(e.target.value); setCustomWeekPurchases(null); setCustomPurchaseWeekRange(null); }}
                  style={dateInputStyle}
                />
                <button
                  className="purchases-query-action-btn"
                  data-testid="purchases-view-week-btn"
                  onClick={() => {
                    if (!customPurchaseWeekDate) return;
                    const [y, m, d] = customPurchaseWeekDate.split('-').map(Number);
                    const picked = new Date(y, m - 1, d);
                    const dow = picked.getDay();
                    const monday = new Date(picked);
                    monday.setDate(picked.getDate() - (dow === 0 ? 6 : dow - 1));
                    const sunday = new Date(monday);
                    sunday.setDate(monday.getDate() + 6);
                    const results = purchases.filter(p => {
                      const raw = (p.purchase_date || p.created_at || '').slice(0, 10);
                      const [py, pm, pd] = raw.split('-').map(Number);
                      const pd2 = new Date(py, pm - 1, pd);
                      return pd2 >= monday && pd2 <= sunday;
                    });
                    setCustomDayPurchases(null);
                    setCustomWeekPurchases(results);
                    setCustomPurchaseWeekRange({ monday, sunday });
                  }}
                  style={{ 
                    padding: '9px 18px', 
                    borderRadius: 0, 
                    border: 'none', 
                    background: customPurchaseWeekDate ? '#4f46e5' : '#f1f5f9', 
                    color: customPurchaseWeekDate ? '#fff' : '#94a3b8', 
                    fontSize: 13, 
                    fontWeight: 700, 
                    cursor: customPurchaseWeekDate ? 'pointer' : 'not-allowed', 
                    transition: 'all 0.15s',
                    whiteSpace: 'nowrap',
                    boxShadow: customPurchaseWeekDate ? '0 1px 2px rgba(79, 70, 229, 0.2)' : 'none'
                  }}
                >
                  View Week
                </button>
                {customWeekPurchases !== null && (
                  <button
                    className="purchases-query-clear-btn"
                    onClick={() => { setCustomWeekPurchases(null); setCustomPurchaseWeekDate(''); setCustomPurchaseWeekRange(null); }}
                    style={{ padding: '9px 13px', borderRadius: 0, border: '1.5px solid #e2e8f0', background: '#fff', color: '#64748b', fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Quick presets for Week */}
          <div className="purchases-quick-select" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8' }}>Quick Select:</span>
            <button
              type="button"
              className="purchases-query-quick-btn"
              onClick={() => {
                const today = new Date().toISOString().slice(0, 10);
                setCustomPurchaseWeekDate(today);
                const [y, m, d] = today.split('-').map(Number);
                const picked = new Date(y, m - 1, d);
                const dow = picked.getDay();
                const monday = new Date(picked);
                monday.setDate(picked.getDate() - (dow === 0 ? 6 : dow - 1));
                const sunday = new Date(monday);
                sunday.setDate(monday.getDate() + 6);
                const results = purchases.filter(p => {
                  const raw = (p.purchase_date || p.created_at || '').slice(0, 10);
                  const [py, pm, pd] = raw.split('-').map(Number);
                  const pd2 = new Date(py, pm - 1, pd);
                  return pd2 >= monday && pd2 <= sunday;
                });
                setCustomDayPurchases(null);
                setCustomWeekPurchases(results);
                setCustomPurchaseWeekRange({ monday, sunday });
              }}
              style={quickSelectBtnStyle}
            >
              This Week
            </button>
            <button
              type="button"
              className="purchases-query-quick-btn"
              onClick={() => {
                const dObj = new Date();
                dObj.setDate(dObj.getDate() - 7);
                const lastWeekDate = dObj.toISOString().slice(0, 10);
                setCustomPurchaseWeekDate(lastWeekDate);
                const [y, m, d] = lastWeekDate.split('-').map(Number);
                const picked = new Date(y, m - 1, d);
                const dow = picked.getDay();
                const monday = new Date(picked);
                monday.setDate(picked.getDate() - (dow === 0 ? 6 : dow - 1));
                const sunday = new Date(monday);
                sunday.setDate(monday.getDate() + 6);
                const results = purchases.filter(p => {
                  const raw = (p.purchase_date || p.created_at || '').slice(0, 10);
                  const [py, pm, pd] = raw.split('-').map(Number);
                  const pd2 = new Date(py, pm - 1, pd);
                  return pd2 >= monday && pd2 <= sunday;
                });
                setCustomDayPurchases(null);
                setCustomWeekPurchases(results);
                setCustomPurchaseWeekRange({ monday, sunday });
              }}
              style={quickSelectBtnStyle}
            >
              Last Week
            </button>
          </div>
        </div>

      </div>

      {/* ── Day Purchases Results View ── */}
      {customDayPurchases !== null && (
        <div style={{ ...styles.contentCard, marginTop: 20, border: '1.5px solid #6366f1', borderRadius: 0 }}>
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 18, paddingBottom: 14, borderBottom: '1px solid #f1f5f9' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: '#e0e7ff', color: '#4338ca', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15 }}>🔍</div>
              <div>
                <h4 style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', margin: 0 }}>
                  Purchases on {formatDate(customPurchaseDate)}
                </h4>
                <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0' }}>Filtered single day results</p>
              </div>
            </div>
            <button
              onClick={() => { setCustomDayPurchases(null); setCustomPurchaseDate(''); }}
              style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#64748b', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
            >
              ✕ Close Results
            </button>
          </div>

          {/* Summary banner */}
          <div className="day-summary-grid" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr 1fr', gap: 0, background: '#fff', border: '1.5px solid #e2e8f0', borderRadius: 0, overflow: 'hidden', marginBottom: 16 }}>
            <div style={{ padding: '16px 22px', background: '#4f46e5', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.65)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 3 }}>Date</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#fff', maxWidth: 200 }}>
                {formatDate(customPurchaseDate)}
              </div>
            </div>
            <div style={{ padding: '16px 22px', borderRight: '1px solid #f1f5f9' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 3 }}>Purchases</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#4f46e5', fontFamily: "'DM Mono', monospace, sans-serif" }}>{customDayPurchases.length}</div>
            </div>
            <div style={{ padding: '16px 22px' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 3 }}>Total Spent</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#dc2626', fontFamily: "'DM Mono', monospace, sans-serif" }}>
                UGX {customDayPurchases.reduce((s, p) => s + parseFloat(p.total_amount || 0), 0).toLocaleString()}
              </div>
            </div>
          </div>

          {customDayPurchases.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0' }}>
              <div style={{ fontSize: 38, marginBottom: 10 }}>🗓️</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#334155' }}>No purchases recorded on this day</div>
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>Try selecting a different date</div>
            </div>
          ) : (
            <>
              <div className="dt-desktop-table table-scroll-x">
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #f1f5f9', background: '#f8fafc' }}>
                      {dayPurchaseColumns.map(col => (
                        <th key={col.key} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{col.title}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {customDayPurchases.map(p => (
                      <tr key={p.id} style={{ borderBottom: '1px solid #f8fafc' }}>
                        {dayPurchaseColumns.map(col => (
                          <td key={col.key} style={{ padding: '13px 14px', color: '#475569', fontSize: 14 }}>
                            {col.render(p[col.key], p)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <MobileCardList columns={dayPurchaseColumns} rows={customDayPurchases} />
            </>
          )}
        </div>
      )}

      {/* ── Week Purchases Results View ── */}
      {customWeekPurchases !== null && customPurchaseWeekRange !== null && (() => {
        const { monday, sunday } = customPurchaseWeekRange;
        const fmt = d => formatDate(d);
        const weekTotal = customWeekPurchases.reduce((s, p) => s + parseFloat(p.total_amount || 0), 0);
        const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        const dayBreakdown = Array.from({ length: 7 }, (_, i) => {
          const day = new Date(monday);
          day.setDate(monday.getDate() + i);
          const dayPurchases = customWeekPurchases.filter(p => {
            const raw = (p.purchase_date || p.created_at || '').slice(0, 10);
            const [py, pm, pd] = raw.split('-').map(Number);
            return new Date(py, pm - 1, pd).getTime() === day.getTime();
          });
          return {
            day,
            name: dayNames[i],
            count: dayPurchases.length,
            total: dayPurchases.reduce((s, p) => s + parseFloat(p.total_amount || 0), 0),
          };
        });
        const maxDayTotal = Math.max(...dayBreakdown.map(d => d.total), 1);
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        return (
          <div style={{ ...styles.contentCard, marginTop: 20, border: '1.5px solid #3b82f6', borderRadius: 0 }}>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 18, paddingBottom: 14, borderBottom: '1px solid #f1f5f9' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: '#dbeafe', color: '#1d4ed8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15 }}>📅</div>
                <div>
                  <h4 style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', margin: 0 }}>
                    Purchases for Week: {fmt(monday)} – {fmt(sunday)}
                  </h4>
                  <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0' }}>Filtered 7-day weekly summary & breakdown</p>
                </div>
              </div>
              <button
                onClick={() => { setCustomWeekPurchases(null); setCustomPurchaseWeekDate(''); setCustomPurchaseWeekRange(null); }}
                style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#64748b', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
              >
                ✕ Close Results
              </button>
            </div>

            {/* Summary banner */}
            <div className="day-summary-grid" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr 1fr', gap: 0, background: '#fff', border: '1.5px solid #e2e8f0', borderRadius: 0, overflow: 'hidden', marginBottom: 16 }}>
              <div style={{ padding: '16px 22px', background: 'linear-gradient(135deg, #1d4ed8, #3b82f6)', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.65)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 3 }}>Week</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>{fmt(monday)}</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)', marginTop: 2 }}>to {fmt(sunday)}</div>
              </div>
              <div style={{ padding: '16px 22px', borderRight: '1px solid #f1f5f9' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 3 }}>Purchases</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#1d4ed8', fontFamily: "'DM Mono', monospace, sans-serif" }}>{customWeekPurchases.length}</div>
              </div>
              <div style={{ padding: '16px 22px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 3 }}>Total Spent</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#dc2626', fontFamily: "'DM Mono', monospace, sans-serif" }}>UGX {weekTotal.toLocaleString()}</div>
              </div>
            </div>

            {/* Day-by-day breakdown cards */}
            <div className="week-day-grid" style={{ marginBottom: 20 }}>
              {dayBreakdown.map(({ day, name, count, total }) => {
                const isToday = day.getTime() === today.getTime();
                const barPct = Math.round((total / maxDayTotal) * 100);
                return (
                  <div key={name} style={{ background: isToday ? '#eff6ff' : '#fff', border: `1.5px solid ${isToday ? '#3b82f6' : '#e2e8f0'}`, borderRadius: 0, padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: isToday ? '#3b82f6' : '#94a3b8', letterSpacing: '0.07em', textTransform: 'uppercase' }}>{name}</div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>{formatDate(day)}</div>
                    <div style={{ height: 4, background: '#f1f5f9', borderRadius: 2, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${barPct}%`, background: count > 0 ? '#3b82f6' : '#e2e8f0', borderRadius: 2, transition: 'width 0.4s ease' }} />
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: count > 0 ? '#1d4ed8' : '#d1d5db', lineHeight: 1, fontFamily: "'DM Mono', monospace, sans-serif" }}>{count}</div>
                    <div style={{ fontSize: 10, fontWeight: 500, color: count > 0 ? '#64748b' : '#d1d5db', fontFamily: "'DM Mono', monospace, sans-serif" }}>{count > 0 ? `UGX ${total.toLocaleString()}` : '—'}</div>
                  </div>
                );
              })}
            </div>

            {customWeekPurchases.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 0' }}>
                <div style={{ fontSize: 38, marginBottom: 10 }}>📅</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#334155' }}>No purchases recorded in this week</div>
                <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>Try picking a date from a different week</div>
              </div>
            ) : (
              <>
                <div className="dt-desktop-table table-scroll-x">
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid #f1f5f9', background: '#f8fafc' }}>
                        {weekPurchaseColumns.map(col => (
                          <th key={col.key} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{col.title}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {customWeekPurchases.map(p => (
                        <tr key={p.id} style={{ borderBottom: '1px solid #f8fafc' }}>
                          {weekPurchaseColumns.map(col => (
                            <td key={col.key} style={{ padding: '13px 14px', color: '#475569', fontSize: 13 }}>
                              {col.render(p[col.key], p)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <MobileCardList columns={weekPurchaseColumns} rows={customWeekPurchases} />
              </>
            )}
          </div>
        );
      })()}

      {/* Record Purchase Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Record New Purchase" size="lg">
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>

          {/* Supplier (Optional) */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <label style={supS.label} htmlFor="purchase-supplier-select">
              Select Supplier (Optional)
            </label>
            <select id="purchase-supplier-select" style={{ ...supS.input, borderColor: fieldErrors.supplier ? '#dc2626' : '#e2e8f0' }} value={supplierId} onChange={e => { setSupplierId(e.target.value); if (fieldErrors.supplier) setFieldErrors(prev => ({ ...prev, supplier: null })); }}>
              <option value="">— No supplier (Direct / Walk-in Purchase) —</option>
              {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {fieldErrors.supplier && <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 500, marginTop: 4 }}>{fieldErrors.supplier}</span>}
          </div>

          {/* Product Lines */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={supS.label}>Purchase Items (Required)</label>
              <button type="button" onClick={addLine} style={{ fontSize: 13, color: '#4f46e5', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
                + Add Line
              </button>
            </div>

            {lines.map((line, i) => (
              <div key={i} style={{ border: '1.5px solid #e2e8f0', borderRadius: 0, padding: '14px', background: line.mode === 'new' ? '#fafbff' : '#fff' }}>

                {/* Mode toggle + remove */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {['existing', 'new'].map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setLineMode(i, m)}
                        style={{
                          padding: '5px 12px', borderRadius: 0, fontSize: 12, fontWeight: 700,
                          border: '1.5px solid',
                          borderColor: line.mode === m ? '#4f46e5' : '#e2e8f0',
                          background: line.mode === m ? '#4f46e5' : '#fff',
                          color: line.mode === m ? '#fff' : '#64748b',
                          cursor: 'pointer',
                        }}
                      >
                        {m === 'existing' ? '📦 Existing Product' : '✨ New Product'}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeLine(i)}
                    disabled={lines.length === 1}
                    style={{ padding: '5px 9px', borderRadius: 0, border: '1px solid #fecaca', background: '#fef2f2', color: '#ef4444', cursor: lines.length === 1 ? 'not-allowed' : 'pointer', opacity: lines.length === 1 ? 0.4 : 1, fontSize: 13 }}
                  >
                    ✕ Remove
                  </button>
                </div>

                {/* Existing product row */}
                {line.mode === 'existing' && (
                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 10 }}>
                    <div>
                      <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Product (Required)</span>
                      <select
                        data-testid={`purchase-existing-product-${i}`}
                        style={{ ...inp, borderColor: fieldErrors[`line_${i}_product`] ? '#dc2626' : '#cbd5e1' }}
                        value={line.product_id}
                        onChange={e => setLine(i, 'product_id', e.target.value)}
                      >
                        <option value="">— Choose inventory product —</option>
                        {products.map(p => <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock})</option>)}
                      </select>
                      {fieldErrors[`line_${i}_product`] && (
                        <span style={{ fontSize: 11.5, color: '#dc2626', fontWeight: 500, display: 'block', marginTop: 3 }}>
                          {fieldErrors[`line_${i}_product`]}
                        </span>
                      )}
                    </div>
                    <div>
                      <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Quantity (Required)</span>
                      <input
                        data-testid={`purchase-existing-qty-${i}`}
                        style={{ ...inp, borderColor: fieldErrors[`line_${i}_quantity`] ? '#dc2626' : '#cbd5e1' }}
                        type="number"
                        min="1"
                        placeholder="0"
                        value={line.quantity}
                        onChange={e => setLine(i, 'quantity', e.target.value)}
                      />
                      {fieldErrors[`line_${i}_quantity`] && (
                        <span style={{ fontSize: 11.5, color: '#dc2626', fontWeight: 500, display: 'block', marginTop: 3 }}>
                          {fieldErrors[`line_${i}_quantity`]}
                        </span>
                      )}
                    </div>
                    <div>
                      <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Purchase Cost (UGX) (Required)</span>
                      <input
                        data-testid={`purchase-existing-cost-${i}`}
                        style={{ ...inp, borderColor: fieldErrors[`line_${i}_cost`] ? '#dc2626' : '#cbd5e1' }}
                        type="text"
                        inputMode="decimal"
                        placeholder="0"
                        value={line.cost_price}
                        onChange={e => setLine(i, 'cost_price', e.target.value)}
                      />
                      {fieldErrors[`line_${i}_cost`] && (
                        <span style={{ fontSize: 11.5, color: '#dc2626', fontWeight: 500, display: 'block', marginTop: 3 }}>
                          {fieldErrors[`line_${i}_cost`]}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* New product rows — full parity with Products module AddProductForm */}
                {line.mode === 'new' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

                    {/* Row 1: Name + Auto-generated SKU */}
                    <div className="product-form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                          <span>Product Name</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: '#dc2626', background: '#fef2f2', padding: '1px 5px' }}>Required</span>
                        </label>
                        <input
                          className="product-modal-input"
                          data-testid={`purchase-new-name-${i}`}
                          style={{ ...inp, padding: '10px 12px', fontSize: 14, borderColor: fieldErrors[`line_${i}_name`] ? '#dc2626' : '#cbd5e1' }}
                          placeholder="e.g., Memory Foam Mattress Queen, Bedding Sheet King Size"
                          value={line.np_name}
                          onChange={e => setLine(i, 'np_name', e.target.value)}
                          onBlur={e => handleNewProductNameBlur(i, e.target.value)}
                        />
                        {fieldErrors[`line_${i}_name`] && (
                          <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 500, display: 'block', marginTop: 3 }}>
                            {fieldErrors[`line_${i}_name`]}
                          </span>
                        )}
                      </div>
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                          <span>SKU Code</span>
                          <span style={{ fontSize: 11, fontWeight: 400, color: '#94a3b8' }}>(Optional)</span>
                          {line.np_sku_loading ? (
                            <span style={{ fontSize: 11, color: '#6366f1', fontWeight: 600 }}>generating…</span>
                          ) : line.np_sku_auto ? (
                            <span style={{ fontSize: 10, fontWeight: 700, color: '#4f46e5', background: '#eef2ff', border: '1px solid #c7d2fe', padding: '1px 6px' }}>AUTO</span>
                          ) : null}
                        </label>
                        <input
                          className="product-modal-input"
                          data-testid={`purchase-new-sku-${i}`}
                          style={{
                            ...inp,
                            padding: '10px 12px',
                            fontSize: 14,
                            background: line.np_sku_auto ? '#fafbff' : '#fff',
                            borderColor: line.np_sku_auto ? '#c4b5fd' : '#cbd5e1',
                          }}
                          placeholder={line.np_sku_loading ? 'Generating…' : 'e.g., MAT-QN-001, BED-KG-050'}
                          value={line.np_sku}
                          onChange={e => setLine(i, 'np_sku', e.target.value)}
                          title={line.np_sku_auto ? 'Auto-generated from product name. You can edit this.' : ''}
                        />
                      </div>
                    </div>

                    {/* Row 2: Product Code (Barcode / QR Code switcher + camera scanner) + Unit of Measure */}
                    <div className="product-form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, alignItems: 'start' }}>
                      <ProductCodeField
                        inputId={`purchase-product-code-${i}`}
                        codeType={line.np_code_type}
                        value={line.np_code_value}
                        error={fieldErrors[`line_${i}_code`]}
                        onCodeTypeChange={(nextType) => {
                          patchLine(i, { np_code_type: nextType });
                          if (fieldErrors[`line_${i}_code`]) {
                            setFieldErrors(prev => ({ ...prev, [`line_${i}_code`]: null }));
                          }
                        }}
                        onValueChange={(nextVal) => setLine(i, 'np_code_value', nextVal)}
                      />
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                          <span>Unit of Measure</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: '#dc2626', background: '#fef2f2', padding: '1px 5px' }}>Required</span>
                        </label>
                        <select
                          className="product-modal-input"
                          data-testid={`purchase-new-unit-${i}`}
                          style={{ ...inp, padding: '10px 12px', fontSize: 14, borderColor: fieldErrors[`line_${i}_unit`] ? '#dc2626' : '#cbd5e1' }}
                          value={line.np_unit}
                          onChange={e => setLine(i, 'np_unit', e.target.value)}
                        >
                          <option value="">— Select measurement unit —</option>
                          {PRODUCT_UNITS.map(u => (
                            <option key={u} value={u}>{u}</option>
                          ))}
                        </select>
                        {fieldErrors[`line_${i}_unit`] && (
                          <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 500, display: 'block', marginTop: 3 }}>
                            {fieldErrors[`line_${i}_unit`]}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Row 3: Product Category (Existing / Create New Category) */}
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '12px', borderRadius: 0 }}>
                      <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                        <span>Product Category</span>
                        <span style={{ fontSize: 11, fontWeight: 400, color: '#94a3b8' }}>(Optional)</span>
                      </label>
                      <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                        {['existing', 'new'].map(m => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setLine(i, 'np_category_mode', m)}
                            style={{
                              flex: 1, padding: '6px 10px', borderRadius: 0, fontSize: 12, fontWeight: 700,
                              border: '1.5px solid',
                              borderColor: line.np_category_mode === m ? '#4f46e5' : '#cbd5e1',
                              background: line.np_category_mode === m ? '#eef2ff' : '#ffffff',
                              color: line.np_category_mode === m ? '#4338ca' : '#64748b',
                              cursor: 'pointer',
                            }}
                          >
                            {m === 'existing' ? '📂 Existing Category' : '➕ Create New Category'}
                          </button>
                        ))}
                      </div>
                      {line.np_category_mode === 'existing' ? (
                        <select
                          className="product-modal-input"
                          data-testid={`purchase-new-category-select-${i}`}
                          style={{ ...inp, padding: '10px 12px', fontSize: 14 }}
                          value={line.np_category_id}
                          onChange={e => setLine(i, 'np_category_id', e.target.value)}
                        >
                          <option value="">— No category (Optional) —</option>
                          {(categories || []).map(c => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          className="product-modal-input"
                          data-testid={`purchase-new-category-input-${i}`}
                          style={{ ...inp, padding: '10px 12px', fontSize: 14, borderColor: fieldErrors[`line_${i}_category`] ? '#dc2626' : '#cbd5e1' }}
                          placeholder="e.g., Spring Mattresses, Orthopedic, Premium Bedding"
                          value={line.np_new_category}
                          onChange={e => setLine(i, 'np_new_category', e.target.value)}
                        />
                      )}
                      {fieldErrors[`line_${i}_category`] && (
                        <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 500, display: 'block', marginTop: 3 }}>
                          {fieldErrors[`line_${i}_category`]}
                        </span>
                      )}
                    </div>

                    {/* Row 4: Purchase Quantity (Initial Stock) + Low Stock Alert Level */}
                    <div className="product-form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                          <span>Purchase Quantity (Initial Stock)</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: '#dc2626', background: '#fef2f2', padding: '1px 5px' }}>Required</span>
                        </label>
                        <input
                          className="product-modal-input"
                          data-testid={`purchase-new-qty-${i}`}
                          style={{ ...inp, padding: '10px 12px', fontSize: 14, borderColor: fieldErrors[`line_${i}_quantity`] ? '#dc2626' : '#cbd5e1' }}
                          type="number"
                          min="1"
                          placeholder="Enter purchased stock quantity"
                          value={line.quantity}
                          onChange={e => setLine(i, 'quantity', e.target.value)}
                        />
                        {fieldErrors[`line_${i}_quantity`] && (
                          <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 500, display: 'block', marginTop: 3 }}>
                            {fieldErrors[`line_${i}_quantity`]}
                          </span>
                        )}
                      </div>
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                          <span>Low Stock Alert Level</span>
                          <span style={{ fontSize: 11, fontWeight: 400, color: '#94a3b8' }}>(Optional)</span>
                        </label>
                        <input
                          className="product-modal-input"
                          data-testid={`purchase-new-reorder-${i}`}
                          style={{ ...inp, padding: '10px 12px', fontSize: 14 }}
                          type="number"
                          min="0"
                          placeholder="e.g., 5 (alert when stock is below this)"
                          value={line.np_reorder}
                          onChange={e => setLine(i, 'np_reorder', e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Row 5: Purchase Cost Price + Selling Price */}
                    <div className="product-form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                          <span>Purchase Cost Price (UGX)</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: '#dc2626', background: '#fef2f2', padding: '1px 5px' }}>Required</span>
                        </label>
                        <input
                          className="product-modal-input"
                          data-testid={`purchase-new-cost-${i}`}
                          style={{ ...inp, padding: '10px 12px', fontSize: 14, borderColor: fieldErrors[`line_${i}_cost`] ? '#dc2626' : '#cbd5e1' }}
                          type="text"
                          inputMode="decimal"
                          placeholder="e.g. 50,000"
                          value={line.cost_price}
                          onChange={e => setLine(i, 'cost_price', e.target.value)}
                        />
                        {fieldErrors[`line_${i}_cost`] && (
                          <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 500, display: 'block', marginTop: 3 }}>
                            {fieldErrors[`line_${i}_cost`]}
                          </span>
                        )}
                      </div>
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                          <span>Selling Price (UGX)</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: '#dc2626', background: '#fef2f2', padding: '1px 5px' }}>Required</span>
                        </label>
                        <input
                          className="product-modal-input"
                          data-testid={`purchase-new-price-${i}`}
                          style={{ ...inp, padding: '10px 12px', fontSize: 14, borderColor: fieldErrors[`line_${i}_price`] ? '#dc2626' : '#cbd5e1' }}
                          type="text"
                          inputMode="decimal"
                          placeholder="e.g. 75,000"
                          value={line.np_price}
                          onChange={e => setLine(i, 'np_price', e.target.value)}
                        />
                        {fieldErrors[`line_${i}_price`] && (
                          <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 500, display: 'block', marginTop: 3 }}>
                            {fieldErrors[`line_${i}_price`]}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Description */}
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                        <span>Product Description</span>
                        <span style={{ fontSize: 11, fontWeight: 400, color: '#94a3b8' }}>(Optional)</span>
                      </label>
                      <textarea
                        className="product-modal-input"
                        style={{ ...inp, padding: '10px 12px', fontSize: 14, minHeight: 68, resize: 'vertical', lineHeight: 1.5 }}
                        placeholder="e.g., 12-inch memory foam with cooling gel, hypoallergenic cover"
                        value={line.np_description}
                        onChange={e => setLine(i, 'np_description', e.target.value)}
                      />
                    </div>

                    {/* Product Photo (matching AddProductForm) */}
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                        <span>Product Photo</span>
                        <span style={{ fontSize: 11, fontWeight: 400, color: '#94a3b8' }}>(Optional)</span>
                      </label>
                      <label
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: line.np_preview ? '10px' : '16px 12px',
                          border: '1.5px dashed #cbd5e1',
                          background: '#f8fafc',
                          cursor: 'pointer',
                          borderRadius: 0,
                          textAlign: 'center',
                        }}
                      >
                        {line.np_preview ? (
                          <img
                            src={line.np_preview}
                            alt="Product preview"
                            style={{ maxHeight: 120, maxWidth: '100%', objectFit: 'contain' }}
                          />
                        ) : (
                          <>
                            <span style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>Click to upload product photo</span>
                            <span style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>PNG, JPG or WEBP format, maximum 2 MB</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (line.np_preview) URL.revokeObjectURL(line.np_preview);
                            patchLine(i, { np_image: file, np_preview: URL.createObjectURL(file) });
                          }}
                        />
                      </label>
                      {line.np_preview && (
                        <button
                          type="button"
                          onClick={() => {
                            if (line.np_preview) URL.revokeObjectURL(line.np_preview);
                            patchLine(i, { np_image: null, np_preview: null });
                          }}
                          style={{
                            marginTop: 6,
                            padding: '4px 10px',
                            border: '1px solid #fecaca',
                            background: '#fef2f2',
                            color: '#dc2626',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                            borderRadius: 0,
                          }}
                        >
                          ✕ Remove photo
                        </button>
                      )}
                    </div>

                    {/* Track Warranty / Expiry toggle */}
                    <label style={{
                      display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
                      padding: '10px 12px', background: '#f8fafc', borderRadius: 0,
                      border: '1.5px solid #e2e8f0',
                    }}>
                      <div style={{
                        width: 40, height: 22, borderRadius: 0, position: 'relative', flexShrink: 0,
                        background: line.np_track_expiry ? '#4f46e5' : '#cbd5e1', transition: 'background 0.2s',
                      }}>
                        <div style={{
                          position: 'absolute', top: 2, width: 18, height: 18,
                          background: '#fff', borderRadius: 0, boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                          transform: line.np_track_expiry ? 'translateX(20px)' : 'translateX(2px)',
                          transition: 'transform 0.2s',
                        }} />
                      </div>
                      <input type="checkbox" style={{ display: 'none' }}
                        checked={line.np_track_expiry}
                        onChange={e => setLine(i, 'np_track_expiry', e.target.checked)} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>Track Warranty / Expiry Date for this Product</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>Enable if this product has a warranty period or expiration date</div>
                      </div>
                    </label>

                    {/* Expiry date fields */}
                    {line.np_track_expiry && (
                      <div className="product-form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, padding: '10px 12px', background: '#f0fdf4', border: '1.5px solid #bbf7d0', borderRadius: 0 }}>
                        <div>
                          <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Manufacture Date</span>
                          <input style={{ ...inp, borderRadius: 0 }} type="date" value={line.np_manufacture_date}
                            onChange={e => setLine(i, 'np_manufacture_date', e.target.value)} />
                        </div>
                        <div>
                          <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Warranty / Expiry Date *</span>
                          <input style={{ ...inp, borderRadius: 0, borderColor: fieldErrors[`line_${i}_expiry`] ? '#dc2626' : '#cbd5e1' }} type="date" value={line.np_expiry_date}
                            min={line.np_manufacture_date || undefined}
                            onChange={e => setLine(i, 'np_expiry_date', e.target.value)} />
                          {fieldErrors[`line_${i}_expiry`] && (
                            <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 500, display: 'block', marginTop: 3 }}>
                              {fieldErrors[`line_${i}_expiry`]}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    <div style={{ fontSize: 12, color: '#4338ca', background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 0, padding: '7px 10px' }}>
                      ✨ This product will be created in your inventory with the purchase quantity above as its initial stock.
                    </div>
                  </div>
                )}

                {/* Line subtotal */}
                {lineTotal(line) > 0 && (
                  <div style={{ marginTop: 8, textAlign: 'right', fontSize: 13, color: '#64748b' }}>
                    Subtotal: <strong style={{ color: '#0f172a' }}>UGX {lineTotal(line).toLocaleString()}</strong>
                  </div>
                )}
              </div>
            ))}

            {/* Grand total */}
            {grandTotal > 0 && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 8, borderTop: '1px solid #f1f5f9' }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                  Total: UGX {grandTotal.toLocaleString()}
                </span>
              </div>
            )}
          </div>

          {formError && (
            <div style={{ padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#b91c1c', fontSize: 13 }}>
              ⚠️ {formError}
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, paddingTop: 8, borderTop: '1px solid #f1f5f9' }}>
            <Button type="button" variant="secondary" onClick={() => setShowModal(false)} style={{ flex: 1 }}>Cancel</Button>
            <Button type="submit" variant="primary" loading={saving} style={{ flex: 1 }}>
              {saving ? 'Recording…' : 'Record Purchase'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ── Edit Purchase Modal ── */}
      <Modal isOpen={!!editingPurchase} onClose={() => setEditingPurchase(null)} title="Edit Purchase" size="lg">
        {editingPurchase && (
          <form onSubmit={handleEditSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

            {/* Supplier (Optional) */}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <label style={{ fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 5 }} htmlFor="edit-purchase-supplier-select">
                Supplier (Optional)
              </label>
              <select
                id="edit-purchase-supplier-select"
                style={{ ...inp, padding: '10px 12px', borderRadius: 10, fontSize: 14 }}
                value={editSupplierId}
                onChange={e => setEditSupplierId(e.target.value)}
              >
                <option value="">— No supplier (Optional) —</option>
                {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>

            {/* Line items */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>Items *</label>
                <button
                  type="button"
                  onClick={() => setEditLines(prev => [...prev, createEmptyPurchaseLine('existing')])}
                  style={{ fontSize: 13, color: '#4f46e5', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}
                >
                  + Add Line
                </button>
              </div>

              {editLines.map((line, i) => (
                <div key={i} style={{ border: '1.5px solid #e2e8f0', borderRadius: 10, padding: '12px', background: '#fff' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto', gap: 10, alignItems: 'end' }}>
                    <div>
                      <span style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Product *</span>
                      <select
                        style={inp}
                        value={line.product_id}
                        onChange={e => setEditLine(i, 'product_id', e.target.value)}
                        required
                      >
                        <option value="">— Select product —</option>
                        {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <span style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Qty *</span>
                      <input
                        style={inp}
                        type="number" min="1" placeholder="0"
                        value={line.quantity}
                        onChange={e => setEditLine(i, 'quantity', e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <span style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Cost Price (UGX) *</span>
                      <input
                        style={inp}
                        type="text" inputMode="decimal" placeholder="0"
                        value={line.cost_price}
                        onChange={e => setEditLine(i, 'cost_price', e.target.value)}
                        required
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditLines(prev => prev.filter((_, idx) => idx !== i))}
                      disabled={editLines.length === 1}
                      style={{ padding: '7px 10px', borderRadius: 6, border: '1px solid #fecaca', background: '#fef2f2', color: '#ef4444', cursor: editLines.length === 1 ? 'not-allowed' : 'pointer', opacity: editLines.length === 1 ? 0.4 : 1, fontSize: 13, alignSelf: 'flex-end' }}
                    >
                      ✕
                    </button>
                  </div>
                  {/* line subtotal */}
                  {(parseFloat(line.quantity) || 0) * parseCurrency(line.cost_price) > 0 && (
                    <div style={{ marginTop: 8, textAlign: 'right', fontSize: 12, color: '#64748b' }}>
                      Subtotal: <strong style={{ color: '#0f172a' }}>
                        UGX {((parseFloat(line.quantity) || 0) * parseCurrency(line.cost_price)).toLocaleString()}
                      </strong>
                    </div>
                  )}
                </div>
              ))}

              {/* Grand total */}
              {editLines.reduce((s, l) => s + (parseFloat(l.quantity) || 0) * parseCurrency(l.cost_price), 0) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 6, borderTop: '1px solid #f1f5f9' }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                    Total: UGX {editLines.reduce((s, l) => s + (parseFloat(l.quantity) || 0) * parseCurrency(l.cost_price), 0).toLocaleString()}
                  </span>
                </div>
              )}
            </div>

            {editError && (
              <div style={{ padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#b91c1c', fontSize: 13 }}>
                ⚠️ {editError}
              </div>
            )}

            <div style={{ display: 'flex', gap: 12, paddingTop: 8, borderTop: '1px solid #f1f5f9' }}>
              <Button type="button" variant="secondary" onClick={() => setEditingPurchase(null)} style={{ flex: 1 }}>Cancel</Button>
              <Button type="submit" variant="primary" loading={editSaving} style={{ flex: 1 }}>
                {editSaving ? 'Saving…' : 'Save Changes'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ── Delete Confirmation Modal ── */}
      <Modal isOpen={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Delete Purchase">
        {confirmDelete && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ padding: '16px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10 }}>
              <p style={{ margin: '0 0 8px', fontWeight: 600, color: '#991b1b', fontSize: 15 }}>
                ⚠️ This action cannot be undone
              </p>
              <p style={{ margin: 0, color: '#6b7280', fontSize: 14 }}>
                Deleting this purchase will <strong>reverse all stock levels</strong> for the items in this order. The following purchase will be permanently removed:
              </p>
            </div>

            <div style={{ background: '#f8fafc', borderRadius: 10, padding: '14px 16px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ fontSize: 13, color: '#64748b' }}>Supplier</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{confirmDelete.supplier?.name || 'N/A'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ fontSize: 13, color: '#64748b' }}>Date</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{formatDate(confirmDelete.purchase_date)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ fontSize: 13, color: '#64748b' }}>Items</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{confirmDelete.purchase_items?.length || 0}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 13, color: '#64748b' }}>Total Amount</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: '#dc2626' }}>UGX {parseFloat(confirmDelete.total_amount || 0).toLocaleString()}</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12 }}>
              <Button type="button" variant="secondary" onClick={() => setConfirmDelete(null)} style={{ flex: 1 }}>
                Cancel
              </Button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                style={{ flex: 1, padding: '10px 20px', borderRadius: 8, border: 'none', background: deleting ? '#fca5a5' : '#ef4444', color: '#fff', cursor: deleting ? 'not-allowed' : 'pointer', fontSize: 14, fontWeight: 600 }}
              >
                {deleting ? 'Deleting…' : 'Yes, Delete Purchase'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default PurchasesTab;
export { PurchasesTab };
