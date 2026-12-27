import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import ModuleGuideButtons from '../components/ui/ModuleGuideButtons';
import SaleReceipt from '../components/SaleReceipt';
import CodeScannerModal from '../components/CodeScannerModal';
import CodeTypeSwitcher, { BarcodeGlyph, QrCodeGlyph, ScanFrameGlyph } from '../components/CodeTypeSwitcher';
import { getReceiptTheme, THEME_OPTIONS } from '../styles/receiptThemes';
import styles, { posS } from '../styles/dashboardStyles';
import { formatCurrencyInput, parseCurrency } from '../utils/currency';
import { API_URL as API } from '../config/api';
import {
  isBrowserOffline,
  isNetworkError,
  isOfflineTempId,
} from '../utils/offlineStore';
import { queueOfflinePosSales } from '../utils/offlineSync';
import {
  lookupProductsByCodeInDb,
  matchProductByCode,
  sanitizeScannedCode,
  useHardwareScanner,
} from '../utils/hardwareScanner';

const PAYMENT_METHODS = [
  {
    value: 'cash',
    label: 'Cash',
    hint: 'Pay at register',
    accent: '#16a34a',
    bgTint: '#f0fdf4',
    iconBg: '#dcfce7',
    renderIcon: () => (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="6" width="20" height="12" />
        <circle cx="12" cy="12" r="2.5" />
        <path d="M6 12h.01M18 12h.01" />
      </svg>
    ),
  },
  {
    value: 'card',
    label: 'Card',
    hint: 'Debit / Credit',
    accent: '#4f46e5',
    bgTint: '#eef2ff',
    iconBg: '#e0e7ff',
    renderIcon: () => (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="5" width="20" height="14" />
        <line x1="2" y1="10" x2="22" y2="10" />
        <line x1="6" y1="15" x2="10" y2="15" />
      </svg>
    ),
  },
  {
    value: 'mobile_money',
    label: 'Mobile Money',
    hint: 'Instant wallet',
    accent: '#0891b2',
    bgTint: '#ecfeff',
    iconBg: '#cffafe',
    renderIcon: () => (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="6" y="2" width="12" height="20" />
        <line x1="12" y1="18" x2="12.01" y2="18" />
      </svg>
    ),
  },
  {
    value: 'bank_transfer',
    label: 'Bank Transfer',
    hint: 'Direct deposit',
    accent: '#2563eb',
    bgTint: '#eff6ff',
    iconBg: '#dbeafe',
    renderIcon: () => (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="12 3 3 8 21 8" />
        <line x1="5" y1="10" x2="5" y2="18" />
        <line x1="10" y1="10" x2="10" y2="18" />
        <line x1="14" y1="10" x2="14" y2="18" />
        <line x1="19" y1="10" x2="19" y2="18" />
        <line x1="3" y1="20" x2="21" y2="20" />
      </svg>
    ),
  },
];

const isPriceInvalid = (item) => {
  if (!item) return false;
  if (item.isInvalid) return true;
  if (item.price === null || item.price === undefined || typeof item.price !== 'number' || isNaN(item.price) || !isFinite(item.price) || item.price < 0) return true;
  if (typeof item.priceInput === 'string') {
    const t = item.priceInput.trim();
    if (t === '' || t.endsWith('.')) return true;
  }
  return false;
};

const isQtyInvalid = (item) => {
  if (!item) return false;
  if (item.isQtyInvalid) return true;
  const q = item.quantity;
  if (q === null || q === undefined || typeof q !== 'number' || isNaN(q) || !isFinite(q) || q < 1) return true;
  if (item.maxStock !== undefined && item.maxStock !== null && q > item.maxStock) return true;
  if (typeof item.qtyInput === 'string' && item.qtyInput.trim() === '') return true;
  return false;
};

function CartQtyInput({ item, updateQty, onBlurQty }) {
  const isOverStock = item.maxStock !== undefined && item.maxStock !== null && item.quantity > item.maxStock;
  const isInvalid = item.isQtyInvalid || !item.qtyInput || parseInt(item.qtyInput, 10) < 1 || isOverStock;
  const displayVal = item.qtyInput !== undefined ? item.qtyInput : (item.quantity ?? '');

  return (
    <input
      style={{
        ...posS.qtyInput,
        color: isInvalid ? '#dc2626' : '#0f172a',
        backgroundColor: isInvalid ? '#fef2f2' : '#ffffff',
        border: isInvalid ? '1.5px solid #ef4444' : '1px solid #cbd5e1',
        transition: 'border-color 0.15s, background-color 0.15s',
      }}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={displayVal}
      onFocus={e => e.target.select()}
      onChange={e => updateQty(item.product_id, e.target.value)}
      onBlur={() => onBlurQty(item.product_id)}
      onKeyDown={e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.target.blur();
        }
      }}
      placeholder="1"
      title={isOverStock ? `Only ${item.maxStock} available in stock` : `In stock: ${item.maxStock}`}
    />
  );
}

function CartPriceInput({ item, updatePrice, resetPrice, onBlurPrice }) {
  const inputRef = useRef(null);
  const cursorPosRef = useRef(null);

  useLayoutEffect(() => {
    if (cursorPosRef.current !== null && inputRef.current === document.activeElement) {
      inputRef.current.setSelectionRange(cursorPosRef.current, cursorPosRef.current);
      cursorPosRef.current = null;
    }
  });

  const handleChange = (e) => {
    const input = e.target;
    const raw = input.value;
    const cursor = input.selectionStart ?? raw.length;

    // Count how many price-significant characters (digits or dots) were before cursor
    const beforeCursor = raw.slice(0, cursor);
    const digitsBeforeCursor = beforeCursor.replace(/[^\d.]/g, '').length;

    const formatted = formatCurrencyInput(raw);

    // Map to position in newly formatted string
    let newCursor = 0;
    let digitsSeen = 0;
    while (newCursor < formatted.length && digitsSeen < digitsBeforeCursor) {
      if (/[\d.]/.test(formatted[newCursor])) {
        digitsSeen++;
      }
      newCursor++;
    }
    cursorPosRef.current = newCursor;

    updatePrice(item.product_id, raw, formatted);
  };

  const isInvalid = isPriceInvalid(item);
  const isCustom = !isInvalid && item.price !== item.defaultPrice;

  return (
    <div style={posS.cartPriceRow}>
      <span style={{ fontSize: 11, color: isInvalid ? '#dc2626' : '#64748b', fontWeight: 600 }}>UGX</span>
      <input
        ref={inputRef}
        style={{
          ...posS.cartPriceInput,
          color: isInvalid ? '#b91c1c' : isCustom ? '#2563eb' : '#0f172a',
          background: isInvalid ? '#fef2f2' : isCustom ? '#eff6ff' : '#f8fafc',
          border: isInvalid ? '1.5px solid #ef4444' : isCustom ? '1px solid #93c5fd' : '1px solid #cbd5e1',
        }}
        type="text"
        inputMode="decimal"
        value={item.priceInput !== undefined ? item.priceInput : formatCurrencyInput(item.price)}
        onChange={handleChange}
        onBlur={() => onBlurPrice(item.product_id)}
        title={isInvalid ? 'Please enter a valid price' : isCustom ? `Default: UGX ${Number(item.defaultPrice || 0).toLocaleString()}` : 'Custom unit price'}
        placeholder="0"
      />
      <span style={{ fontSize: 11, color: isInvalid ? '#dc2626' : '#94a3b8' }}>
        {isInvalid ? 'invalid' : 'each'}
      </span>
      {(isCustom || isInvalid) && (
        <button
          type="button"
          style={posS.cartPriceResetBtn}
          onClick={() => resetPrice(item.product_id)}
          title={`Reset to default price (UGX ${Number(item.defaultPrice || 0).toLocaleString()})`}
        >
          reset
        </button>
      )}
    </div>
  );
}

const createEmptyDraft = (id, label) => ({
  id,
  label: label || `Sale ${id}`,
  cart: [],
  paymentMethod: 'cash',
  customerType: 'walk_in',
  selectedCustomerId: '',
  customerSearch: '',
  newCustomer: { name: '', phone: '', email: '' },
  discountValue: '',
  taxValue: '',
  amountPaid: '',
  cashNote: '',
});

function POSTab({ products = [], categories = [], customers = [], token, user, onSaleCompleted, canSell = true, isOnline = true }) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);

  // Multi-draft sale state
  const [drafts, setDrafts] = useState([createEmptyDraft(1, 'Sale 1')]);
  const [activeDraftId, setActiveDraftId] = useState(1);
  const nextDraftIdRef = useRef(2);

  // Brief grey click feedback overlay per product card (1s hold + smooth 350ms fade-out)
  const [cardClickOverlays, setCardClickOverlays] = useState({});
  const cardOverlayTimersRef = useRef({});

  useEffect(() => {
    const timersMap = cardOverlayTimersRef.current;
    return () => {
      Object.values(timersMap).forEach(({ fadeTimer, clearTimer }) => {
        if (fadeTimer) clearTimeout(fadeTimer);
        if (clearTimer) clearTimeout(clearTimer);
      });
    };
  }, []);

  const triggerCardClickOverlay = (productId) => {
    const key = String(productId);
    const existingTimers = cardOverlayTimersRef.current[key];
    if (existingTimers) {
      clearTimeout(existingTimers.fadeTimer);
      clearTimeout(existingTimers.clearTimer);
    }

    setCardClickOverlays(prev => ({ ...prev, [key]: 'visible' }));

    const fadeTimer = setTimeout(() => {
      setCardClickOverlays(prev => (prev[key] ? { ...prev, [key]: 'fading' } : prev));
    }, 1000);

    const clearTimer = setTimeout(() => {
      setCardClickOverlays(prev => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      delete cardOverlayTimersRef.current[key];
    }, 1350);

    cardOverlayTimersRef.current[key] = { fadeTimer, clearTimer };
  };

  const [submitting, setSubmitting] = useState(false);
  const [saleError, setSaleError] = useState(null);
  const [receiptThemeOverride, setReceiptThemeOverride] = useState('');

  // Receipt Modal state (supports single and batch)
  const [viewingBatchSales, setViewingBatchSales] = useState(null); // Array of sales
  const [batchReceiptIndex, setBatchReceiptIndex] = useState(0);

  // Active draft resolution
  const activeDraft = drafts.find(d => d.id === activeDraftId) || drafts[0] || createEmptyDraft(1, 'Sale 1');

  const updateActiveDraft = (updater) => {
    setDrafts(prev => prev.map(d => {
      if (d.id !== activeDraft.id) return d;
      return typeof updater === 'function' ? updater(d) : { ...d, ...updater };
    }));
  };

  // Active draft field getters & setters for existing UI compatibility
  const cart = activeDraft.cart;
  const paymentMethod = activeDraft.paymentMethod;
  const customerType = activeDraft.customerType;
  const selectedCustomerId = activeDraft.selectedCustomerId;
  const customerSearch = activeDraft.customerSearch;
  const newCustomer = activeDraft.newCustomer;
  const discountValue = activeDraft.discountValue;
  const taxValue = activeDraft.taxValue;
  const amountPaid = activeDraft.amountPaid;
  const cashNote = activeDraft.cashNote;

  const setCart = (action) => {
    updateActiveDraft(d => ({
      ...d,
      cart: typeof action === 'function' ? action(d.cart) : action
    }));
  };
  const setPaymentMethod = (val) => updateActiveDraft({ paymentMethod: val });
  const setCustomerType = (val) => updateActiveDraft({ customerType: val });
  const setSelectedCustomerId = (val) => updateActiveDraft({ selectedCustomerId: val });
  const setCustomerSearch = (val) => updateActiveDraft({ customerSearch: val });
  const setNewCustomer = (action) => {
    updateActiveDraft(d => ({
      ...d,
      newCustomer: typeof action === 'function' ? action(d.newCustomer) : action
    }));
  };
  const setDiscountValue = (val) => updateActiveDraft({ discountValue: val });
  const setTaxValue = (val) => updateActiveDraft({ taxValue: val });
  const setAmountPaid = (val) => updateActiveDraft({ amountPaid: val });
  const setCashNote = (val) => updateActiveDraft({ cashNote: val });

  // ── Stock Reservation across drafts ────────────────────────
  const getReservedInOtherDrafts = (productId) => {
    let reserved = 0;
    for (const d of drafts) {
      if (d.id === activeDraft.id) continue;
      const item = d.cart.find(i => i.product_id === productId);
      if (item) {
        reserved += (item.quantity || 0);
      }
    }
    return reserved;
  };

  const getAvailableStockForActive = (product) => {
    const reserved = getReservedInOtherDrafts(product.id);
    return Math.max(0, Number(product.stock || 0) - reserved);
  };

  // ── Barcode / QR scanner state ───────────────────────────
  const barcodeInputRef = useRef(null);
  const [scanMode, setScanMode] = useState('barcode'); // 'barcode' | 'qr_code'
  const [barcodeValue, setBarcodeValue] = useState('');
  const [barcodeFlash, setBarcodeFlash] = useState(null); // 'success' | 'error' | null
  const [barcodeMsg, setBarcodeMsg] = useState('');
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
  const [codeMatchResults, setCodeMatchResults] = useState(null); // { code, products } when DB returns > 1 match
  const barcodeTimerRef = useRef(null);

  // Auto-focus scanner input when the POS mounts & clear flash timer on unmount
  useEffect(() => {
    barcodeInputRef.current?.focus();
    return () => clearTimeout(barcodeTimerRef.current);
  }, []);

  const flashBarcode = (type, msg) => {
    setBarcodeFlash(type);
    setBarcodeMsg(msg);
    clearTimeout(barcodeTimerRef.current);
    barcodeTimerRef.current = setTimeout(() => {
      setBarcodeFlash(null);
      setBarcodeMsg('');
    }, 2200);
  };

  const addMatchedProductToCart = (product) => {
    if (!product) return false;

    const availableStock = getAvailableStockForActive(product);
    if (availableStock <= 0) {
      const reserved = getReservedInOtherDrafts(product.id);
      if (reserved > 0) {
        flashBarcode('error', `"${product.name}" out of stock (${reserved} reserved in other sales)`);
      } else {
        flashBarcode('error', `"${product.name}" is out of stock`);
      }
      return false;
    }

    const inActiveCart = cart.find(i => i.product_id === product.id)?.quantity || 0;
    if (inActiveCart >= availableStock) {
      flashBarcode('error', `Cannot add more "${product.name}" (${availableStock} max available)`);
      return false;
    }

    addToCart(product);
    flashBarcode('success', `✓ Added: ${product.name}`);
    return true;
  };

  const handleBarcodeScan = async (rawValue) => {
    const code = sanitizeScannedCode(rawValue);
    if (!code) return;

    setBarcodeValue('');

    // Query database for all products matching the scanned barcode / QR code / SKU
    const { products: matches } = await lookupProductsByCodeInDb({
      apiUrl: API,
      token,
      code,
      codeType: scanMode,
      fallbackProducts: products,
    });

    if (matches.length === 0) {
      flashBarcode('error', `No product found for "${code}"`);
      return;
    }

    if (matches.length === 1) {
      setCodeMatchResults(null);
      addMatchedProductToCart(matches[0]);
      return;
    }

    setCodeMatchResults({ code, products: matches });
    flashBarcode('success', `Found ${matches.length} products for "${code}"`);
  };

  const {
    handleInputChange: handleHardwareInputChange,
    handleInputKeyDown: handleHardwareKeyDown,
    handleInputPaste: handleHardwarePaste,
  } = useHardwareScanner({
    inputRef: barcodeInputRef,
    value: barcodeValue,
    onValueChange: setBarcodeValue,
    onScan: (code) => handleBarcodeScan(code),
    canAutoMatch: (code) => Boolean(matchProductByCode(products, code, scanMode)),
    disabled: cameraScannerOpen || Boolean(viewingBatchSales) || Boolean(codeMatchResults),
  });

  const inStockProducts = products.filter(p => Number(p.stock) > 0);

  const filtered = inStockProducts.filter(p => {
    const q = search.toLowerCase();
    const matchesSearch = p.name.toLowerCase().includes(q) ||
      (p.sku || '').toLowerCase().includes(q) ||
      (p.barcode || '').toLowerCase().includes(q) ||
      (p.qr_code || '').toLowerCase().includes(q);
    const matchesCategory = selectedCategory === null || String(p.category_id) === String(selectedCategory);
    return matchesSearch && matchesCategory;
  });

  const addToCart = (product) => {
    const availableStock = getAvailableStockForActive(product);
    if (availableStock <= 0) return;

    setCart(prev => {
      const existing = prev.find(i => i.product_id === product.id);
      const stockLimit = Number(product.stock) || 0;
      if (existing) {
        if (existing.quantity >= stockLimit) return prev; // cap at available stock
        const newQty = (parseInt(existing.quantity, 10) || 0) + 1;
        const effectivePrice = isPriceInvalid(existing) ? 0 : (existing.price ?? parseFloat(product.price) ?? 0);
        return prev.map(i => i.product_id === product.id
          ? {
              ...i,
              quantity: newQty,
              qtyInput: String(newQty),
              isQtyInvalid: false,
              subtotal: newQty * effectivePrice,
            }
          : i
        );
      }
      const initialPrice = parseFloat(product.price) || 0;
      return [...prev, {
        product_id: product.id,
        name: product.name,
        price: initialPrice,
        defaultPrice: initialPrice,
        priceInput: formatCurrencyInput(initialPrice),
        isInvalid: false,
        quantity: 1,
        qtyInput: '1',
        isQtyInvalid: false,
        subtotal: initialPrice,
        maxStock: stockLimit,
      }];
    });
  };

  const updatePrice = (product_id, raw, formatted) => {
    const trimmed = (raw || '').trim();
    const isIncomplete = trimmed === '' || trimmed.endsWith('.');
    const numeric = isIncomplete ? null : parseCurrency(formatted);
    const isInvalid = isIncomplete || numeric === null || isNaN(numeric) || !isFinite(numeric) || numeric < 0;

    setCart(prev => prev.map(i => {
      if (i.product_id !== product_id) return i;
      return {
        ...i,
        price: isInvalid ? null : numeric,
        priceInput: formatted,
        isInvalid,
        subtotal: isInvalid ? 0 : (i.quantity || 0) * numeric,
      };
    }));
  };

  const resetPrice = (product_id) => {
    setCart(prev => prev.map(i => {
      if (i.product_id !== product_id) return i;
      const def = i.defaultPrice ?? (parseFloat(i.price) || 0);
      return {
        ...i,
        price: def,
        priceInput: formatCurrencyInput(def),
        isInvalid: false,
        subtotal: (i.quantity || 0) * def,
      };
    }));
  };

  const handlePriceBlur = (product_id) => {
    setCart(prev => prev.map(i => {
      if (i.product_id !== product_id) return i;
      if (!isPriceInvalid(i) && i.price !== null && !isNaN(i.price) && isFinite(i.price)) {
        return {
          ...i,
          priceInput: formatCurrencyInput(i.price),
        };
      }
      return i;
    }));
  };

  const updateQty = (product_id, rawVal) => {
    setCart(prev => prev.map(i => {
      if (i.product_id !== product_id) return i;
      const effectivePrice = isPriceInvalid(i) ? 0 : (i.price ?? 0);
      const rawStr = String(rawVal ?? '').trim();
      const clean = rawStr.replace(/[^\d]/g, '');

      if (clean === '') {
        return {
          ...i,
          quantity: 0,
          qtyInput: '',
          isQtyInvalid: true,
          subtotal: 0,
        };
      }

      const cleanDigits = clean.length > 1 ? String(parseInt(clean, 10)) : clean;
      const n = parseInt(cleanDigits, 10);
      const isOverStock = i.maxStock !== undefined && i.maxStock !== null && n > i.maxStock;
      const isInvalid = isNaN(n) || n < 1 || isOverStock;

      return {
        ...i,
        quantity: isNaN(n) ? 0 : n,
        qtyInput: cleanDigits,
        isQtyInvalid: isInvalid,
        subtotal: isInvalid ? 0 : n * effectivePrice,
      };
    }));
  };

  const handleQtyBlur = (product_id) => {
    setCart(prev => prev.map(i => {
      if (i.product_id !== product_id) return i;
      const effectivePrice = isPriceInvalid(i) ? 0 : (i.price ?? 0);
      let n = parseInt(i.qtyInput, 10);

      if (isNaN(n) || n < 1) {
        n = 1;
      }

      if (i.maxStock !== undefined && i.maxStock !== null && n > i.maxStock) {
        n = i.maxStock;
      }

      return {
        ...i,
        quantity: n,
        qtyInput: String(n),
        isQtyInvalid: false,
        subtotal: n * effectivePrice,
      };
    }));
  };

  const removeFromCart = (product_id) => setCart(prev => prev.filter(i => i.product_id !== product_id));

  // ── Draft management handlers ─────────────────────────────
  const handleAddDraft = () => {
    if (drafts.length >= 200) {
      alert('Maximum 200 sales can be prepared in a batch.');
      return;
    }
    const newId = nextDraftIdRef.current++;
    const newDraft = createEmptyDraft(newId, `Sale ${drafts.length + 1}`);
    setDrafts(prev => [...prev, newDraft]);
    setActiveDraftId(newId);
  };

  const handleCloseDraft = (draftId, e) => {
    if (e) e.stopPropagation();
    if (drafts.length <= 1) {
      if (activeDraft.cart.length > 0) {
        if (window.confirm('Clear all items and details for this sale?')) {
          updateActiveDraft(createEmptyDraft(draftId, activeDraft.label));
        }
      }
      return;
    }
    const draftToClose = drafts.find(d => d.id === draftId);
    if (draftToClose && draftToClose.cart.length > 0) {
      if (!window.confirm(`"${draftToClose.label}" has ${draftToClose.cart.length} item(s). Are you sure you want to discard it?`)) {
        return;
      }
    }
    const remaining = drafts.filter(d => d.id !== draftId);
    setDrafts(remaining);
    if (activeDraftId === draftId) {
      setActiveDraftId(remaining[0].id);
    }
  };

  // ── Calculations for active draft ──────────────────────────
  const hasInvalidPrice = cart.some(isPriceInvalid);
  const hasInvalidQty = cart.some(isQtyInvalid);
  const cartSubtotal = cart.reduce((sum, i) => sum + ((isPriceInvalid(i) || isQtyInvalid(i)) ? 0 : i.subtotal), 0);
  const discountAmount = (() => {
    const v = parseCurrency(discountValue);
    return Math.min(v, cartSubtotal);
  })();
  const taxAmount = parseCurrency(taxValue);
  const cartTotal = cartSubtotal - discountAmount + taxAmount;
  const changeAmount = paymentMethod === 'cash'
    ? Math.max(0, parseCurrency(amountPaid) - cartTotal)
    : 0;

  // Multi-draft counts
  const validDrafts = drafts.filter(d => d.cart.length > 0);
  const totalDraftItems = drafts.reduce((sum, d) => sum + d.cart.reduce((s, i) => s + i.quantity, 0), 0);

  // ── Single Checkout ───────────────────────────────────────
  const handleCheckoutSingle = async () => {
    if (cart.length === 0) return;
    const invalidPriceItem = cart.find(isPriceInvalid);
    if (invalidPriceItem) {
      setSaleError(`Please enter a valid price for "${invalidPriceItem.name}" before completing the sale.`);
      return;
    }
    const invalidQtyItem = cart.find(isQtyInvalid);
    if (invalidQtyItem) {
      if (!invalidQtyItem.quantity || invalidQtyItem.quantity < 1) {
        setSaleError(`Please enter a valid quantity for "${invalidQtyItem.name}".`);
      } else if (invalidQtyItem.maxStock && invalidQtyItem.quantity > invalidQtyItem.maxStock) {
        setSaleError(`Quantity for "${invalidQtyItem.name}" exceeds available stock (${invalidQtyItem.maxStock}).`);
      } else {
        setSaleError(`Please check the quantity for "${invalidQtyItem.name}".`);
      }
      return;
    }
    setSubmitting(true);
    setSaleError(null);

    const salePayload = {
      payment_method: paymentMethod,
      items: cart.map(i => ({ product_id: i.product_id, quantity: i.quantity, price: parseFloat(i.price) })),
      customer_type: customerType,
      ...(customerType === 'existing' && selectedCustomerId ? { customer_id: parseInt(selectedCustomerId, 10) } : {}),
      ...(customerType === 'new' ? { new_customer: newCustomer } : {}),
      discount_type: discountAmount > 0 ? 'fixed' : null,
      discount_amount: discountAmount > 0 ? discountAmount : null,
      tax_amount: taxAmount > 0 ? taxAmount : null,
      notes: cashNote || null,
    };

    const existingCustomerObj =
      customerType === 'existing' && selectedCustomerId
        ? customers.find((c) => String(c.id) === String(selectedCustomerId)) || null
        : null;

    const salePreviewMeta = [{
      items: cart.map((i) => ({ product_id: i.product_id, name: i.name })),
      customer: existingCustomerObj,
    }];

    const completeDraftReset = () => {
      if (drafts.length > 1) {
        const remaining = drafts.filter(d => d.id !== activeDraft.id);
        setDrafts(remaining);
        setActiveDraftId(remaining[0].id);
      } else {
        setDrafts([createEmptyDraft(activeDraft.id, activeDraft.label)]);
      }
    };

    const queueSingleSaleOffline = async () => {
      const queued = await queueOfflinePosSales({
        tenantId: user?.tenant_id ?? user?.tenant?.id ?? 'default',
        user,
        salesPayloads: [salePayload],
        salePreviewMeta,
      });
      const offlineSale = queued.sales[0];
      setViewingBatchSales([offlineSale]);
      setBatchReceiptIndex(0);
      onSaleCompleted(offlineSale);
      completeDraftReset();
    };

    const hasOfflineProduct = cart.some((i) => isOfflineTempId(String(i.product_id)));

    if (!isOnline || isBrowserOffline() || hasOfflineProduct) {
      try {
        await queueSingleSaleOffline();
      } catch {
        setSaleError('Could not save sale offline.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    try {
      const res = await fetch(`${API}/sales`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(salePayload),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaleError(data?.message || 'Checkout failed.');
        return;
      }
      const saleWithDetails = data.data;

      // Show receipt modal
      setViewingBatchSales([saleWithDetails]);
      setBatchReceiptIndex(0);
      onSaleCompleted(saleWithDetails);

      // Remove completed draft if other drafts exist; otherwise reset
      completeDraftReset();
    } catch (err) {
      if (isNetworkError(err)) {
        try {
          await queueSingleSaleOffline();
          return;
        } catch {
          setSaleError('Could not save sale offline.');
          return;
        }
      }
      setSaleError('Network error. Check your connection.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Batch Checkout (All Valid Drafts) ──────────────────────
  const handleCheckoutBatch = async () => {
    if (validDrafts.length === 0) {
      setSaleError('No sales have items in their cart to submit.');
      return;
    }
    if (validDrafts.length > 200) {
      setSaleError('Cannot submit more than 200 sales in one batch.');
      return;
    }

    // Verify all drafts have valid prices
    for (const draft of validDrafts) {
      const invalidItem = draft.cart.find(isPriceInvalid);
      if (invalidItem) {
        setSaleError(`Sale "${draft.label}": Please enter a valid price for "${invalidItem.name}".`);
        setActiveDraftId(draft.id);
        return;
      }
    }

    setSubmitting(true);
    setSaleError(null);

    // Generate Idempotency Key
    const idempotencyKey = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : 'bulk-' + Date.now() + '-' + Math.random().toString(36).substring(2, 9);

    const payload = {
      idempotency_key: idempotencyKey,
      sales: validDrafts.map(draft => {
        const dSubtotal = draft.cart.reduce((sum, i) => sum + (isPriceInvalid(i) ? 0 : i.subtotal), 0);
        const dDiscountAmount = Math.min(parseCurrency(draft.discountValue), dSubtotal);
        const dTaxAmount = parseCurrency(draft.taxValue);
        return {
          payment_method: draft.paymentMethod,
          items: draft.cart.map(i => ({
            product_id: i.product_id,
            quantity: i.quantity,
            price: parseFloat(i.price),
          })),
          customer_type: draft.customerType,
          ...(draft.customerType === 'existing' && draft.selectedCustomerId ? { customer_id: parseInt(draft.selectedCustomerId, 10) } : {}),
          ...(draft.customerType === 'new' ? { new_customer: draft.newCustomer } : {}),
          discount_type: dDiscountAmount > 0 ? 'fixed' : null,
          discount_amount: dDiscountAmount > 0 ? dDiscountAmount : null,
          tax_amount: dTaxAmount > 0 ? dTaxAmount : null,
          notes: draft.cashNote || null,
        };
      })
    };

    const salePreviewMeta = validDrafts.map((draft) => ({
      items: draft.cart.map((i) => ({ product_id: i.product_id, name: i.name })),
      customer:
        draft.customerType === 'existing' && draft.selectedCustomerId
          ? customers.find((c) => String(c.id) === String(draft.selectedCustomerId)) || null
          : null,
    }));

    const resetBatchDrafts = () => {
      const freshDraft = createEmptyDraft(1, 'Sale 1');
      setDrafts([freshDraft]);
      setActiveDraftId(1);
      nextDraftIdRef.current = 2;
    };

    const queueBatchSalesOffline = async () => {
      const queued = await queueOfflinePosSales({
        tenantId: user?.tenant_id ?? user?.tenant?.id ?? 'default',
        user,
        salesPayloads: payload.sales,
        salePreviewMeta,
        idempotencyKey,
      });
      setViewingBatchSales(queued.sales);
      setBatchReceiptIndex(0);
      onSaleCompleted(queued.sales);
      resetBatchDrafts();
    };

    const hasOfflineProduct = validDrafts.some((draft) =>
      draft.cart.some((i) => isOfflineTempId(String(i.product_id)))
    );

    if (!isOnline || isBrowserOffline() || hasOfflineProduct) {
      try {
        await queueBatchSalesOffline();
      } catch {
        setSaleError('Could not save batch sales offline.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    try {
      const res = await fetch(`${API}/sales/bulk`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setSaleError(data?.message || 'Batch checkout failed.');
        return;
      }

      const returnedSales = data.data || [];
      setViewingBatchSales(returnedSales);
      setBatchReceiptIndex(0);
      onSaleCompleted(returnedSales);

      // Reset drafts to a single fresh draft
      resetBatchDrafts();
    } catch (err) {
      if (isNetworkError(err)) {
        try {
          await queueBatchSalesOffline();
          return;
        } catch {
          setSaleError('Could not save batch sales offline.');
          return;
        }
      }
      setSaleError('Network error during batch checkout. No changes were committed.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Print helper for batch receipts ────────────────────────
  const printBatchReceipts = (salesToPrint) => {
    if (!salesToPrint || salesToPrint.length === 0) return;
    const container = document.getElementById('batch-all-receipts-container');
    if (!container) {
      alert('Receipts content not ready for printing.');
      return;
    }

    const win = window.open('', '_blank', 'width=800,height=900');
    if (!win) {
      alert('Pop-up blocked. Please allow pop-ups for this site.');
      return;
    }

    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8"/>
  <title>Batch Receipts (${salesToPrint.length})</title>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; border-radius: 0 !important; }
    body { 
      font-family: 'Inter', 'Segoe UI', Arial, sans-serif; 
      background: #fff; 
      color: #000; 
      padding: 32px; 
      font-size: 14px; 
      max-width: 800px;
      margin: 0 auto;
    }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 8px 10px; }
    img { max-width: 100%; height: auto; }
    
    .batch-receipt-page {
      page-break-after: always;
      break-after: page;
      margin-bottom: 40px;
      padding-bottom: 20px;
      border-bottom: 2px dashed #cbd5e1;
    }
    .batch-receipt-page:last-child {
      page-break-after: avoid;
      break-after: avoid;
      margin-bottom: 0;
      border-bottom: none;
    }
    
    @media print {
      body { padding: 20px; }
      button { display: none !important; }
      .batch-receipt-page {
        page-break-after: always;
        break-after: page;
        margin-bottom: 0;
        padding-bottom: 0;
        border-bottom: none;
      }
      .batch-receipt-page:last-child {
        page-break-after: avoid;
        break-after: avoid;
      }
      @page { 
        margin: 0.5in;
        size: A4;
      }
    }
  </style>
</head>
<body>${container.innerHTML}</body>
</html>`);
    win.document.close();
    win.addEventListener('load', () => {
      setTimeout(() => {
        win.focus();
        win.print();
      }, 500);
    });
  };

  const currentModalSale = viewingBatchSales && viewingBatchSales[batchReceiptIndex];

  return (
    <div style={styles.pageContainer}>
      {/* Header */}
      <div className="section-hero" style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 100%)',
        borderRadius: 0, padding: '24px 32px', marginBottom: 20,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        boxShadow: '0 4px 24px rgba(15,23,42,0.14)',
      }}>
        <div>
          <p style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Sales</p>
          <h1 style={{ margin: '0 0 4px', fontSize: 22, fontWeight: 700, color: '#f8fafc', letterSpacing: '-0.3px' }}>Point of Sale</h1>
          <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>
            Build carts for one or multiple independent sales, and checkout individually or in an atomic batch (up to 200).
          </p>
          <ModuleGuideButtons moduleId="pos" variant="light" />
        </div>
        <div className="pos-hero-cart-summary" style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
            {drafts.length > 1 ? `Active / Total Items (${drafts.length} Sales)` : 'Items in cart'}
          </div>
          <div data-testid="pos-cart-count" style={{ fontSize: 26, fontWeight: 800, color: '#0f172a' }}>
            {cart.reduce((s, i) => s + (parseInt(i.quantity, 10) || 0), 0)}
            {drafts.length > 1 && (
              <span style={{ fontSize: 16, fontWeight: 500, color: '#64748b', marginLeft: 8 }}>
                / {totalDraftItems} total
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="pos-layout">

        {/* Left column — product search & grid */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* ── Barcode / QR scanner input ── */}
          <div style={{ position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {scanMode === 'qr_code' ? 'QR Code Scanner' : 'Barcode Scanner'}
              </span>
              <CodeTypeSwitcher
                value={scanMode}
                onChange={(nextMode) => {
                  setScanMode(nextMode);
                  barcodeInputRef.current?.focus();
                }}
                ariaLabel="POS scanner mode"
              />
            </div>

            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                ref={barcodeInputRef}
                data-testid="pos-scanner-input"
                type="text"
                value={barcodeValue}
                onChange={e => handleHardwareInputChange(e.target.value)}
                onKeyDown={handleHardwareKeyDown}
                onPaste={handleHardwarePaste}
                placeholder={
                  scanMode === 'qr_code'
                    ? 'Scan QR code or type SKU…'
                    : 'Scan barcode or type SKU…'
                }
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 52px 10px 42px',
                  border: `2px solid ${barcodeFlash === 'success' ? '#16a34a' : barcodeFlash === 'error' ? '#dc2626' : '#e2e8f0'}`,
                  borderRadius: 0,
                  fontSize: 14,
                  fontFamily: 'inherit',
                  outline: 'none',
                  background: barcodeFlash === 'success' ? '#f0fdf4' : barcodeFlash === 'error' ? '#fef2f2' : '#fff',
                  color: '#0f172a',
                  transition: 'border-color 0.2s, background 0.2s',
                  letterSpacing: '0.03em',
                }}
              />
              <span style={{ position: 'absolute', left: 12, pointerEvents: 'none', opacity: 0.45, display: 'inline-flex', alignItems: 'center', color: '#0f172a' }}>
                {scanMode === 'qr_code' ? <QrCodeGlyph size={18} /> : <BarcodeGlyph size={18} />}
              </span>
              <button
                type="button"
                data-testid="pos-code-scan-btn"
                onClick={() => setCameraScannerOpen(true)}
                aria-label={scanMode === 'qr_code' ? 'Scan QR code with camera' : 'Scan barcode with camera'}
                title={scanMode === 'qr_code' ? 'Open QR code camera scanner' : 'Open barcode camera scanner'}
                style={{
                  position: 'absolute',
                  right: 7,
                  width: 34,
                  height: 32,
                  borderRadius: 0,
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  color: '#475569',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                <ScanFrameGlyph isQr={scanMode === 'qr_code'} />
              </button>
            </div>
            <CodeScannerModal
              isOpen={cameraScannerOpen}
              mode={scanMode}
              onScan={(code) => {
                setCameraScannerOpen(false);
                handleBarcodeScan(code);
              }}
              onClose={() => setCameraScannerOpen(false)}
            />
            <Modal
              isOpen={Boolean(codeMatchResults)}
              onClose={() => setCodeMatchResults(null)}
              title={codeMatchResults ? `Matching Products (${codeMatchResults.products.length})` : 'Matching Products'}
              size="md"
              footer={
                <Button type="button" variant="secondary" size="sm" onClick={() => setCodeMatchResults(null)}>
                  Close
                </Button>
              }
            >
              {codeMatchResults && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>
                    Multiple products in the database match code <strong>{codeMatchResults.code}</strong>. Select one to add to {activeDraft.label}:
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 340, overflowY: 'auto' }}>
                    {codeMatchResults.products.map((prod) => {
                      const available = getAvailableStockForActive(prod);
                      const inCart = cart.find(i => i.product_id === prod.id)?.quantity || 0;
                      const canAdd = available > 0 && inCart < available;
                      return (
                        <div
                          key={prod.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
                            padding: '10px 12px',
                            borderRadius: 0,
                            border: '1px solid #e2e8f0',
                            background: '#f8fafc',
                          }}
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontWeight: 600, fontSize: 14, color: '#0f172a' }}>{prod.name}</div>
                            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                              {prod.sku ? `SKU: ${prod.sku} · ` : ''}
                              {prod.category?.name ? `${prod.category.name} · ` : ''}
                              UGX {Number(prod.price || 0).toLocaleString()} · Stock: {available}
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            disabled={!canAdd}
                            onClick={() => {
                              if (addMatchedProductToCart(prod)) {
                                setCodeMatchResults(null);
                              }
                            }}
                          >
                            {available <= 0 ? 'Out of stock' : 'Add to Sale'}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </Modal>
            {barcodeFlash && (
              <div style={{
                marginTop: 6, padding: '7px 12px', borderRadius: 8, fontSize: 13, fontWeight: 600,
                background: barcodeFlash === 'success' ? '#dcfce7' : '#fee2e2',
                color: barcodeFlash === 'success' ? '#15803d' : '#b91c1c',
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                {barcodeFlash === 'success' ? '✓' : '✕'} {barcodeMsg}
              </div>
            )}
          </div>

          {/* ── Name / SKU search ── */}
          <input
            style={posS.searchInput}
            placeholder="Search products by name or SKU…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

          {/* Category filter pills */}
          {categories && categories.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                style={{
                  padding: '6px 14px', borderRadius: 20, fontSize: 13, fontWeight: 600,
                  cursor: 'pointer', border: '1.5px solid',
                  borderColor: selectedCategory === null ? '#16a34a' : '#e2e8f0',
                  background: selectedCategory === null ? '#f0fdf4' : '#fff',
                  color: selectedCategory === null ? '#16a34a' : '#64748b',
                  transition: 'all 0.15s',
                }}
                onClick={() => setSelectedCategory(null)}
              >
                All
              </button>
              {categories.map(cat => (
                <button
                  key={cat.id}
                  style={{
                    padding: '6px 14px', borderRadius: 20, fontSize: 13, fontWeight: 600,
                    cursor: 'pointer', border: '1.5px solid',
                    borderColor: selectedCategory === cat.id ? '#16a34a' : '#e2e8f0',
                    background: selectedCategory === cat.id ? '#f0fdf4' : '#fff',
                    color: selectedCategory === cat.id ? '#16a34a' : '#64748b',
                    transition: 'all 0.15s',
                  }}
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}

          {filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
              <div style={{ fontSize: 36 }}>📦</div>
              <div style={{ marginTop: 8 }}>
                {search || selectedCategory
                  ? 'No products match your filters'
                  : 'No products in stock'}
              </div>
            </div>
          ) : (
            <div className="pos-product-grid">
              {filtered.map(p => {
                const reserved = getReservedInOtherDrafts(p.id);
                const available = Math.max(0, Number(p.stock || 0) - reserved);
                const isOutOfStock = available <= 0;
                const overlayState = cardClickOverlays[String(p.id)];

                return (
                  <button
                    key={p.id}
                    style={{
                      ...posS.productCard,
                      position: 'relative',
                      overflow: 'hidden',
                      opacity: isOutOfStock ? 0.6 : 1,
                      cursor: isOutOfStock ? 'not-allowed' : 'pointer',
                    }}
                    onClick={() => {
                      if (!isOutOfStock) {
                        triggerCardClickOverlay(p.id);
                        addToCart(p);
                      }
                    }}
                    disabled={isOutOfStock}
                    onMouseEnter={e => {
                      if (!isOutOfStock) {
                        e.currentTarget.style.borderColor = '#4f46e5';
                        e.currentTarget.style.boxShadow = '0 4px 12px rgba(79,70,229,0.12)';
                      }
                    }}
                    onMouseLeave={e => {
                      if (!isOutOfStock) {
                        e.currentTarget.style.borderColor = '#e2e8f0';
                        e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.04)';
                      }
                    }}
                  >
                    <div style={{ width: 40, height: 40, borderRadius: 10, background: '#ede9fe', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8, fontSize: 15, fontWeight: 700, color: '#4f46e5' }}>
                      {p.name.charAt(0).toUpperCase()}
                    </div>
                    <div style={posS.productName}>{p.name}</div>
                    {p.sku && <div style={posS.productSku}>SKU: {p.sku}</div>}
                    <div style={posS.productPrice}>UGX {parseFloat(p.price).toLocaleString()}</div>
                    <div style={{
                      marginTop: 6, fontSize: 11, padding: '2px 8px', borderRadius: 20,
                      background: isOutOfStock ? '#fef2f2' : reserved > 0 ? '#eff6ff' : '#f0fdf4',
                      color: isOutOfStock ? '#dc2626' : reserved > 0 ? '#2563eb' : '#16a34a',
                      fontWeight: 600,
                      textAlign: 'center',
                    }}>
                      {isOutOfStock
                        ? (reserved > 0 ? `0 available (${reserved} in other sales)` : 'Out of stock')
                        : reserved > 0
                          ? `${available} avail (${reserved} in other sales)`
                          : `${available} in stock`}
                    </div>
                    {overlayState && (
                      <span
                        aria-hidden="true"
                        data-testid={`pos-card-click-overlay-${p.id}`}
                        data-state={overlayState}
                        className={`pos-card-click-overlay${overlayState === 'fading' ? ' fading' : ''}`}
                        style={{
                          position: 'absolute',
                          inset: 0,
                          backgroundColor: 'rgba(100, 116, 139, 0.42)',
                          opacity: overlayState === 'fading' ? 0 : 1,
                          transition: 'opacity 350ms ease-out',
                          pointerEvents: 'none',
                          zIndex: 2,
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right column — Drafts Tabs + Customer + Cart */}
        <div className="pos-cart-sticky" style={{ display: 'flex', flexDirection: 'column', gap: 14, position: 'sticky', top: 20 }}>

          {/* ── Multi-Sale Drafts Tabs ── */}
          <div style={{
            background: '#ffffff',
            borderRadius: 0,
            border: '1.5px solid #e2e8f0',
            padding: '10px 12px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>Sales Queue</span>
                <span style={{
                  fontSize: 11, fontWeight: 700, padding: '1px 7px', borderRadius: 0,
                  background: '#f1f5f9', color: '#475569'
                }}>
                  {drafts.length} / 200
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddDraft}
                disabled={drafts.length >= 200 || submitting}
                style={{
                  padding: '4px 10px',
                  borderRadius: 0,
                  border: '1px solid #c7d2fe',
                  background: drafts.length >= 200 ? '#f1f5f9' : '#eff6ff',
                  color: drafts.length >= 200 ? '#94a3b8' : '#3730a3',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: drafts.length >= 200 ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                + New Sale
              </button>
            </div>

            <div style={{
              display: 'flex',
              gap: 6,
              overflowX: 'auto',
              paddingBottom: 4,
              scrollbarWidth: 'thin',
            }}>
              {drafts.map((draft, idx) => {
                const isActive = draft.id === activeDraft.id;
                const draftItemCount = draft.cart.reduce((s, i) => s + i.quantity, 0);

                return (
                  <div
                    key={draft.id}
                    className={`pos-draft-tab${isActive ? ' is-active' : ''}`}
                    onClick={() => setActiveDraftId(draft.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 10px',
                      borderRadius: 0,
                      cursor: 'pointer',
                      border: `1.5px solid ${isActive ? '#4f46e5' : '#e2e8f0'}`,
                      background: isActive ? '#f5f3ff' : '#f8fafc',
                      color: isActive ? '#4338ca' : '#475569',
                      fontSize: 12,
                      fontWeight: isActive ? 700 : 500,
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <span>{draft.label || `Sale ${idx + 1}`}</span>
                    <span style={{
                      padding: '1px 6px',
                      borderRadius: 0,
                      fontSize: 10,
                      fontWeight: 700,
                      background: isActive ? '#4f46e5' : '#e2e8f0',
                      color: isActive ? '#ffffff' : '#475569',
                    }}>
                      {draftItemCount}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleCloseDraft(draft.id, e)}
                      title={drafts.length > 1 ? "Close and discard this sale" : "Clear this sale"}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: isActive ? '#6366f1' : '#94a3b8',
                        cursor: 'pointer',
                        padding: '0 2px',
                        fontSize: 12,
                        lineHeight: 1,
                        marginLeft: 2,
                      }}
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Customer Card */}
          <div className="pos-customer-card" data-testid="pos-customer-card" style={posS.cartPanel}>
            <div className="pos-customer-card-header" style={posS.cartHeader}>
              <div>
                <span className="pos-customer-card-title" style={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>Customer</span>
                <span className="pos-customer-card-subtitle" style={{ marginLeft: 6, fontSize: 11, color: '#94a3b8', fontWeight: 400 }}>Optional ({activeDraft.label})</span>
              </div>
            </div>
            <div className="pos-customer-card-body" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { value: 'walk_in', label: 'Walk-in Customer' },
                { value: 'existing', label: 'Existing Customer' },
                { value: 'new', label: 'New Customer' },
              ].map(type => (
                <label
                  key={type.value}
                  className={`pos-customer-option${customerType === type.value ? ' is-selected' : ''}`}
                  data-testid={`pos-customer-option-${type.value}`}
                  style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 12px', borderRadius: 0, cursor: 'pointer',
                  border: `1.5px solid ${customerType === type.value ? '#4f46e5' : '#e2e8f0'}`,
                  background: customerType === type.value ? '#f5f3ff' : '#fff',
                  transition: 'all 0.15s',
                }}>
                  <input type="radio" name={`customerType-${activeDraft.id}`} value={type.value}
                    checked={customerType === type.value}
                    onChange={() => { setCustomerType(type.value); setSelectedCustomerId(''); setCustomerSearch(''); setNewCustomer({ name: '', phone: '', email: '' }); }}
                    style={{ accentColor: '#4f46e5', width: 15, height: 15 }} />
                  <span className="pos-customer-option-label" style={{ fontWeight: 600, fontSize: 13, color: '#0f172a' }}>{type.label}</span>
                </label>
              ))}

              {customerType === 'existing' && (
                <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <input style={posS.searchInput} placeholder="Search by name or phone…"
                    value={customerSearch} onChange={e => setCustomerSearch(e.target.value)} />
                  <select style={posS.select} value={selectedCustomerId} onChange={e => setSelectedCustomerId(e.target.value)}>
                    <option value="">— Select customer —</option>
                    {(customers || []).filter(c => c.status === 'active' && (!customerSearch || c.name.toLowerCase().includes(customerSearch.toLowerCase()) || (c.phone || '').includes(customerSearch)))
                      .map(c => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}
                  </select>
                </div>
              )}

              {customerType === 'new' && (
                <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <input style={posS.searchInput} placeholder="Full name *" value={newCustomer.name} onChange={e => setNewCustomer(p => ({ ...p, name: e.target.value }))} />
                  <input style={posS.searchInput} placeholder="Phone" value={newCustomer.phone} onChange={e => setNewCustomer(p => ({ ...p, phone: e.target.value }))} />
                  <input style={posS.searchInput} placeholder="Email" type="email" value={newCustomer.email} onChange={e => setNewCustomer(p => ({ ...p, email: e.target.value }))} />
                </div>
              )}
            </div>
          </div>

          {/* Cart Card */}
          <div className="pos-cart-card" data-testid="pos-cart-card" style={posS.cartPanel}>
            <div className="pos-cart-header" style={posS.cartHeader}>
              <span className="pos-cart-title" data-testid="pos-cart-title" style={{ fontWeight: 700, fontSize: 14, color: '#0B1F3A' }}>
                Cart: {activeDraft.label} {cart.length > 0 && <span style={{ marginLeft: 6, padding: '1px 8px', borderRadius: 20, background: '#ede9fe', color: '#4f46e5', fontSize: 12 }}>{cart.length}</span>}
              </span>
              {cart.length > 0 && <button style={posS.clearBtn} onClick={() => setCart([])}>Clear all</button>}
            </div>

            {cart.length === 0 ? (
              <div style={posS.emptyCart}>
                <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
                    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                  </svg>
                </div>
                <div style={{ fontSize: 13, color: '#94a3b8', fontWeight: 500 }}>Select products to add to {activeDraft.label}</div>
              </div>
            ) : (
              <div style={posS.cartItems}>
                {cart.map(item => (
                  <div key={item.product_id} style={posS.cartItem}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={posS.cartItemName}>{item.name}</div>
                      <CartPriceInput
                        item={item}
                        updatePrice={updatePrice}
                        resetPrice={resetPrice}
                        onBlurPrice={handlePriceBlur}
                      />
                      {item.maxStock !== undefined && item.maxStock !== null && item.quantity > item.maxStock && (
                        <div style={{ fontSize: 11, color: '#dc2626', marginTop: 2, fontWeight: 500 }}>
                          Only {item.maxStock} available in stock
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <button
                        type="button"
                        style={{
                          ...posS.qtyBtn,
                          opacity: (item.quantity <= 1) ? 0.4 : 1,
                          cursor: (item.quantity <= 1) ? 'not-allowed' : 'pointer',
                        }}
                        disabled={item.quantity <= 1}
                        onClick={() => {
                          const current = parseInt(item.quantity, 10) || 1;
                          if (current > 1) {
                            updateQty(item.product_id, current - 1);
                          }
                        }}
                        title="Decrease quantity"
                      >
                        −
                      </button>
                      <CartQtyInput
                        item={item}
                        updateQty={updateQty}
                        onBlurQty={handleQtyBlur}
                      />
                      <button
                        type="button"
                        style={{
                          ...posS.qtyBtn,
                          opacity: (item.maxStock !== undefined && item.quantity >= item.maxStock) ? 0.4 : 1,
                          cursor: (item.maxStock !== undefined && item.quantity >= item.maxStock) ? 'not-allowed' : 'pointer',
                        }}
                        disabled={item.maxStock !== undefined && item.quantity >= item.maxStock}
                        onClick={() => {
                          const current = parseInt(item.quantity, 10) || 0;
                          const max = item.maxStock ?? 999999;
                          if (current < max) {
                            updateQty(item.product_id, current + 1);
                          }
                        }}
                        title={item.maxStock !== undefined && item.quantity >= item.maxStock ? `Maximum stock reached (${item.maxStock})` : 'Increase quantity'}
                      >
                        +
                      </button>
                      <button
                        type="button"
                        style={posS.removeBtn}
                        onClick={() => removeFromCart(item.product_id)}
                        title="Remove from cart"
                      >
                        ✕
                      </button>
                    </div>
                    <div style={{
                      ...posS.cartItemSubtotal,
                      color: (isPriceInvalid(item) || isQtyInvalid(item)) ? '#ef4444' : '#0f172a',
                    }}>
                      {(isPriceInvalid(item) || isQtyInvalid(item)) ? 'UGX —' : `UGX ${Number(item.subtotal || 0).toLocaleString()}`}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pos-cart-footer" style={posS.cartFooter}>
              {/* Subtotal row */}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#0B1F3A', marginBottom: 8 }}>
                <span className="pos-cart-navy-text" data-testid="pos-cart-subtotal-label" style={{ color: '#0B1F3A', fontWeight: 600 }}>Subtotal:</span>
                <span className="pos-cart-navy-text" style={{ fontWeight: 700, color: '#0B1F3A' }}>UGX {cartSubtotal.toLocaleString()}</span>
              </div>

              {/* Discount */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span className="pos-cart-navy-text" data-testid="pos-cart-discount-label" style={{ fontSize: 13, color: '#0B1F3A', fontWeight: 600 }}>Discount:</span>
                <input
                  style={posS.discountInput}
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={discountValue}
                  onChange={e => setDiscountValue(formatCurrencyInput(e.target.value))}
                />
              </div>

              {/* Tax */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span className="pos-cart-navy-text" data-testid="pos-cart-tax-label" style={{ fontSize: 13, color: '#0B1F3A', fontWeight: 600 }}>Tax:</span>
                <input
                  style={posS.discountInput}
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={taxValue}
                  onChange={e => setTaxValue(formatCurrencyInput(e.target.value))}
                />
              </div>

              {/* Total row */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12, paddingTop: 10, borderTop: '1px dashed #e2e8f0' }}>
                {discountAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#dc2626' }}>
                    <span>Discount applied</span>
                    <span>− UGX {discountAmount.toLocaleString()}</span>
                  </div>
                )}
                {taxAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#16a34a' }}>
                    <span>Tax</span>
                    <span>+ UGX {taxAmount.toLocaleString()}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                  <span className="pos-cart-navy-text" data-testid="pos-cart-total-label" style={{ fontWeight: 700, fontSize: 18, color: '#0B1F3A' }}>Total</span>
                  <span className="pos-cart-navy-text" style={{ fontWeight: 700, fontSize: 20, color: '#0B1F3A' }}>UGX {cartTotal.toLocaleString()}</span>
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                <label className="pos-cart-navy-text" data-testid="pos-cart-payment-label" style={{ ...posS.label, color: '#0B1F3A' }}>Payment Method</label>
                <div
                  role="radiogroup"
                  aria-label="Payment Method"
                  data-testid="pos-payment-method"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 8,
                  }}
                >
                  {PAYMENT_METHODS.map((pm) => {
                    const isSelected = paymentMethod === pm.value;
                    return (
                      <button
                        key={pm.value}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        className={`pos-payment-option${isSelected ? ' is-selected' : ''}`}
                        data-testid={`pos-payment-method-${pm.value}`}
                        onClick={() => {
                          setPaymentMethod(pm.value);
                          setAmountPaid('');
                          setCashNote('');
                        }}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          gap: 6,
                          padding: '10px 11px',
                          borderRadius: 0,
                          border: isSelected ? `1.5px solid ${pm.accent}` : '1.5px solid #e2e8f0',
                          borderLeft: isSelected ? `3px solid ${pm.accent}` : '1.5px solid #e2e8f0',
                          background: isSelected ? pm.bgTint : '#ffffff',
                          boxShadow: isSelected ? '0 2px 6px rgba(15, 23, 42, 0.06)' : 'none',
                          cursor: 'pointer',
                          textAlign: 'left',
                          fontFamily: 'inherit',
                          transition: 'all 0.15s ease',
                          position: 'relative',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                          <span
                            style={{
                              width: 26,
                              height: 26,
                              borderRadius: 0,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: isSelected ? pm.iconBg : '#f8fafc',
                              color: isSelected ? pm.accent : '#64748b',
                              border: `1px solid ${isSelected ? pm.accent + '44' : '#e2e8f0'}`,
                            }}
                          >
                            {pm.renderIcon()}
                          </span>
                          {isSelected && (
                            <span
                              aria-hidden="true"
                              style={{
                                fontSize: 11,
                                fontWeight: 800,
                                color: pm.accent,
                                lineHeight: 1,
                              }}
                            >
                              ✓
                            </span>
                          )}
                        </div>
                        <div style={{ minWidth: 0, width: '100%' }}>
                          <div style={{ fontSize: 12.5, fontWeight: 700, color: isSelected ? '#0f172a' : '#334155', lineHeight: 1.2 }}>
                            {pm.label}
                          </div>
                          <div style={{ fontSize: 10.5, fontWeight: 500, color: '#64748b', marginTop: 2, lineHeight: 1.2 }}>
                            {pm.hint}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cash payment panel */}
              {paymentMethod === 'cash' && (
                <div className="pos-cash-panel" data-testid="pos-cash-panel" style={{ background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: 0, padding: '14px 16px', marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="pos-cash-heading" data-testid="pos-cash-heading" style={{ fontWeight: 700, fontSize: 14, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                    💵 Payment (Cash)
                  </div>

                  {/* Amount Paid */}
                  <div>
                    <label className="pos-cash-amount-label" data-testid="pos-cash-amount-label" style={{ fontSize: 12, color: '#475569', fontWeight: 600, display: 'block', marginBottom: 4 }}>Amount Paid</label>
                    <input
                      style={{ ...posS.searchInput, textAlign: 'right', fontWeight: 700, fontSize: 16 }}
                      type="text"
                      inputMode="decimal"
                      placeholder="0"
                      value={amountPaid}
                      onChange={e => setAmountPaid(formatCurrencyInput(e.target.value))}
                    />
                  </div>

                  {/* Exact Amount shortcut */}
                  <button
                    style={{
                      width: '100%', padding: '10px', borderRadius: 0, border: '1.5px solid #bfdbfe',
                      background: '#eff6ff', color: '#1d4ed8', fontWeight: 600, fontSize: 13,
                      cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    }}
                    onClick={() => setAmountPaid(formatCurrencyInput(cartTotal.toString()))}
                  >
                    ≡ Exact Amount
                  </button>

                  {/* Change */}
                  <div style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    background: '#f0fdf4', border: '1.5px solid #bbf7d0', borderRadius: 0, padding: '10px 14px',
                  }}>
                    <span className="pos-cart-navy-text" style={{ fontWeight: 700, fontSize: 14, color: '#0B1F3A' }}>Change:</span>
                    <span style={{ fontWeight: 700, fontSize: 16, color: parseCurrency(amountPaid) < cartTotal ? '#dc2626' : '#16a34a' }}>
                      UGX {changeAmount.toLocaleString()}
                    </span>
                  </div>

                  {/* Underpayment warning */}
                  {amountPaid !== '' && parseCurrency(amountPaid) < cartTotal && (
                    <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 600 }}>
                      ⚠️ Amount paid is less than total by UGX {(cartTotal - parseCurrency(amountPaid)).toLocaleString()}
                    </div>
                  )}
                </div>
              )}

              {/* Notes (Optional) */}
              <div style={{ marginBottom: 12 }}>
                <label className="pos-cart-navy-text" data-testid="pos-cart-notes-label" style={{ fontSize: 12, color: '#0B1F3A', fontWeight: 600, display: 'block', marginBottom: 4 }}>Notes (Optional)</label>
                <textarea
                  style={{ ...posS.searchInput, resize: 'vertical', minHeight: paymentMethod === 'cash' ? 64 : 60, fontFamily: 'inherit' }}
                  placeholder={paymentMethod === 'cash' ? 'Add any notes for this sale…' : 'Add reference or transaction notes…'}
                  value={cashNote}
                  onChange={e => setCashNote(e.target.value)}
                />
              </div>

              {saleError && (
                <div style={{ padding: '8px 12px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#b91c1c', fontSize: 13, marginBottom: 12 }}>
                  {saleError}
                </div>
              )}

              {/* ── Dual Checkout Action Buttons ── */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {/* Button 1: Complete Current Sale */}
                <button
                  type="button"
                  onClick={handleCheckoutSingle}
                  disabled={cart.length === 0 || submitting || !canSell || hasInvalidPrice}
                  style={{
                    width: '100%', padding: '13px', borderRadius: 0, border: 'none',
                    background: (cart.length === 0 || !canSell || hasInvalidPrice) ? '#e2e8f0' : '#be123c',
                    color: (cart.length === 0 || !canSell || hasInvalidPrice) ? '#94a3b8' : '#fff',
                    fontSize: 14, fontWeight: 700, cursor: (cart.length === 0 || !canSell || hasInvalidPrice) ? 'not-allowed' : 'pointer',
                    transition: 'background 0.15s', letterSpacing: '0.02em',
                  }}
                  onMouseEnter={e => { if (cart.length > 0 && !submitting && canSell && !hasInvalidPrice) e.currentTarget.style.background = '#881337'; }}
                  onMouseLeave={e => { if (cart.length > 0 && !submitting && canSell && !hasInvalidPrice) e.currentTarget.style.background = '#be123c'; }}
                >
                  {!canSell
                    ? 'No permission to sell'
                    : hasInvalidPrice
                      ? 'Fix invalid item price'
                      : submitting
                        ? 'Processing…'
                        : drafts.length > 1
                          ? `Complete Current Sale (${activeDraft.label})`
                          : 'Complete Sale'}
                </button>

                {/* Button 2: Complete All Sales (Batch) - shown when multiple drafts exist */}
                {drafts.length > 1 && (
                  <button
                    type="button"
                    onClick={handleCheckoutBatch}
                    disabled={validDrafts.length === 0 || submitting || !canSell}
                    style={{
                      width: '100%', padding: '13px', borderRadius: 0, border: 'none',
                      background: (validDrafts.length === 0 || submitting || !canSell) ? '#e2e8f0' : '#4f46e5',
                      color: (validDrafts.length === 0 || submitting || !canSell) ? '#94a3b8' : '#fff',
                      fontSize: 14, fontWeight: 700, cursor: (validDrafts.length === 0 || submitting || !canSell) ? 'not-allowed' : 'pointer',
                      transition: 'background 0.15s', letterSpacing: '0.02em',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    }}
                    onMouseEnter={e => { if (validDrafts.length > 0 && !submitting && canSell) e.currentTarget.style.background = '#4338ca'; }}
                    onMouseLeave={e => { if (validDrafts.length > 0 && !submitting && canSell) e.currentTarget.style.background = '#4f46e5'; }}
                  >
                    <span>⚡ Complete All Sales ({validDrafts.length} in 1 Batch)</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Hidden container for printing all batch receipts ── */}
      {viewingBatchSales && viewingBatchSales.length > 0 && (
        <div style={{ display: 'none' }}>
          <div id="batch-all-receipts-container">
            {viewingBatchSales.map((sale, idx) => (
              <div key={sale.id || idx} className="batch-receipt-page">
                <SaleReceipt sale={sale} user={user} elementId={`batch-receipt-item-${idx}`} colorTheme={receiptThemeOverride || user?.tenant?.receipt_color} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Receipt Modal (Single & Batch Carousel) ── */}
      {currentModalSale && (
        <Modal
          isOpen={true}
          onClose={() => setViewingBatchSales(null)}
          title=""
          size="md"
          footer={(() => {
            const activeReceiptTheme = getReceiptTheme(receiptThemeOverride || user?.tenant?.receipt_color || 'rose');
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
                {/* Stepper controls if multiple receipts exist */}
                {viewingBatchSales.length > 1 && (
                  <div
                    className="receipt-batch-stepper"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: '#f8fafc',
                      padding: '8px 12px',
                      borderRadius: 0,
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setBatchReceiptIndex(prev => Math.max(0, prev - 1))}
                      disabled={batchReceiptIndex === 0}
                      style={{
                        padding: '5px 12px', borderRadius: 0, border: '1px solid #cbd5e1',
                        background: batchReceiptIndex === 0 ? '#f1f5f9' : '#ffffff',
                        color: batchReceiptIndex === 0 ? '#94a3b8' : '#0f172a',
                        fontSize: 12, fontWeight: 600, cursor: batchReceiptIndex === 0 ? 'not-allowed' : 'pointer',
                        display: 'inline-flex', alignItems: 'center', gap: 6
                      }}
                    >
                      <i className="fa-solid fa-arrow-left" aria-hidden="true" />
                      <span>Previous</span>
                    </button>

                    <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                      Receipt {batchReceiptIndex + 1} of {viewingBatchSales.length}
                      <span style={{ fontSize: 12, fontWeight: 500, color: '#64748b', marginLeft: 6 }}>
                        (Sale #{currentModalSale.id})
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setBatchReceiptIndex(prev => Math.min(viewingBatchSales.length - 1, prev + 1))}
                      disabled={batchReceiptIndex === viewingBatchSales.length - 1}
                      style={{
                        padding: '5px 12px', borderRadius: 0, border: '1px solid #cbd5e1',
                        background: batchReceiptIndex === viewingBatchSales.length - 1 ? '#f1f5f9' : '#ffffff',
                        color: batchReceiptIndex === viewingBatchSales.length - 1 ? '#94a3b8' : '#0f172a',
                        fontSize: 12, fontWeight: 600, cursor: batchReceiptIndex === viewingBatchSales.length - 1 ? 'not-allowed' : 'pointer',
                        display: 'inline-flex', alignItems: 'center', gap: 6
                      }}
                    >
                      <span>Next</span>
                      <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {/* Action buttons */}
                <div
                  className="receipt-modal-footer-row"
                  style={{ display: 'flex', gap: 10, width: '100%', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <i className="fa-solid fa-circle-check" aria-hidden="true" style={{ fontSize: 18, color: activeReceiptTheme.primary }} />
                    <span style={{ fontSize: 14, fontWeight: 700, color: activeReceiptTheme.primary }}>
                      {viewingBatchSales.length > 1
                        ? `Batch of ${viewingBatchSales.length} Sales Completed!`
                        : 'Sale Completed Successfully!'}
                    </span>
                  </div>

                  <div className="receipt-modal-actions" style={{ display: 'flex', gap: 10 }}>
                    <Button
                      data-testid="receipt-close-btn"
                      variant="secondary"
                      style={{ borderRadius: 0 }}
                      onClick={() => setViewingBatchSales(null)}
                    >
                      Close
                    </Button>

                    {/* Print Active Receipt */}
                    <Button
                      data-testid="receipt-print-btn"
                      variant="success"
                      style={{ background: activeReceiptTheme.primary, borderColor: activeReceiptTheme.primary, borderRadius: 0 }}
                      onMouseEnter={e => e.currentTarget.style.background = activeReceiptTheme.dark}
                      onMouseLeave={e => e.currentTarget.style.background = activeReceiptTheme.primary}
                      onClick={() => {
                        const src = document.getElementById('pos-receipt-content');
                        if (!src) {
                          alert('Receipt content not found. Please try again.');
                          return;
                        }
                        const win = window.open('', '_blank', 'width=800,height=900');
                        if (!win) {
                          alert('Pop-up blocked. Please allow pop-ups for this site.');
                          return;
                        }
                        win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8"/>
  <title>Receipt - ${currentModalSale?.id || 'RECEIPT'}</title>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; border-radius: 0 !important; }
    body { 
      font-family: 'Inter', 'Segoe UI', Arial, sans-serif; 
      background: #fff; 
      color: #000; 
      padding: 32px; 
      font-size: 14px; 
      max-width: 800px;
      margin: 0 auto;
    }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 8px 10px; }
    img { max-width: 100%; height: auto; }
    
    @media print {
      body { padding: 20px; }
      button { display: none !important; }
      @page { 
        margin: 0.5in;
        size: A4;
      }
    }
    @media screen {
      body {
        box-shadow: 0 0 20px rgba(0,0,0,0.1);
        margin: 20px auto;
      }
    }
  </style>
</head>
<body>${src.innerHTML}</body>
</html>`);
                        win.document.close();
                        win.addEventListener('load', () => {
                          setTimeout(() => {
                            win.focus();
                            win.print();
                          }, 500);
                        });
                      }}
                    >
                      <i className="fa-solid fa-print" aria-hidden="true" />
                      <span>{viewingBatchSales.length > 1 ? `Print This (#${currentModalSale.id})` : 'Print / Save PDF'}</span>
                    </Button>

                    {/* Print All Receipts (when batch > 1) */}
                    {viewingBatchSales.length > 1 && (
                      <Button
                        variant="primary"
                        style={{ background: '#4f46e5', borderColor: '#4f46e5', borderRadius: 0 }}
                        onMouseEnter={e => e.currentTarget.style.background = '#4338ca'}
                        onMouseLeave={e => e.currentTarget.style.background = '#4f46e5'}
                        onClick={() => printBatchReceipts(viewingBatchSales)}
                      >
                        <i className="fa-solid fa-copy" aria-hidden="true" />
                        <span>Print All ({viewingBatchSales.length})</span>
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        >
          {/* Quick theme selector square swatch bar */}
          <div
            data-testid="receipt-color-bar"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, padding: '8px 12px', background: '#f8fafc', borderRadius: 0, border: '1px solid #e2e8f0' }}
          >
            <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i className="fa-solid fa-palette" aria-hidden="true" />
              <span>Receipt Color:</span>
            </span>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {THEME_OPTIONS.map(t => {
                const isSelected = (receiptThemeOverride || user?.tenant?.receipt_color || 'rose') === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`receipt-color-swatch-${t.id}`}
                    aria-label={`Receipt color ${t.name}`}
                    onClick={() => setReceiptThemeOverride(t.id)}
                    title={t.name}
                    style={{
                      width: 22,
                      height: 22,
                      padding: 0,
                      borderRadius: 0,
                      background: t.primary,
                      border: isSelected ? '2px solid #0f172a' : '2px solid transparent',
                      cursor: 'pointer',
                      transform: isSelected ? 'scale(1.15)' : 'scale(1)',
                      boxShadow: isSelected ? '0 0 0 2px #ffffff' : 'none',
                      transition: 'all 0.12s'
                    }}
                  />
                );
              })}
            </div>
          </div>
          <SaleReceipt sale={currentModalSale} user={user} elementId="pos-receipt-content" colorTheme={receiptThemeOverride || user?.tenant?.receipt_color} />
        </Modal>
      )}
    </div>
  );
}

export default POSTab;
export { POSTab };
