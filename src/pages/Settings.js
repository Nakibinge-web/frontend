import React, { useState, useEffect, useCallback, useRef } from 'react';
import Button from '../components/ui/Button';
import ModuleGuideButtons from '../components/ui/ModuleGuideButtons';
import {
  THEME_CHANGE_EVENT,
  getStoredThemeMode,
  toggleThemeMode,
} from '../utils/themeMode';
import NexumPayCheckoutModal, { NEXUMPAY_PLANS, formatUgx } from '../components/marketing/NexumPayCheckoutModal';
import { API_URL as API } from '../config/api';
import {
  computeExtendedSubscriptionExpiry,
  getPlanDisplayName,
  getPlanEntitlements,
  getRemainingSubscriptionDays,
  hasDeveloperRole,
  isModuleIncludedInPlan,
  isTenantSubscriptionExpired,
  normalizePlanKey,
} from '../utils/subscription';
import { getReceiptTheme, THEME_OPTIONS } from '../styles/receiptThemes.js';
import { DEFAULT_APP_LOGO, getAppLogoUrl, getDocumentLogoUrl, getDocumentSignatureUrl } from '../utils/branding';
import { formatDateTime } from '../utils/dateFormat';

const SYSTEM_MODULES = [
  {
    id: 'pos',
    name: 'Point of Sale (POS)',
    icon: '🖥️',
    category: 'Sales & Checkout',
    description: 'Rapid barcode & manual checkout register with instant item lookup, multi-pay methods, and receipt printing.'
  },
  {
    id: 'products',
    name: 'Products & Inventory',
    icon: '📦',
    category: 'Inventory',
    description: 'Item catalog, unit pricing, cost tracking, SKU/barcode lookup, and low-stock alert thresholds.'
  },
  {
    id: 'categories',
    name: 'Product Categories',
    icon: '🏷️',
    category: 'Inventory',
    description: 'Group and classify store merchandise into structured categories for streamlined management and sales.'
  },
  {
    id: 'suppliers',
    name: 'Suppliers Directory',
    icon: '🏭',
    category: 'Procurement',
    description: 'Manage vendor details, company contacts, procurement history, and restock order relationships.'
  },
  {
    id: 'customers',
    name: 'Customers',
    icon: '👥',
    category: 'Relations',
    description: 'Customer contact directory, purchase tracking, outstanding account credit balances, and transaction logs.'
  },
  {
    id: 'sales',
    name: 'Sales Logs & History',
    icon: '💰',
    category: 'Sales & Customers',
    description: 'Comprehensive historical audit of all sales, payments received, cashier stamps, and order breakdown.'
  },
  {
    id: 'invoices',
    name: 'Invoices & Billing',
    icon: '📄',
    category: 'Finance & Invoicing',
    description: 'Generate proforma and official tax invoices with digital signature embeds, PDF export, and remittance info.'
  },
  {
    id: 'quotations',
    name: 'Quotations & Estimates',
    icon: '📋',
    category: 'Finance & Invoicing',
    description: 'Create and manage formal price quotes and convert approved quotations directly into invoices.'
  },
  {
    id: 'purchases',
    name: 'Purchases & Restocking',
    icon: '🛒',
    category: 'Procurement',
    description: 'Record incoming supplier shipments and purchases with automated stock level and cost rebalancing.'
  },
  {
    id: 'stock-movements',
    name: 'Stock Movements & Audits',
    icon: '🔄',
    category: 'Inventory Auditing',
    description: 'Track manual stock adjustments, transfers, restocks, damage write-offs, and shrinkage reasons.'
  },
  {
    id: 'reports',
    name: 'Reports & Analytics',
    icon: '📈',
    category: 'Business Intelligence',
    description: 'Revenue trends, profit & loss analysis, sales by category, top products, and inventory valuation.'
  },
  {
    id: 'ai',
    name: 'AI Business Assistant',
    icon: '🤖',
    category: 'Smart Intelligence',
    description: 'Intelligent AI copilot for immediate operational answers, sales trend analysis, and inventory recommendations.'
  },
];

const FEEDBACK_CATEGORIES = [
  { value: 'general', label: 'General Experience' },
  { value: 'feature_request', label: 'Feature Request' },
  { value: 'usability', label: 'Usability & Design' },
  { value: 'performance', label: 'Speed & Performance' },
  { value: 'bug_report', label: 'Bug Report' },
  { value: 'support', label: 'Customer Support' },
];

const FEEDBACK_RATING_LABELS = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

export default function Settings({
  user,
  token,
  toast,
  onBusinessInfoUpdate,
  initialTab = 'hub',
  onTabChange,
  resetKey = 0,
  isOwner = true,
  subscriptionExpired = false,
}) {
  const [businessInfo, setBusinessInfo] = useState({
    name: '',
    email: '',
    phone: '',
    contacts: [],
    address: '',
    subscription_plan: normalizePlanKey(user?.tenant?.subscription_plan) || 'free',
    subscription_status: user?.tenant?.subscription_status || 'trial',
    subscription_expires_at: user?.tenant?.subscription_expires_at || null,
    remaining_subscription_days: user?.tenant?.remaining_subscription_days ?? null,
    is_subscription_expired: Boolean(user?.tenant?.is_subscription_expired),
    tagline: '',
    tin: '',
    website: '',
    bank_name: '',
    account_name: '',
    account_number: '',
    mobile_money_number: '',
    mobile_money_name: '',
    payment_terms: '',
    invoice_notes: '',
    logo_url: '',
    logo_path: '',
    signature_url: '',
    signature_path: '',
    enabled_modules: {},
    receipt_color: 'rose'
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [billingCycle, setBillingCycle] = useState('monthly');
  const [activeTab, setActiveTab] = useState(initialTab || 'hub'); // 'hub' | 'branding' | 'contacts' | 'invoicing' | 'subscription' | 'modules' | 'feedback'
  const [sigMode, setSigMode] = useState('upload'); // 'upload' | 'draw'
  const [togglingModules, setTogglingModules] = useState({});
  const [selectedModules, setSelectedModules] = useState([]);
  const [bulkUpdatingModules, setBulkUpdatingModules] = useState(false);
  const latestModulesRef = useRef({});
  const moduleRequestSeqRef = useRef(0);
  const [logoError, setLogoError] = useState('');
  const [signatureError, setSignatureError] = useState('');

  // Owner application feedback submission state (write-only for tenants; reviewed in Developer Portal)
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackHoverRating, setFeedbackHoverRating] = useState(0);
  const [feedbackCategory, setFeedbackCategory] = useState('general');
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackFormError, setFeedbackFormError] = useState('');
  const [feedbackSubmittedNotice, setFeedbackSubmittedNotice] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    contacts: [],
    address: '',
    tagline: '',
    tin: '',
    website: '',
    bank_name: '',
    account_name: '',
    account_number: '',
    mobile_money_number: '',
    mobile_money_name: '',
    payment_terms: '',
    invoice_notes: '',
    logo_url: '',
    logo: null,
    remove_logo: false,
    signature_url: '',
    signature: null,
    remove_signature: false,
    enabled_modules: {},
    receipt_color: 'rose'
  });

  // Keep active tab in sync if initialTab or resetKey changes (e.g. re-clicking System Settings in sidebar)
  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
      if (initialTab === 'hub') {
        setIsEditing(false);
      }
    }
  }, [initialTab, resetKey]);

  const handleTabClick = (tab) => {
    setActiveTab(tab);
    if (tab === 'hub' || tab === 'modules' || tab === 'subscription' || tab === 'feedback') {
      setIsEditing(false);
    }
    if (onTabChange) onTabChange(tab);
  };

  // Canvas ref for signature pad
  const canvasRef = useRef(null);
  const isDrawing = useRef(false);
  const lastPos = useRef({ x: 0, y: 0 });
  const [hasDrawn, setHasDrawn] = useState(false);
  const [themeMode, setThemeMode] = useState(() => getStoredThemeMode());

  useEffect(() => {
    const syncTheme = (e) => {
      if (e?.detail?.theme) {
        setThemeMode(e.detail.theme);
      } else {
        setThemeMode(getStoredThemeMode());
      }
    };
    window.addEventListener(THEME_CHANGE_EVENT, syncTheme);
    window.addEventListener('storage', syncTheme);
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, syncTheme);
      window.removeEventListener('storage', syncTheme);
    };
  }, []);

  const handleToggleThemeMode = () => {
    const next = toggleThemeMode();
    setThemeMode(next);
    if (toast && typeof toast.info === 'function') {
      toast.info(
        next === 'dark' ? 'Dark Mode Enabled' : 'Light Mode Enabled',
        next === 'dark'
          ? 'Switched workspace appearance to dark mode.'
          : 'Switched workspace appearance to light mode.'
      );
    }
  };

  const isDarkMode = themeMode === 'dark';

  const fallbackEnabledModules = user?.tenant?.enabled_modules;

  const fetchBusinessInfo = useCallback(async () => {
    try {
      setLoading(true);
      const tenantId = user?.tenant_id;
      const response = await fetch(`${API}/settings/business?tenant_id=${tenantId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });

      const result = await response.json();

      if (result.success) {
        const data = {
          ...result.data,
          contacts: Array.isArray(result.data.contacts) ? result.data.contacts : [],
          tagline: result.data.tagline || '',
          tin: result.data.tin || '',
          website: result.data.website || '',
          bank_name: result.data.bank_name || '',
          account_name: result.data.account_name || '',
          account_number: result.data.account_number || '',
          mobile_money_number: result.data.mobile_money_number || '',
          mobile_money_name: result.data.mobile_money_name || '',
          payment_terms: result.data.payment_terms || '',
          invoice_notes: result.data.invoice_notes || '',
          enabled_modules: result.data.enabled_modules || fallbackEnabledModules || {},
          receipt_color: result.data.receipt_color || 'rose'
        };
        setBusinessInfo(prev => ({
          ...prev,
          ...data,
          subscription_plan: normalizePlanKey(data.subscription_plan) || prev.subscription_plan || 'free',
          subscription_status: data.subscription_status ?? prev.subscription_status,
          subscription_expires_at: data.subscription_expires_at ?? prev.subscription_expires_at,
          remaining_subscription_days: data.remaining_subscription_days ?? prev.remaining_subscription_days,
          is_subscription_expired: data.is_subscription_expired ?? prev.is_subscription_expired,
          ...(data.plan_limits ? { plan_limits: data.plan_limits } : {}),
        }));
        setFormData({
          ...data,
          logo: null,
          remove_logo: false,
          signature: null,
          remove_signature: false,
        });
      } else {
        toast.error('Failed to load', result.message || 'Failed to load business information');
      }
    } catch (error) {
      console.error('Error fetching business info:', error);
      toast.error('Error loading', 'Error loading business information');
    } finally {
      setLoading(false);
    }
  }, [user?.tenant_id, token, toast, fallbackEnabledModules]);

  useEffect(() => {
    fetchBusinessInfo();
  }, [fetchBusinessInfo]);

  const resetFeedbackForm = () => {
    setFeedbackRating(0);
    setFeedbackHoverRating(0);
    setFeedbackCategory('general');
    setFeedbackComment('');
    setFeedbackFormError('');
  };

  const handleSubmitFeedback = async (e) => {
    e.preventDefault();
    if (!isOwner) return;

    const trimmedComment = feedbackComment.trim();
    if (!feedbackRating || feedbackRating < 1 || feedbackRating > 5) {
      setFeedbackFormError('Please select a star rating from 1 to 5.');
      return;
    }
    if (trimmedComment.length < 3) {
      setFeedbackFormError('Please enter a comment of at least 3 characters.');
      return;
    }

    setFeedbackFormError('');
    setFeedbackSubmittedNotice('');
    setFeedbackSubmitting(true);

    try {
      const response = await fetch(`${API}/settings/feedback`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          rating: feedbackRating,
          category: feedbackCategory || 'general',
          comment: trimmedComment,
        }),
      });

      const result = await response.json();

      if (response.ok && result?.success) {
        resetFeedbackForm();
        setFeedbackSubmittedNotice(
          result?.message || 'Thank you! Your feedback has been sent to our team for review.'
        );
        toast?.success?.('Feedback Sent', 'Thank you for rating Catalog Plus and sharing your comments.');
      } else {
        const errMsg = result?.message || 'Could not send your feedback. Please try again.';
        setFeedbackFormError(errMsg);
        toast?.error?.('Submission Failed', errMsg);
      }
    } catch (error) {
      console.error('Error submitting feedback:', error);
      const errMsg = 'Network error while sending feedback. Please try again.';
      setFeedbackFormError(errMsg);
      toast?.error?.('Submission Failed', errMsg);
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // ── LOGO UPLOAD & REMOVE (2MB Max) ──
  const MAX_LOGO_BYTES = 2 * 1024 * 1024;
  const MAX_SIGNATURE_BYTES = 2 * 1024 * 1024;
  const CLIENT_OPTIMIZE_THRESHOLD_BYTES = 250 * 1024;

  const optimizeRasterDataUrl = (dataUrl, mimeType, maxDimension = 800) => new Promise((resolve) => {
    if (
      typeof dataUrl !== 'string' ||
      !dataUrl.startsWith('data:image/') ||
      mimeType === 'image/svg+xml' ||
      typeof Image === 'undefined' ||
      typeof document === 'undefined'
    ) {
      resolve(dataUrl);
      return;
    }

    let settled = false;
    const finish = (value) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };

    const timer = setTimeout(() => finish(dataUrl), 2500);

    try {
      const img = new Image();
      img.onload = () => {
        clearTimeout(timer);
        try {
          const w = img.naturalWidth || img.width || 0;
          const h = img.naturalHeight || img.height || 0;
          if (!w || !h) {
            finish(dataUrl);
            return;
          }
          const scale = Math.min(1, maxDimension / Math.max(w, h));
          const targetW = Math.max(1, Math.round(w * scale));
          const targetH = Math.max(1, Math.round(h * scale));
          const offscreen = document.createElement('canvas');
          offscreen.width = targetW;
          offscreen.height = targetH;
          const ctx = offscreen.getContext('2d');
          if (!ctx) {
            finish(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const outMime = mimeType === 'image/jpeg' || mimeType === 'image/jpg'
            ? 'image/jpeg'
            : mimeType === 'image/webp'
              ? 'image/webp'
              : 'image/png';
          const optimized = outMime === 'image/png'
            ? offscreen.toDataURL('image/png')
            : offscreen.toDataURL(outMime, 0.85);
          finish(optimized && optimized.length < dataUrl.length ? optimized : dataUrl);
        } catch {
          finish(dataUrl);
        }
      };
      img.onerror = () => {
        clearTimeout(timer);
        finish(dataUrl);
      };
      img.src = dataUrl;
    } catch {
      clearTimeout(timer);
      finish(dataUrl);
    }
  });

  const handleLogoChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_LOGO_BYTES) {
      const msg = 'Logo image must not exceed 2MB. Please choose a smaller file.';
      setLogoError(msg);
      toast?.error('Logo too large', msg);
      return;
    }

    setLogoError('');
    const reader = new FileReader();
    reader.onload = async () => {
      const rawDataUrl = reader.result;
      const finalDataUrl =
        file.size > CLIENT_OPTIMIZE_THRESHOLD_BYTES && file.type !== 'image/svg+xml'
          ? await optimizeRasterDataUrl(rawDataUrl, file.type)
          : rawDataUrl;

      setFormData(prev => ({
        ...prev,
        logo: finalDataUrl,
        logo_url: finalDataUrl,
        remove_logo: false
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setLogoError('');
    setFormData(prev => ({
      ...prev,
      logo: null,
      logo_url: '',
      remove_logo: true
    }));
  };

  // ── SIGNATURE UPLOAD, DRAW & REMOVE ──
  const handleSignatureFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_SIGNATURE_BYTES) {
      const msg = 'Signature image must not exceed 2MB. Please choose a smaller file.';
      setSignatureError(msg);
      toast?.error('File too large', msg);
      return;
    }

    setSignatureError('');
    const reader = new FileReader();
    reader.onload = async () => {
      const rawDataUrl = reader.result;
      const finalDataUrl =
        file.size > CLIENT_OPTIMIZE_THRESHOLD_BYTES
          ? await optimizeRasterDataUrl(rawDataUrl, file.type)
          : rawDataUrl;

      setFormData(prev => ({
        ...prev,
        signature: finalDataUrl,
        signature_url: finalDataUrl,
        remove_signature: false
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveSignature = () => {
    setSignatureError('');
    setFormData(prev => ({
      ...prev,
      signature: null,
      signature_url: '',
      remove_signature: true
    }));
    clearCanvas();
  };

  // Canvas drawing functions (scaled accurately for mobile/tablet touch viewports)
  const getCanvasPos = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches?.[0] || e.changedTouches?.[0];
    const clientX = touch ? touch.clientX : (e.clientX ?? 0);
    const clientY = touch ? touch.clientY : (e.clientY ?? 0);
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const captureCanvasSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      setFormData(prev => ({
        ...prev,
        signature: dataUrl,
        signature_url: dataUrl,
        remove_signature: false
      }));
      return dataUrl;
    } catch {
      return null;
    }
  };

  const startDrawing = (e) => {
    if (e.cancelable) e.preventDefault();
    const pos = getCanvasPos(e);
    lastPos.current = pos;
    isDrawing.current = true;

    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 1.25, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        setHasDrawn(true);
      }
    }
  };

  const draw = (e) => {
    if (!isDrawing.current) return;
    if (e.cancelable) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getCanvasPos(e);

    ctx.beginPath();
    ctx.moveTo(lastPos.current.x, lastPos.current.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    lastPos.current = pos;
    setHasDrawn(true);
  };

  const stopDrawing = () => {
    if (isDrawing.current) {
      isDrawing.current = false;
      // Auto-capture drawn strokes immediately so saving works even without clicking "Apply Signature"
      captureCanvasSignature();
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawn(false);
  };

  const applyDrawnSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) {
      toast?.warning('Empty signature', 'Please draw your signature before applying.');
      return;
    }
    captureCanvasSignature();
    toast?.success('Signature applied', 'Your drawn signature has been captured.');
  };

  // ── MULTI-CONTACT HELPERS ──
  const addContact = () => {
    setFormData(prev => ({
      ...prev,
      contacts: [...prev.contacts, { type: 'mobile', number: '' }]
    }));
  };

  const removeContact = (index) => {
    setFormData(prev => ({
      ...prev,
      contacts: prev.contacts.filter((_, i) => i !== index)
    }));
  };

  const updateContact = (index, field, value) => {
    setFormData(prev => ({
      ...prev,
      contacts: prev.contacts.map((contact, i) => 
        i === index ? { ...contact, [field]: value } : contact
      )
    }));
  };

  const handleSubscriptionSuccess = (tx) => {
    const newPlan = tx?.plan_id || checkoutPlan || businessInfo.subscription_plan || 'business';
    const cycle = tx?.billing_cycle || billingCycle || 'monthly';
    const serverExpiresAt =
      tx?.tenant_subscription?.subscription_expires_at ||
      tx?.resolved_expires_at ||
      null;
    const baseTenant = {
      ...(user?.tenant || {}),
      ...businessInfo,
    };
    const nextExpiresAt = computeExtendedSubscriptionExpiry(
      baseTenant,
      newPlan,
      cycle,
      serverExpiresAt
    );

    const entitlement = getPlanEntitlements({ subscription_plan: newPlan });
    const resolvedModules =
      tx?.tenant_subscription?.enabled_modules ||
      entitlement?.allowedModules ||
      undefined;
    const resolvedLimits =
      tx?.tenant_subscription?.plan_limits ||
      (entitlement
        ? {
            plan_key: entitlement.key,
            plan_name: entitlement.name,
            max_products: entitlement.maxProducts,
            max_users: entitlement.maxUsers,
            allowed_modules: entitlement.allowedModules,
            product_limit_message: entitlement.productLimitMessage,
          }
        : undefined);

    setBusinessInfo((prev) => ({
      ...prev,
      subscription_plan: newPlan,
      subscription_status: 'active',
      subscription_expires_at: nextExpiresAt,
      is_subscription_expired: false,
      ...(resolvedModules ? { enabled_modules: resolvedModules } : {}),
      ...(resolvedLimits ? { plan_limits: resolvedLimits } : {}),
    }));
    setCheckoutPlan(null);
    if (onBusinessInfoUpdate) {
      onBusinessInfoUpdate((prevUser) => {
        const updated = {
          ...prevUser,
          tenant: {
            ...(prevUser?.tenant || {}),
            subscription_plan: newPlan,
            subscription_status: 'active',
            subscription_expires_at: nextExpiresAt,
            is_subscription_expired: false,
            ...(resolvedModules ? { enabled_modules: resolvedModules } : {}),
            ...(resolvedLimits ? { plan_limits: resolvedLimits } : {}),
          },
        };
        try {
          localStorage.setItem('user', JSON.stringify(updated));
        } catch {
          // Ignore storage persistence errors
        }
        try {
          window.dispatchEvent(new CustomEvent('subscription_updated', { detail: updated }));
        } catch {
          // Ignore window event dispatch errors
        }
        return updated;
      });
    }
    if (toast) {
      const updatedDays = getRemainingSubscriptionDays({
        subscription_plan: newPlan,
        subscription_status: 'active',
        subscription_expires_at: nextExpiresAt,
      });
      toast.success(
        'Subscription Active',
        updatedDays > 0
          ? `Your ${newPlan.toUpperCase()} subscription is active with ${updatedDays} days remaining.`
          : `Your ${newPlan.toUpperCase()} subscription is now active via NexumPay!`
      );
    }
  };

  // Keep latestModulesRef aligned with fetched/updated businessInfo.enabled_modules
  useEffect(() => {
    latestModulesRef.current = businessInfo.enabled_modules || {};
  }, [businessInfo.enabled_modules]);

  // ── MODULE MANAGEMENT TOGGLES ──
  const hasDevRole = hasDeveloperRole(user);

  const isModuleIncluded = (modId) => {
    if (hasDevRole) return true;
    return isModuleIncludedInPlan(businessInfo, modId, user);
  };

  const isModuleActive = (modId) => {
    if (!isModuleIncluded(modId)) return false;
    const modules = businessInfo.enabled_modules || {};
    return modules[modId] !== false; // defaults to true
  };

  const includedModuleIds = SYSTEM_MODULES.filter((m) => isModuleIncluded(m.id)).map((m) => m.id);
  const activeIncludedModuleIds = includedModuleIds.filter((id) => isModuleActive(id));
  const selectedValidModules = selectedModules.filter((id) => includedModuleIds.includes(id));
  const selectedActiveCount = selectedValidModules.filter((id) => isModuleActive(id)).length;
  const selectedInactiveCount = selectedValidModules.length - selectedActiveCount;
  const allIncludedSelected =
    includedModuleIds.length > 0 && selectedValidModules.length === includedModuleIds.length;

  const syncModulesToGlobalUser = (resolvedModules) => {
    if (onBusinessInfoUpdate) {
      onBusinessInfoUpdate(prevUser => {
        const updatedUser = {
          ...prevUser,
          tenant: {
            ...prevUser.tenant,
            enabled_modules: resolvedModules
          }
        };
        try {
          localStorage.setItem('user', JSON.stringify(updatedUser));
        } catch {
          // Ignore storage persistence errors
        }
        return updatedUser;
      });
    }
  };

  const persistModulesUpdate = async (
    nextModules,
    {
      togglingIds = [],
      previousModules = null,
      isBulk = false,
      onSuccess,
      errorFallbackMessage = 'Failed to update section settings',
    } = {}
  ) => {
    const prevSnapshot = previousModules || { ...(latestModulesRef.current || businessInfo.enabled_modules || {}) };
    const reqSeq = ++moduleRequestSeqRef.current;

    latestModulesRef.current = nextModules;
    setBusinessInfo(prev => ({ ...prev, enabled_modules: nextModules }));
    setFormData(prev => ({ ...prev, enabled_modules: nextModules }));

    if (isBulk) {
      setBulkUpdatingModules(true);
    }
    if (togglingIds.length > 0) {
      setTogglingModules(prev => {
        const next = { ...prev };
        togglingIds.forEach((id) => { next[id] = true; });
        return next;
      });
    }

    try {
      const response = await fetch(`${API}/settings/modules?tenant_id=${user.tenant_id}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({ enabled_modules: nextModules })
      });

      const result = await response.json();

      if (result.success) {
        const authoritativeModules =
          result.data && typeof result.data.enabled_modules === 'object' && result.data.enabled_modules !== null
            ? result.data.enabled_modules
            : nextModules;

        // Only apply response if no newer toggle/bulk request has superseded this one
        if (reqSeq === moduleRequestSeqRef.current) {
          latestModulesRef.current = authoritativeModules;
          setBusinessInfo(prev => ({ ...prev, enabled_modules: authoritativeModules }));
          setFormData(prev => ({ ...prev, enabled_modules: authoritativeModules }));
          syncModulesToGlobalUser(authoritativeModules);
        }

        if (typeof onSuccess === 'function') {
          onSuccess(authoritativeModules);
        }
        return true;
      }

      if (reqSeq === moduleRequestSeqRef.current) {
        latestModulesRef.current = prevSnapshot;
        setBusinessInfo(prev => ({ ...prev, enabled_modules: prevSnapshot }));
        setFormData(prev => ({ ...prev, enabled_modules: prevSnapshot }));
      }
      toast.error('Update failed', result.message || errorFallbackMessage);
      return false;
    } catch (err) {
      console.error('Error updating sections:', err);
      if (reqSeq === moduleRequestSeqRef.current) {
        latestModulesRef.current = prevSnapshot;
        setBusinessInfo(prev => ({ ...prev, enabled_modules: prevSnapshot }));
        setFormData(prev => ({ ...prev, enabled_modules: prevSnapshot }));
      }
      toast.error('Connection error', 'Could not save section setting.');
      return false;
    } finally {
      if (isBulk) {
        setBulkUpdatingModules(false);
      }
      if (togglingIds.length > 0) {
        setTogglingModules(prev => {
          const next = { ...prev };
          togglingIds.forEach((id) => { next[id] = false; });
          return next;
        });
      }
    }
  };

  const handleToggleSelectModule = (modId) => {
    if (!isModuleIncluded(modId)) {
      const modName = SYSTEM_MODULES.find(m => m.id === modId)?.name || modId;
      toast.info('Upgrade required', `${modName} is not included in your current package. Upgrade to unlock it.`);
      return;
    }
    setSelectedModules((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

  const handleToggleSelectAllModules = () => {
    if (allIncludedSelected) {
      setSelectedModules([]);
    } else {
      setSelectedModules([...includedModuleIds]);
    }
  };

  const handleToggleModule = async (modId) => {
    if (!isModuleIncluded(modId)) {
      const modName = SYSTEM_MODULES.find(m => m.id === modId)?.name || modId;
      toast.info('Upgrade required', `${modName} is not included in your current package. Upgrade to unlock it.`);
      return;
    }

    const baseModules = { ...(latestModulesRef.current || businessInfo.enabled_modules || {}) };
    const currentlyActive = baseModules[modId] !== false;
    const nextStatus = !currentlyActive;

    const updatedModules = {
      ...baseModules,
      [modId]: nextStatus
    };

    const modName = SYSTEM_MODULES.find(m => m.id === modId)?.name || modId;

    await persistModulesUpdate(updatedModules, {
      togglingIds: [modId],
      previousModules: baseModules,
      errorFallbackMessage: 'Failed to update section setting',
      onSuccess: () => {
        if (nextStatus) {
          toast.success('Section enabled', `${modName} is now visible in your workspace.`);
        } else {
          toast.info('Section hidden', `${modName} was hidden from your navigation menu.`);
        }
      },
    });
  };

  const handleBulkSetModules = async (targetIds, nextStatus) => {
    const validTargets = targetIds.filter((id) => isModuleIncluded(id));
    if (validTargets.length === 0) return;

    const baseModules = { ...(latestModulesRef.current || businessInfo.enabled_modules || {}) };
    const updatedModules = { ...baseModules };
    validTargets.forEach((id) => {
      updatedModules[id] = nextStatus;
    });

    const count = validTargets.length;
    const ok = await persistModulesUpdate(updatedModules, {
      togglingIds: validTargets,
      previousModules: baseModules,
      isBulk: true,
      errorFallbackMessage: nextStatus ? 'Failed to enable selected sections' : 'Failed to disable selected sections',
      onSuccess: () => {
        if (nextStatus) {
          toast.success(
            count === 1 ? 'Section enabled' : `${count} sections enabled`,
            count === 1
              ? 'The selected section is now visible in your workspace.'
              : `${count} selected sections are now visible in your workspace.`
          );
        } else {
          toast.info(
            count === 1 ? 'Section hidden' : `${count} sections disabled`,
            count === 1
              ? 'The selected section was hidden from your navigation menu.'
              : `${count} selected sections were hidden from your navigation menu.`
          );
        }
      },
    });

    if (ok) {
      setSelectedModules([]);
    }
  };

  const handleDisableSelectedModules = async () => {
    await handleBulkSetModules(selectedValidModules, false);
  };

  const handleEnableSelectedModules = async () => {
    await handleBulkSetModules(selectedValidModules, true);
  };

  const handleDisableAllModules = async () => {
    if (includedModuleIds.length === 0) return;
    const baseModules = { ...(latestModulesRef.current || businessInfo.enabled_modules || {}) };
    const allDisabled = { ...baseModules };
    SYSTEM_MODULES.forEach((m) => {
      allDisabled[m.id] = false;
    });

    const ok = await persistModulesUpdate(allDisabled, {
      togglingIds: includedModuleIds,
      previousModules: baseModules,
      isBulk: true,
      errorFallbackMessage: 'Failed to disable sections',
      onSuccess: () => {
        toast.info(
          'All optional sections disabled',
          'All optional workspace sections have been hidden. Essential core sections remain active.'
        );
      },
    });

    if (ok) {
      setSelectedModules([]);
    }
  };

  const handleEnableAllModules = async () => {
    const baseModules = { ...(latestModulesRef.current || businessInfo.enabled_modules || {}) };
    const allEnabled = { ...baseModules };
    SYSTEM_MODULES.forEach(m => {
      allEnabled[m.id] = isModuleIncluded(m.id);
    });

    const ok = await persistModulesUpdate(allEnabled, {
      togglingIds: includedModuleIds,
      previousModules: baseModules,
      isBulk: true,
      errorFallbackMessage: 'Failed to enable all sections',
      onSuccess: () => {
        toast.success('All sections enabled', 'All available workspace sections are now active.');
      },
    });

    if (ok) {
      setSelectedModules([]);
    }
  };

  // ── SUBMIT FORM ──
  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      setSaving(true);
      const cleanedContacts = Array.isArray(formData.contacts)
        ? formData.contacts
            .filter((c) => c && String(c.number || '').trim() !== '')
            .map((c) => ({
              type: String(c.type || 'mobile').trim() || 'mobile',
              number: String(c.number || '').trim(),
            }))
        : [];

      const payload = {
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        contacts: cleanedContacts,
        address: formData.address,
        tagline: formData.tagline,
        tin: formData.tin,
        website: formData.website,
        bank_name: formData.bank_name,
        account_name: formData.account_name,
        account_number: formData.account_number,
        mobile_money_number: formData.mobile_money_number,
        mobile_money_name: formData.mobile_money_name,
        payment_terms: formData.payment_terms,
        invoice_notes: formData.invoice_notes,
        receipt_color: formData.receipt_color || 'rose',
      };

      if (formData.logo) {
        payload.logo = formData.logo;
      }
      if (formData.remove_logo) {
        payload.remove_logo = true;
      }

      const effectiveSignature =
        formData.signature ||
        (sigMode === 'draw' && hasDrawn && canvasRef.current ? canvasRef.current.toDataURL('image/png') : null);

      if (effectiveSignature) {
        payload.signature = effectiveSignature;
      }
      if (formData.remove_signature) {
        payload.remove_signature = true;
      }

      const response = await fetch(`${API}/settings/business?tenant_id=${user.tenant_id}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      let result = null;
      try {
        result = await response.json();
      } catch {
        result = null;
      }

      if (response.ok && result?.success) {
        const data = {
          ...result.data,
          contacts: Array.isArray(result.data.contacts) ? result.data.contacts : [],
          enabled_modules: result.data.enabled_modules || businessInfo.enabled_modules,
          receipt_color: result.data.receipt_color || formData.receipt_color || 'rose',
          subscription_plan: normalizePlanKey(result.data.subscription_plan) || businessInfo.subscription_plan || 'free',
          subscription_status: result.data.subscription_status || businessInfo.subscription_status || 'trial',
          subscription_expires_at: result.data.subscription_expires_at || businessInfo.subscription_expires_at || null,
          remaining_subscription_days: result.data.remaining_subscription_days ?? businessInfo.remaining_subscription_days,
          is_subscription_expired: result.data.is_subscription_expired ?? businessInfo.is_subscription_expired,
          ...(result.data.plan_limits ? { plan_limits: result.data.plan_limits } : {}),
        };
        setBusinessInfo(prev => ({ ...prev, ...data }));
        setFormData({
          ...data,
          logo: null,
          remove_logo: false,
          signature: null,
          remove_signature: false
        });
        setIsEditing(false);
        
        // Update user state immediately throughout the application
        if (onBusinessInfoUpdate) {
          onBusinessInfoUpdate(prevUser => {
            const updatedUser = {
              ...prevUser,
              tenant: {
                ...prevUser.tenant,
                ...data,
                logo_url: data.logo_url,
                signature_url: data.signature_url,
              }
            };

            try {
              localStorage.setItem('user', JSON.stringify(updatedUser));
            } catch (err) {
              console.error('Error updating user in localStorage:', err);
            }

            return updatedUser;
          });
        }

        // Synchronize with invoice settings storage for invoices
        try {
          const invoiceSettings = {
            businessName: data.name,
            tagline: data.tagline,
            address: data.address,
            phone: data.phone,
            email: data.email,
            tin: data.tin,
            bankName: data.bank_name,
            accountName: data.account_name,
            accountNumber: data.account_number,
            mobileMoneyNumber: data.mobile_money_number,
            mobileMoneyName: data.mobile_money_name,
            paymentTerms: data.payment_terms,
            notes: data.invoice_notes,
            logoUrl: data.logo_url || '',
            signatureUrl: data.signature_url || '',
          };
          localStorage.setItem('zziwa_invoice_settings', JSON.stringify(invoiceSettings));
          if (data.id) {
            localStorage.setItem(`invoice_settings_${data.id}`, JSON.stringify(invoiceSettings));
          }
        } catch (e) {
          console.error('Error synchronizing invoice settings storage:', e);
        }
        
        toast.success('Settings updated', 'Business profile, branding & remittance saved successfully');
      } else {
        const fallbackMsg =
          response.status === 413
            ? 'The uploaded logo or signature is too large for the server. Please choose a smaller image (under 2MB).'
            : 'Failed to update business information';
        toast.error('Update failed', result?.message || fallbackMsg);
      }
    } catch (error) {
      console.error('Error updating business info:', error);
      toast.error('Update failed', 'An error occurred while updating settings');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setFormData({
      ...businessInfo,
      logo: null,
      remove_logo: false,
      signature: null,
      remove_signature: false,
    });
    setIsEditing(false);
  };

  if (loading) {
    return (
      <div style={styles.container}>
        <div style={styles.loadingCard}>
          <div style={styles.loadingSpinner}></div>
          <p style={{ marginTop: 14, color: '#64748b', fontSize: 14, fontWeight: 500 }}>
            Loading business settings...
          </p>
        </div>
      </div>
    );
  }

  const effectiveTenant = {
    ...(user?.tenant || {}),
    ...businessInfo,
  };
  const isExpired = !hasDevRole && (subscriptionExpired || isTenantSubscriptionExpired(effectiveTenant));
  const remainingSubscriptionDays = getRemainingSubscriptionDays(effectiveTenant);
  const activePlanKey = normalizePlanKey(businessInfo.subscription_plan) || 'free';
  const activeStatus = isExpired ? 'EXPIRED' : (businessInfo.subscription_status || 'trial').toUpperCase();
  const activeModulesCount = SYSTEM_MODULES.filter(m => isModuleActive(m.id)).length;

  const settingsCards = [
    {
      id: 'branding',
      testId: 'settings-card-branding',
      title: 'Business Profile & Branding',
      description: 'Manage your business name, tagline, company logo, digital signature, and receipt & invoice color theme.',
      iconClass: 'fa-solid fa-building',
      accent: '#4f46e5',
      iconBg: '#eef2ff',
      meta: businessInfo.name || 'Configure Branding',
    },
    {
      id: 'contacts',
      testId: 'settings-card-contacts',
      title: 'Contact & Location',
      description: 'Update your official email, helpline phone, additional contact lines, physical shop address, and website.',
      iconClass: 'fa-solid fa-location-dot',
      accent: '#0891b2',
      iconBg: '#ecfeff',
      meta: businessInfo.phone || businessInfo.email || 'Set Contact Details',
    },
    {
      id: 'invoicing',
      testId: 'settings-card-invoicing',
      title: 'Invoicing, Tax & Remittances',
      description: 'Configure your TIN/VAT registration, payment terms, bank account details, mobile money merchant info, and invoice notes.',
      iconClass: 'fa-solid fa-file-invoice-dollar',
      accent: '#16a34a',
      iconBg: '#f0fdf4',
      meta: businessInfo.tin ? `TIN: ${businessInfo.tin}` : 'Tax & Payment Setup',
    },
    {
      id: 'subscription',
      testId: 'settings-card-subscription',
      title: 'Subscription & Billing',
      description: 'Review your active plan, check remaining days, switch billing cycles, and upgrade or renew via NexumPay.',
      iconClass: 'fa-solid fa-crown',
      accent: '#d97706',
      iconBg: '#fffbeb',
      meta: isExpired
        ? `${activePlanKey.toUpperCase()} • EXPIRED`
        : remainingSubscriptionDays > 0
          ? `${activePlanKey.toUpperCase()} • ${remainingSubscriptionDays} ${remainingSubscriptionDays === 1 ? 'day' : 'days'} left`
          : `${activePlanKey.toUpperCase()} (${activeStatus})`,
    },
    ...(isOwner ? [
      {
        id: 'modules',
        testId: 'settings-card-sections',
        title: 'Section Management',
        description: 'Turn sections of your workspace on or off (such as POS, Inventory, Purchases, Invoices, Reports, and AI Assistant).',
        iconClass: 'fa-solid fa-sliders',
        accent: '#7c3aed',
        iconBg: '#f5f3ff',
        meta: `${activeModulesCount} of ${SYSTEM_MODULES.length} Active`,
      },
      {
        id: 'feedback',
        testId: 'settings-card-feedback',
        title: 'Feedback',
        description: 'Rate Catalog Plus with stars and share comments, suggestions, or issues directly with our product team.',
        iconClass: 'fa-solid fa-star',
        accent: '#800020',
        iconBg: '#fdf2f4',
        meta: 'Rate & Share Comments',
      },
    ] : []),
  ];

  const activeSectionMeta = settingsCards.find((card) => card.id === activeTab);

  return (
    <div className="settings-page-container" style={styles.container}>
      {isExpired && (
        <div
          data-testid="settings-expired-banner"
          role="alert"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '14px 18px',
            marginBottom: 18,
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderLeft: '4px solid #b91c1c',
            borderRadius: 0,
            color: '#991b1b',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0, flex: '1 1 260px' }}>
            <i className="fa-solid fa-lock" aria-hidden="true" style={{ fontSize: 15, marginTop: 2, color: '#b91c1c', flexShrink: 0 }} />
            <div style={{ fontSize: 13.5, lineHeight: 1.45 }}>
              <strong style={{ display: 'block', marginBottom: 2, color: '#7f1d1d' }}>
                Subscription Expired — Modules Locked
              </strong>
              <span>
                Your subscription has expired. All workspace modules are locked until you subscribe to a plan below. Only System Settings remains active.
              </span>
            </div>
          </div>
          {activeTab !== 'subscription' && (
            <button
              type="button"
              data-testid="settings-expired-subscribe-btn"
              onClick={() => handleTabClick('subscription')}
              style={{
                padding: '9px 16px',
                background: '#800020',
                color: '#ffffff',
                border: 'none',
                borderRadius: 0,
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <i className="fa-solid fa-crown" aria-hidden="true" style={{ marginRight: 7 }} />
              Subscribe / Renew Plan
            </button>
          )}
        </div>
      )}

      {/* ── TOP HEADER / HERO ── */}
      {activeTab === 'hub' ? (
        <>
          <div className="section-hero settings-hub-hero" style={styles.settingsHero}>
            <div style={{ width: '100%' }}>
              <p style={styles.settingsHeroEyebrow}>Workspace Configuration</p>
              <h1 style={styles.settingsHeroTitle}>System Settings</h1>
              <p style={styles.settingsHeroSubtitle}>
                Select any card below to manage your business profile, contacts, invoicing, subscription, active sections, or feedback.
              </p>
              <div className="settings-hero-controls-row" data-testid="settings-hero-controls-row">
                <ModuleGuideButtons moduleId="settings" variant="light" />
                <button
                  type="button"
                  className="btn-theme-mode-toggle"
                  data-testid="theme-mode-toggle-btn"
                  aria-pressed={isDarkMode}
                  aria-label={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                  onClick={handleToggleThemeMode}
                >
                  <i className={`fa-solid ${isDarkMode ? 'fa-sun' : 'fa-moon'}`} aria-hidden="true" />
                  <span>{isDarkMode ? 'Light Mode' : 'Dark Mode'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="settings-hub-grid" data-testid="settings-hub-grid">
            {settingsCards.map((card) => (
              <button
                key={card.id}
                type="button"
                className="settings-hub-card"
                data-testid={card.testId}
                onClick={() => handleTabClick(card.id)}
                style={{ borderTop: `3px solid ${card.accent}`, borderRadius: 0 }}
              >
                <div className="settings-hub-card-top">
                  <div
                    className="settings-hub-card-icon"
                    style={{ background: card.iconBg, color: card.accent, borderColor: `${card.accent}33`, borderRadius: 0 }}
                  >
                    <i className={card.iconClass} aria-hidden="true" />
                  </div>
                  <span className="settings-hub-card-arrow" aria-hidden="true">
                    <i className="fa-solid fa-arrow-right" />
                  </span>
                </div>

                <div className="settings-hub-card-body">
                  <h2 className="settings-hub-card-title">{card.title}</h2>
                  <p className="settings-hub-card-desc">{card.description}</p>
                </div>

                <div className="settings-hub-card-footer">
                  <span className="settings-hub-card-meta" style={{ borderRadius: 0 }}>
                    {card.meta}
                  </span>
                  <span className="settings-hub-card-cta" style={{ color: card.accent }}>
                    Manage
                  </span>
                </div>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="settings-detail-topbar">
          <div className="settings-detail-heading" style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0, flex: '1 1 280px' }}>
            <button
              type="button"
              className="settings-back-btn"
              data-testid="settings-back-to-hub"
              onClick={() => handleTabClick('hub')}
              style={{ borderRadius: 0 }}
            >
              <i className="fa-solid fa-arrow-left" aria-hidden="true" />
              <span>Back to System Settings</span>
            </button>
            <div style={{ minWidth: 0 }}>
              <h1 className="settings-detail-title" style={styles.title}>{activeSectionMeta?.title || 'System Settings'}</h1>
              <p className="settings-detail-subtitle" style={styles.subtitle}>{activeSectionMeta?.description || 'Manage your business settings and preferences'}</p>
            </div>
          </div>
          {activeTab !== 'modules' && activeTab !== 'subscription' && activeTab !== 'feedback' && (
            !isEditing ? (
              <div className="settings-detail-actions settings-detail-actions-single">
                <Button variant="primary" onClick={() => setIsEditing(true)} icon="✏️">
                  Edit Information
                </Button>
              </div>
            ) : (
              <div className="settings-detail-actions settings-detail-actions-pair">
                <Button variant="secondary" onClick={handleCancel} disabled={saving}>
                  Cancel
                </Button>
                <Button variant="primary" onClick={handleSubmit} loading={saving} icon="💾">
                  Save Changes
                </Button>
              </div>
            )
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════
          SECTION 5: SECTION MANAGEMENT (OWNER ONLY)
         ══════════════════════════════════════════ */}
      {activeTab === 'modules' && (
        <div className="settings-modules-shell" data-testid="settings-section-management" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Header Action Banner */}
          <div className="settings-modules-header" style={styles.modulesHeaderCard}>
            <div className="settings-modules-header-row">
              <div className="settings-modules-header-copy">
                <div className="settings-modules-title-row">
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                    Section Management
                  </h2>
                  <span style={styles.badgeSuccess}>
                    {activeModulesCount} of {SYSTEM_MODULES.length} Active
                  </span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b', lineHeight: 1.5 }}>
                  Turn sections on or off based on your business workflow. Changes update your navigation menu immediately.
                </p>
              </div>

              <div className="settings-modules-header-actions">
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="settings-select-all-modules"
                  onClick={handleToggleSelectAllModules}
                  disabled={bulkUpdatingModules || includedModuleIds.length === 0}
                  style={{ borderRadius: 0 }}
                >
                  <i className={`fa-solid ${allIncludedSelected ? 'fa-square-minus' : 'fa-square-check'}`} aria-hidden="true" />
                  <span>{allIncludedSelected ? 'Deselect All' : 'Select Multiple'}</span>
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  data-testid="settings-disable-all-modules"
                  onClick={handleDisableAllModules}
                  disabled={bulkUpdatingModules || activeIncludedModuleIds.length === 0}
                  style={{ borderRadius: 0 }}
                >
                  <i className="fa-solid fa-ban" aria-hidden="true" />
                  <span>Disable All Sections</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="settings-enable-all-modules"
                  onClick={handleEnableAllModules}
                  disabled={bulkUpdatingModules || includedModuleIds.length === 0}
                  icon="✅"
                  style={{ borderRadius: 0 }}
                >
                  Enable All Sections
                </Button>
              </div>
            </div>

            {/* Bulk Selection Action Bar */}
            {selectedValidModules.length > 0 && (
              <div
                className="settings-modules-bulk-bar"
                data-testid="settings-modules-bulk-bar"
                style={{
                  marginTop: 14,
                  padding: '12px 14px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: '#0B1F3A' }}>
                  <i className="fa-solid fa-layer-group" aria-hidden="true" />
                  <span>
                    {selectedValidModules.length} {selectedValidModules.length === 1 ? 'section' : 'sections'} selected
                  </span>
                </div>
                <div className="settings-modules-bulk-actions" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Button
                    variant="danger"
                    size="sm"
                    data-testid="settings-disable-selected-modules"
                    onClick={handleDisableSelectedModules}
                    disabled={bulkUpdatingModules || selectedActiveCount === 0}
                    style={{ borderRadius: 0 }}
                  >
                    <i className="fa-solid fa-eye-slash" aria-hidden="true" />
                    <span>Disable Selected ({selectedActiveCount})</span>
                  </Button>
                  <Button
                    variant="success"
                    size="sm"
                    data-testid="settings-enable-selected-modules"
                    onClick={handleEnableSelectedModules}
                    disabled={bulkUpdatingModules || selectedInactiveCount === 0}
                    style={{ borderRadius: 0 }}
                  >
                    <i className="fa-solid fa-eye" aria-hidden="true" />
                    <span>Enable Selected ({selectedInactiveCount})</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    data-testid="settings-clear-selected-modules"
                    onClick={() => setSelectedModules([])}
                    disabled={bulkUpdatingModules}
                    style={{ borderRadius: 0 }}
                  >
                    Clear
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Section Grid */}
          <div className="settings-modules-grid" data-testid="settings-modules-grid">
            {SYSTEM_MODULES.map(mod => {
              const included = isModuleIncluded(mod.id);
              const active = isModuleActive(mod.id);
              const isToggling = togglingModules[mod.id] || bulkUpdatingModules;
              const isSelected = selectedValidModules.includes(mod.id);

              return (
                <div
                  key={mod.id}
                  className={`settings-module-card${isSelected ? ' is-selected' : ''}`}
                  style={{
                    ...styles.moduleCard,
                    borderColor: isSelected ? '#0B1F3A' : active ? '#cbd5e1' : '#e2e8f0',
                    borderTop: isSelected ? '3px solid #800020' : active ? '3px solid #4f46e5' : '3px solid #cbd5e1',
                    backgroundColor: isSelected ? '#f8fafc' : active ? '#ffffff' : '#f8fafc',
                    boxShadow: isSelected
                      ? '0 0 0 1px #0B1F3A'
                      : active
                      ? '0 2px 4px rgba(0,0,0,0.03)'
                      : 'none',
                    opacity: !included ? 0.65 : isToggling ? 0.7 : 1,
                  }}
                >
                  <div className="settings-module-card-top">
                    <div className="settings-module-card-identity">
                      <label
                        title={!included ? 'Upgrade to unlock this section' : `Select ${mod.name} for bulk action`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: !included ? 'not-allowed' : 'pointer',
                          flexShrink: 0,
                          margin: 0,
                        }}
                      >
                        <input
                          type="checkbox"
                          className="settings-module-select-checkbox"
                          data-testid={`select-module-${mod.id}`}
                          aria-label={`Select ${mod.name}`}
                          checked={isSelected}
                          disabled={!included || bulkUpdatingModules}
                          onChange={() => handleToggleSelectModule(mod.id)}
                          style={{
                            width: 18,
                            height: 18,
                            cursor: !included ? 'not-allowed' : 'pointer',
                            accentColor: '#800020',
                            margin: 0,
                          }}
                        />
                      </label>
                      <div
                        className="settings-module-icon-box"
                        style={{
                          ...styles.moduleIconBox,
                          backgroundColor: active ? '#eff6ff' : '#f1f5f9',
                          borderColor: active ? '#bfdbfe' : '#e2e8f0'
                        }}
                      >
                        <span style={{ fontSize: 22 }}>{mod.icon}</span>
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: active ? '#0f172a' : '#64748b', lineHeight: 1.3, wordBreak: 'break-word' }}>
                          {mod.name}
                        </h3>
                        <span style={styles.moduleCategoryTag}>{mod.category}</span>
                      </div>
                    </div>

                    {/* Toggle Switch */}
                    <button
                      type="button"
                      onClick={() => handleToggleModule(mod.id)}
                      disabled={isToggling || !included}
                      title={!included ? 'Included in a higher package — upgrade to unlock' : active ? 'Click to hide section' : 'Click to show section'}
                      style={{
                        width: '46px',
                        height: '26px',
                        borderRadius: '14px',
                        backgroundColor: active ? '#10b981' : '#cbd5e1',
                        border: 'none',
                        cursor: !included ? 'not-allowed' : isToggling ? 'wait' : 'pointer',
                        position: 'relative',
                        transition: 'background-color 0.2s ease',
                        padding: '2px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        outline: 'none',
                        boxShadow: active ? '0 0 8px rgba(16, 185, 129, 0.3)' : 'none',
                        flexShrink: 0,
                      }}
                      aria-label={`Toggle ${mod.name}`}
                    >
                      <span
                        style={{
                          width: '22px',
                          height: '22px',
                          borderRadius: '50%',
                          backgroundColor: '#ffffff',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
                          transform: active ? 'translateX(20px)' : 'translateX(0px)',
                          transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                        }}
                      />
                    </button>
                  </div>

                  <p style={{ margin: 0, fontSize: 12.5, color: active ? '#475569' : '#94a3b8', lineHeight: 1.55, wordBreak: 'break-word' }}>
                    {mod.description}
                  </p>

                  <div className="settings-module-card-footer">
                    <span style={{ fontSize: 11, fontWeight: 700, color: !included ? '#b45309' : active ? '#059669' : '#64748b' }}>
                      {!included ? '🔒 Upgrade Plan to Unlock' : active ? '● Active in Workspace' : '○ Hidden from Menu'}
                    </span>
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>
                      {active ? 'Visible to authorized users' : 'Hidden for all users'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Core System Guardrail Box */}
          <div className="settings-core-box" style={styles.coreSystemBox}>
            <div className="settings-core-box-inner">
              <span style={{ fontSize: 22, flexShrink: 0 }}>🔒</span>
              <div style={{ minWidth: 0 }}>
                <h4 style={{ margin: '0 0 4px 0', fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                  Essential Core Sections (Always Active)
                </h4>
                <p style={{ margin: 0, fontSize: 12, color: '#64748b', lineHeight: 1.55 }}>
                  <strong>Overview / Home (📊)</strong>, <strong>User Control (🔑)</strong>, and <strong>System Settings (⚙️)</strong> remain permanently enabled so you always retain full administrative access.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════
          SECTION 6: APPLICATION FEEDBACK (OWNER ONLY)
         ══════════════════════════════════════════ */}
      {activeTab === 'feedback' && (
        isOwner ? (
          <div
            className="settings-feedback-shell"
            data-testid="settings-feedback-section"
            style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
          >
            {/* Header Banner */}
            <div className="settings-feedback-header" style={styles.modulesHeaderCard}>
              <div className="settings-feedback-header-row">
                <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                  <h2 className="settings-feedback-title" style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                    Application Feedback
                  </h2>
                  <p className="settings-feedback-subtitle" style={{ margin: '6px 0 0', fontSize: 13, color: '#64748b', lineHeight: 1.5 }}>
                    Tell us how Catalog Plus is helping your business. Your star rating and comments are sent privately to our development team for review.
                  </p>
                </div>
              </div>
            </div>

            {/* Submit Feedback Form Card */}
            <form
              className="settings-feedback-form-card"
              data-testid="settings-feedback-form"
              onSubmit={handleSubmitFeedback}
              style={styles.sectionCard}
            >
              <div className="settings-card-header settings-feedback-form-header" style={styles.cardHeader}>
                <h3 className="settings-feedback-form-title" style={{ ...styles.cardTitle, color: '#0B1F3A' }}>
                  <i className="fa-solid fa-comment-dots" aria-hidden="true" style={{ marginRight: 8, color: '#800020' }} />
                  Send Application Feedback
                </h3>
                <p className="settings-feedback-form-subtitle" style={{ ...styles.cardSubtitle, color: '#0B1F3A' }}>
                  Select a star rating from 1 to 5 and leave your comments below.
                </p>
              </div>

              <div className="settings-card-body" style={styles.cardBody}>
                {feedbackSubmittedNotice && (
                  <div
                    role="status"
                    data-testid="feedback-submitted-confirmation"
                    style={{
                      marginBottom: 18,
                      padding: '12px 14px',
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      borderLeft: '3px solid #16a34a',
                      color: '#166534',
                      fontSize: 13,
                      fontWeight: 600,
                      borderRadius: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <i className="fa-solid fa-circle-check" aria-hidden="true" />
                    <span>{feedbackSubmittedNotice}</span>
                  </div>
                )}

                {/* Star Rating Picker */}
                <div style={{ ...styles.formGroup, marginBottom: 18 }}>
                  <label style={styles.label}>
                    Overall Rating <span style={styles.required}>*</span>
                  </label>
                  <div className="settings-feedback-stars-row">
                    <div
                      className="settings-feedback-stars-picker"
                      role="radiogroup"
                      aria-label="Application star rating"
                      onMouseLeave={() => setFeedbackHoverRating(0)}
                    >
                      {[1, 2, 3, 4, 5].map((star) => {
                        const activeScore = feedbackHoverRating || feedbackRating;
                        const isFilled = star <= activeScore;
                        return (
                          <button
                            key={star}
                            type="button"
                            className={`settings-feedback-star-btn${isFilled ? ' is-filled' : ''}`}
                            data-testid={`feedback-star-${star}`}
                            aria-label={`Rate ${star} out of 5 stars`}
                            aria-pressed={feedbackRating === star}
                            onMouseEnter={() => setFeedbackHoverRating(star)}
                            onFocus={() => setFeedbackHoverRating(star)}
                            onBlur={() => setFeedbackHoverRating(0)}
                            onClick={() => {
                              setFeedbackRating(star);
                              if (feedbackFormError) setFeedbackFormError('');
                              if (feedbackSubmittedNotice) setFeedbackSubmittedNotice('');
                            }}
                            style={{ borderRadius: 0 }}
                          >
                            <i
                              className={isFilled ? 'fa-solid fa-star' : 'fa-regular fa-star'}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })}
                    </div>
                    <span
                      className="settings-feedback-rating-label"
                      data-testid="feedback-rating-label"
                      style={{ borderRadius: 0 }}
                    >
                      {(feedbackHoverRating || feedbackRating) > 0
                        ? `${feedbackHoverRating || feedbackRating} / 5 — ${FEEDBACK_RATING_LABELS[feedbackHoverRating || feedbackRating]}`
                        : 'Select a star rating'}
                    </span>
                  </div>
                </div>

                {/* Topic / Category */}
                <div style={{ ...styles.formGroup, marginBottom: 18, maxWidth: 360 }}>
                  <label style={styles.label} htmlFor="feedback-category">
                    Feedback Topic
                  </label>
                  <select
                    id="feedback-category"
                    data-testid="feedback-category-select"
                    value={feedbackCategory}
                    onChange={(e) => setFeedbackCategory(e.target.value)}
                    style={{ ...styles.input, borderRadius: 0 }}
                  >
                    {FEEDBACK_CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Comments Textarea */}
                <div style={{ ...styles.formGroup, marginBottom: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <label style={styles.label} htmlFor="feedback-comment">
                      Your Comments <span style={styles.required}>*</span>
                    </label>
                    <span style={{ fontSize: 11.5, color: '#64748b' }}>
                      {feedbackComment.length} / 2000
                    </span>
                  </div>
                  <textarea
                    id="feedback-comment"
                    data-testid="feedback-comment-input"
                    rows={4}
                    maxLength={2000}
                    value={feedbackComment}
                    onChange={(e) => {
                      setFeedbackComment(e.target.value);
                      if (feedbackFormError) setFeedbackFormError('');
                      if (feedbackSubmittedNotice) setFeedbackSubmittedNotice('');
                    }}
                    placeholder="Share what you enjoy about Catalog Plus or tell us what features and improvements you would like to see..."
                    style={{
                      ...styles.textarea,
                      width: '100%',
                      boxSizing: 'border-box',
                      borderRadius: 0,
                      resize: 'vertical',
                    }}
                  />
                </div>

                {feedbackFormError && (
                  <div
                    role="alert"
                    data-testid="feedback-form-error"
                    style={{
                      marginBottom: 14,
                      padding: '10px 12px',
                      background: '#fef2f2',
                      border: '1px solid #fecaca',
                      borderLeft: '3px solid #dc2626',
                      color: '#991b1b',
                      fontSize: 12.5,
                      fontWeight: 600,
                      borderRadius: 0,
                    }}
                  >
                    <i className="fa-solid fa-circle-exclamation" aria-hidden="true" style={{ marginRight: 7 }} />
                    {feedbackFormError}
                  </div>
                )}

                <div className="settings-feedback-form-actions">
                  <Button
                    type="submit"
                    variant="primary"
                    loading={feedbackSubmitting}
                    data-testid="feedback-submit-btn"
                    style={{ borderRadius: 0 }}
                  >
                    <i className="fa-solid fa-paper-plane" aria-hidden="true" />
                    <span>Submit Feedback</span>
                  </Button>
                </div>
              </div>
            </form>
          </div>
        ) : (
          <div style={styles.sectionCard}>
            <div style={styles.cardBody}>
              <p style={{ margin: 0, fontSize: 14, color: '#64748b' }}>
                Only business owners can submit and manage application feedback.
              </p>
            </div>
          </div>
        )
      )}

      {/* ══════════════════════════════════════════
          SECTIONS 1-3: EDIT MODE OR VIEW MODE
         ══════════════════════════════════════════ */}
      {activeTab !== 'hub' && activeTab !== 'modules' && activeTab !== 'subscription' && activeTab !== 'feedback' && (
        isEditing ? (
          /* EDIT MODE FORM */
          <form onSubmit={handleSubmit}>
            {/* TAB 1: BRANDING & DIGITAL SIGNATURE */}
            {activeTab === 'branding' && (
              <div className="settings-section-card" data-testid="settings-branding-edit" style={styles.sectionCard}>
                <div className="settings-card-header" style={styles.cardHeader}>
                  <h2 style={styles.cardTitle}>🏢 Business Identity &amp; Digital Assets</h2>
                  <p style={styles.cardSubtitle}>
                    Set your official business name, corporate logo, and digital signature for invoices, quotations, and receipts.
                  </p>
                </div>
                <div className="settings-card-body" style={styles.cardBody}>
                  {/* Business Name & Tagline */}
                  <div className="settings-grid-2">
                    <div style={styles.formGroup}>
                      <label style={styles.label} htmlFor="name">
                        Business Name <span style={styles.required}>*</span>
                      </label>
                      <input
                        type="text"
                        id="name"
                        name="name"
                        value={formData.name}
                        onChange={handleInputChange}
                        style={styles.input}
                        required
                        placeholder="e.g. Zziwa & Sons Gadgets"
                      />
                    </div>
                    <div style={styles.formGroup}>
                      <label style={styles.label} htmlFor="tagline">
                        Tagline / Slogan
                      </label>
                      <input
                        type="text"
                        id="tagline"
                        name="tagline"
                        value={formData.tagline}
                        onChange={handleInputChange}
                        style={styles.input}
                        placeholder="e.g. Quality & Reliability Guaranteed"
                      />
                    </div>
                  </div>

                  <div style={styles.divider}></div>

                  {/* ── LOGO UPLOADER ── */}
                  <div style={styles.assetBlock}>
                    <div>
                      <label style={styles.label}>Company Logo</label>
                      <p style={styles.fieldHelp}>
                        Appears on dashboard navigation, invoices, quotations, and sales receipts. If left blank, the default app logo is shown inside the app only (never on printed documents).
                      </p>
                    </div>

                    <div className="settings-asset-row" style={styles.assetPreviewRow}>
                      <div className="settings-logo-preview-box" style={styles.logoPreviewBox}>
                        {getDocumentLogoUrl(formData.logo_url) ? (
                          <img
                            src={getDocumentLogoUrl(formData.logo_url)}
                            alt="Logo Preview"
                            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                          />
                        ) : (
                          <div style={styles.placeholderAsset}>
                            <span style={{ fontSize: 32 }}>🏢</span>
                            <span style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>No logo</span>
                          </div>
                        )}
                      </div>

                      <div className="settings-asset-controls">
                        <label className="settings-file-btn" style={styles.fileButton} data-testid="choose-logo-btn">
                          📁 Choose Logo Image
                          <input
                            data-testid="choose-logo-input"
                            type="file"
                            accept="image/png, image/jpeg, image/webp, image/svg+xml"
                            onChange={handleLogoChange}
                            style={{ display: 'none' }}
                          />
                        </label>
                        {formData.logo_url && (
                          <button
                            type="button"
                            onClick={handleRemoveLogo}
                            className="settings-remove-asset-btn"
                            style={styles.removeAssetBtn}
                          >
                            🗑️ Remove Logo
                          </button>
                        )}
                        <span style={{ fontSize: 11, color: '#64748b' }}>
                          Supports PNG, JPG, WEBP, SVG &bull; Max 2MB
                        </span>
                        {logoError && (
                          <span data-testid="logo-size-error" style={{ fontSize: 12, color: '#dc2626', fontWeight: 600 }}>
                            {logoError}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={styles.divider}></div>

                  {/* ── DIGITAL SIGNATURE ── */}
                  <div style={styles.assetBlock}>
                    <div>
                      <div className="settings-sig-heading-row">
                        <label style={styles.label}>Digital Signature (Authorized Signatory)</label>
                        <span style={styles.badgePrimary}>Document Embed</span>
                      </div>
                      <p style={styles.fieldHelp}>
                        This official signature will be automatically embedded onto tax invoices, proformas, quotations, and sales receipts.
                      </p>
                    </div>

                    {/* Mode Selector */}
                    <div className="settings-sig-mode-tabs">
                      <button
                        type="button"
                        onClick={() => setSigMode('upload')}
                        style={sigMode === 'upload' ? styles.subTabActive : styles.subTab}
                      >
                        📁 Upload Image File
                      </button>
                      <button
                        type="button"
                        onClick={() => setSigMode('draw')}
                        style={sigMode === 'draw' ? styles.subTabActive : styles.subTab}
                      >
                        ✍️ Draw on Screen
                      </button>
                    </div>

                    {sigMode === 'upload' ? (
                      <div className="settings-sig-upload-box" style={styles.sigUploadContainer}>
                        <div className="settings-sig-preview-box" style={styles.sigPreviewBox}>
                          {getDocumentSignatureUrl(formData.signature_url) ? (
                            <div style={{ textAlign: 'center', width: '100%' }}>
                              <img
                                src={getDocumentSignatureUrl(formData.signature_url)}
                                alt="Signature Preview"
                                style={{ maxHeight: 70, maxWidth: '100%', objectFit: 'contain', display: 'block', margin: '0 auto' }}
                              />
                              <div style={styles.sigSpecimenLine}></div>
                              <span style={styles.sigSpecimenLabel}>Authorized Signatory</span>
                            </div>
                          ) : (
                            <div style={styles.placeholderAsset}>
                              <span style={{ fontSize: 28 }}>✍️</span>
                              <span style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                                No signature uploaded
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="settings-asset-controls">
                          <label className="settings-file-btn" style={styles.fileButton}>
                            📁 Browse Signature File
                            <input
                              type="file"
                              accept="image/png, image/jpeg, image/webp"
                              onChange={handleSignatureFileChange}
                              style={{ display: 'none' }}
                            />
                          </label>
                          {formData.signature_url && (
                            <button
                              type="button"
                              onClick={handleRemoveSignature}
                              className="settings-remove-asset-btn"
                              style={styles.removeAssetBtn}
                            >
                              🗑️ Remove Signature
                            </button>
                          )}
                          <span style={{ fontSize: 11, color: '#64748b' }}>
                            Transparent PNG recommended &bull; Max 2MB
                          </span>
                          {signatureError && (
                            <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 600 }}>
                              {signatureError}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      /* Drawing Pad */
                      <div className="settings-canvas-container" style={styles.canvasContainer}>
                        <div className="settings-canvas-header">
                          <span style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>
                            Draw using mouse or touchscreen below:
                          </span>
                          <div className="settings-canvas-actions">
                            <button
                              type="button"
                              onClick={clearCanvas}
                              style={styles.canvasSmallBtn}
                            >
                              🧹 Clear
                            </button>
                            <button
                              type="button"
                              onClick={applyDrawnSignature}
                              style={styles.canvasApplyBtn}
                            >
                              ✓ Apply Signature
                            </button>
                          </div>
                        </div>

                        <div className="settings-sig-canvas-wrap" style={styles.canvasWrapper}>
                          <canvas
                            ref={canvasRef}
                            width={440}
                            height={140}
                            style={styles.canvas}
                            onMouseDown={startDrawing}
                            onMouseMove={draw}
                            onMouseUp={stopDrawing}
                            onMouseLeave={stopDrawing}
                            onTouchStart={startDrawing}
                            onTouchMove={draw}
                            onTouchEnd={stopDrawing}
                            onTouchCancel={stopDrawing}
                          />
                          <div style={styles.canvasBaseline}></div>
                        </div>

                        {getDocumentSignatureUrl(formData.signature_url) && (
                          <div className="settings-sig-specimen-row">
                            <span style={{ fontSize: 12, color: '#059669', fontWeight: 600 }}>
                              ✓ Current Signature Specimen:
                            </span>
                            <img
                              src={getDocumentSignatureUrl(formData.signature_url)}
                              alt="Current"
                              style={{ maxHeight: 40, maxWidth: 160, objectFit: 'contain', border: '1px solid #e2e8f0', borderRadius: 0, padding: 2, background: '#fff' }}
                            />
                            <button
                              type="button"
                              onClick={handleRemoveSignature}
                              style={{ background: 'none', border: 'none', color: '#dc2626', fontSize: 12, cursor: 'pointer', fontWeight: 600 }}
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div style={styles.divider}></div>

                  {/* ── RECEIPT & INVOICE COLOR THEME ── */}
                  <div style={styles.formGroup}>
                    <label style={styles.label}>
                      Receipt &amp; Invoice Color Theme
                    </label>
                    <p style={{ fontSize: '13px', color: '#64748b', marginTop: '-2px', marginBottom: '12px' }}>
                      Choose the color accents and styling for all customer receipts and printed invoices.
                    </p>
                    
                    <div className="settings-theme-grid">
                      {THEME_OPTIONS.map(opt => {
                        const isSelected = (formData.receipt_color || 'rose') === opt.id;
                        return (
                          <div
                            key={opt.id}
                            onClick={() => setFormData(prev => ({ ...prev, receipt_color: opt.id }))}
                            className="settings-theme-option"
                            style={{
                              border: isSelected ? `2px solid ${opt.primary}` : '1.5px solid #e2e8f0',
                              borderRadius: 0,
                              padding: '12px 14px',
                              cursor: 'pointer',
                              background: isSelected ? opt.light : '#ffffff',
                              transition: 'all 0.15s ease',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '12px',
                              boxShadow: isSelected ? '0 2px 8px rgba(0,0,0,0.08)' : 'none',
                              minWidth: 0,
                            }}
                          >
                            <div style={{
                              width: 34,
                              height: 34,
                              borderRadius: 0,
                              background: opt.primary,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#ffffff',
                              fontWeight: 800,
                              fontSize: '14px',
                              flexShrink: 0,
                              boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                            }}>
                              {isSelected ? <i className="fa-solid fa-check" aria-hidden="true" /> : ''}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>{opt.name}</div>
                              <div style={{ fontSize: '11px', color: '#64748b', lineHeight: 1.35 }}>{opt.description}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Live Preview Box */}
                    {(() => {
                      const previewTheme = getReceiptTheme(formData.receipt_color || 'rose');
                      return (
                        <div className="settings-theme-preview" style={{
                          border: '1.5px solid #e2e8f0',
                          borderRadius: 0,
                          padding: '16px',
                          background: '#f8fafc',
                          marginTop: '4px'
                        }}>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                            Live Preview &bull; {previewTheme.name}
                          </div>
                          <div style={{
                            background: '#ffffff',
                            border: '1px solid #cbd5e1',
                            borderRadius: 0,
                            padding: '14px',
                            maxWidth: '460px',
                            margin: '0 auto',
                            position: 'relative',
                            overflow: 'hidden'
                          }}>
                            <div style={{ textAlign: 'center', paddingBottom: '10px', borderBottom: `2px solid ${previewTheme.primary}` }}>
                              <div style={{ fontWeight: 800, fontSize: '16px', color: previewTheme.primary, wordBreak: 'break-word' }}>
                                {formData.name || 'Your Business Name'}
                              </div>
                              <div style={{
                                display: 'inline-block', marginTop: '6px', padding: '3px 12px',
                                background: previewTheme.light, border: `1px solid ${previewTheme.border}`,
                                borderRadius: 0, color: previewTheme.dark, fontSize: '11px', fontWeight: 700
                              }}>
                                RECEIPT &bull; PREVIEW
                              </div>
                            </div>
                            <div style={{ marginTop: '10px' }}>
                              <div style={{ background: previewTheme.dark, color: '#ffffff', padding: '6px 10px', borderRadius: 0, display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '11px', fontWeight: 700 }}>
                                <span>ITEM DESCRIPTION</span>
                                <span>TOTAL</span>
                              </div>
                              <div style={{ padding: '8px 10px', border: '1px solid #e2e8f0', borderTop: 'none', display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '12px', color: '#0f172a' }}>
                                <span>Sample Product Item</span>
                                <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>UGX 50,000</span>
                              </div>
                              <div style={{ background: previewTheme.light, padding: '8px 10px', borderRadius: 0, display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '12px', fontWeight: 800 }}>
                                <span style={{ color: previewTheme.dark }}>TOTAL:</span>
                                <span style={{ color: previewTheme.primary, whiteSpace: 'nowrap' }}>UGX 50,000</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: CONTACTS & LOCATION */}
            {activeTab === 'contacts' && (
              <div className="settings-section-card" data-testid="settings-contacts-edit" style={styles.sectionCard}>
                <div className="settings-card-header" style={styles.cardHeader}>
                  <h2 style={styles.cardTitle}>📞 Contact Numbers &amp; Address</h2>
                  <p style={styles.cardSubtitle}>
                    Provide customer support contact lines, official email, and physical shop location.
                  </p>
                </div>
                <div className="settings-card-body" style={styles.cardBody}>
                  <div className="settings-grid-2">
                    <div style={styles.formGroup}>
                      <label style={styles.label} htmlFor="email">
                        Official Business Email <span style={styles.required}>*</span>
                      </label>
                      <input
                        type="email"
                        id="email"
                        name="email"
                        value={formData.email}
                        onChange={handleInputChange}
                        style={styles.input}
                        required
                        placeholder="support@company.com"
                      />
                    </div>
                    <div style={styles.formGroup}>
                      <label style={styles.label} htmlFor="phone">
                        Primary Helpline Phone
                      </label>
                      <input
                        type="tel"
                        id="phone"
                        name="phone"
                        value={formData.phone || ''}
                        onChange={handleInputChange}
                        style={styles.input}
                        placeholder="+256 700 000 000"
                      />
                    </div>
                  </div>

                  <div style={styles.divider}></div>

                  {/* Multiple Contacts */}
                  <div style={styles.formGroup}>
                    <div className="settings-subhead-row">
                      <div style={{ minWidth: 0 }}>
                        <label style={styles.label}>Additional Contact Lines</label>
                        <p style={styles.fieldHelp}>Mobile, WhatsApp, Landline, or Office lines shown on invoices</p>
                      </div>
                      <div className="settings-subhead-action">
                        <Button 
                          type="button" 
                          variant="secondary" 
                          size="sm"
                          onClick={addContact}
                          icon="➕"
                        >
                          Add Contact
                        </Button>
                      </div>
                    </div>

                    {formData.contacts && formData.contacts.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {formData.contacts.map((contact, index) => (
                          <div key={index} className="settings-contact-row" data-testid={`settings-contact-row-${index}`}>
                            <select
                              aria-label={`Contact type ${index + 1}`}
                              value={contact.type || 'mobile'}
                              onChange={(e) => updateContact(index, 'type', e.target.value)}
                              className="settings-contact-type-select"
                              style={styles.input}
                            >
                              <option value="mobile">📱 Mobile</option>
                              <option value="whatsapp">💬 WhatsApp</option>
                              <option value="office">🏢 Office</option>
                              <option value="landline">☎️ Landline</option>
                              <option value="support">🛠️ Support</option>
                              <option value="other">📌 Other</option>
                            </select>
                            <input
                              type="tel"
                              aria-label={`Contact number ${index + 1}`}
                              value={contact.number || ''}
                              onChange={(e) => updateContact(index, 'number', e.target.value)}
                              className="settings-contact-number-input"
                              style={styles.input}
                              placeholder="+256 XXX XXX XXX"
                            />
                            <button
                              type="button"
                              onClick={() => removeContact(index)}
                              className="settings-contact-remove-btn"
                              style={styles.removeContactBtn}
                              title="Remove number"
                              aria-label={`Remove contact ${index + 1}`}
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={styles.emptyContacts}>
                        <span style={{ fontSize: 13, color: '#64748b' }}>
                          No extra contacts listed. Click &ldquo;Add Contact&rdquo; to add WhatsApp or department lines.
                        </span>
                      </div>
                    )}
                  </div>

                  <div style={styles.divider}></div>

                  <div className="settings-grid-2">
                    <div style={styles.formGroup}>
                      <label style={styles.label} htmlFor="address">
                        Physical Shop / Office Address
                      </label>
                      <textarea
                        id="address"
                        name="address"
                        value={formData.address || ''}
                        onChange={handleInputChange}
                        style={styles.textarea}
                        rows="3"
                        placeholder="e.g. Shop 311, Level 3, Kooki Tower, Kampala Uganda"
                      />
                    </div>
                    <div style={styles.formGroup}>
                      <label style={styles.label} htmlFor="website">
                        Business Website / Portal
                      </label>
                      <input
                        type="url"
                        id="website"
                        name="website"
                        value={formData.website || ''}
                        onChange={handleInputChange}
                        style={styles.input}
                        placeholder="https://www.yourdomain.com"
                      />
                      <p style={styles.fieldHelp}>Optional: Displayed on customer document footers.</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: INVOICING & REMITTANCE */}
            {activeTab === 'invoicing' && (
              <div className="settings-section-card" data-testid="settings-invoicing-edit" style={styles.sectionCard}>
                <div className="settings-card-header" style={styles.cardHeader}>
                  <h2 style={styles.cardTitle}>💳 Invoicing, Tax &amp; Remittance Details</h2>
                  <p style={styles.cardSubtitle}>
                    Configure Tax registration (TIN/VAT), bank accounts, and mobile money remittance autofilled on new invoices.
                  </p>
                </div>
                <div className="settings-card-body" style={styles.cardBody}>
                  {/* Tax ID & Terms */}
                  <div className="settings-grid-2">
                    <div style={styles.formGroup}>
                      <label style={styles.label} htmlFor="tin">
                        Tax Identification Number (TIN / VAT Reg)
                      </label>
                      <input
                        type="text"
                        id="tin"
                        name="tin"
                        value={formData.tin || ''}
                        onChange={handleInputChange}
                        style={styles.input}
                        placeholder="e.g. 1002345678"
                      />
                      <p style={styles.fieldHelp}>Printed under company header on official tax invoices.</p>
                    </div>
                    <div style={styles.formGroup}>
                      <label style={styles.label} htmlFor="payment_terms">
                        Default Payment Terms
                      </label>
                      <input
                        type="text"
                        id="payment_terms"
                        name="payment_terms"
                        value={formData.payment_terms || ''}
                        onChange={handleInputChange}
                        style={styles.input}
                        placeholder="e.g. Due upon receipt / Net 15 days"
                      />
                    </div>
                  </div>

                  <div style={styles.divider}></div>

                  {/* Bank Account Details */}
                  <div className="settings-edit-subbox">
                    <h3 className="settings-edit-subbox-title">
                      <i className="fa-solid fa-building-columns" aria-hidden="true" style={{ color: '#4f46e5' }} />
                      <span>Bank Wire / EFT Remittance</span>
                    </h3>
                    <div className="settings-grid-3">
                      <div style={styles.formGroup}>
                        <label style={styles.label} htmlFor="bank_name">
                          Bank Name
                        </label>
                        <input
                          type="text"
                          id="bank_name"
                          name="bank_name"
                          value={formData.bank_name || ''}
                          onChange={handleInputChange}
                          style={styles.input}
                          placeholder="e.g. ABSA Bank / Stanbic Bank"
                        />
                      </div>
                      <div style={styles.formGroup}>
                        <label style={styles.label} htmlFor="account_name">
                          Account Name
                        </label>
                        <input
                          type="text"
                          id="account_name"
                          name="account_name"
                          value={formData.account_name || ''}
                          onChange={handleInputChange}
                          style={styles.input}
                          placeholder="e.g. Zziwa & Sons Limited"
                        />
                      </div>
                      <div style={styles.formGroup}>
                        <label style={styles.label} htmlFor="account_number">
                          Account Number
                        </label>
                        <input
                          type="text"
                          id="account_number"
                          name="account_number"
                          value={formData.account_number || ''}
                          onChange={handleInputChange}
                          style={styles.input}
                          placeholder="e.g. 6008040719"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Mobile Money Details */}
                  <div className="settings-edit-subbox" style={{ marginTop: 16 }}>
                    <h3 className="settings-edit-subbox-title">
                      <i className="fa-solid fa-mobile-screen-button" aria-hidden="true" style={{ color: '#16a34a' }} />
                      <span>Mobile Money Merchant / Pay Remittance</span>
                    </h3>
                    <div className="settings-grid-2">
                      <div style={styles.formGroup}>
                        <label style={styles.label} htmlFor="mobile_money_number">
                          Mobile Money Number
                        </label>
                        <input
                          type="text"
                          id="mobile_money_number"
                          name="mobile_money_number"
                          value={formData.mobile_money_number || ''}
                          onChange={handleInputChange}
                          style={styles.input}
                          placeholder="e.g. +256 754 723 743"
                        />
                      </div>
                      <div style={styles.formGroup}>
                        <label style={styles.label} htmlFor="mobile_money_name">
                          Registered Merchant / Recipient Name
                        </label>
                        <input
                          type="text"
                          id="mobile_money_name"
                          name="mobile_money_name"
                          value={formData.mobile_money_name || ''}
                          onChange={handleInputChange}
                          style={styles.input}
                          placeholder="e.g. Zziwa & Sons"
                        />
                      </div>
                    </div>
                  </div>

                  <div style={styles.divider}></div>

                  {/* Invoice Footer Notes */}
                  <div style={styles.formGroup}>
                    <label style={styles.label} htmlFor="invoice_notes">
                      Default Invoice Footer Notes
                    </label>
                    <textarea
                      id="invoice_notes"
                      name="invoice_notes"
                      value={formData.invoice_notes || ''}
                      onChange={handleInputChange}
                      style={styles.textarea}
                      rows="3"
                      placeholder="e.g. Please quote invoice number as payment reference. Goods once sold cannot be returned without original receipt."
                    />
                    <p style={styles.fieldHelp}>Appears on the bottom instructions block of every invoice generated.</p>
                  </div>
                </div>
              </div>
            )}

            {/* Form Actions Footer */}
            <div className="settings-form-bottom-bar" style={styles.formBottomBar}>
              <div style={{ fontSize: 13, color: '#64748b' }}>
                Ensure changes are saved before navigating away.
              </div>
              <div className="settings-form-bottom-actions">
                <Button type="button" variant="secondary" onClick={handleCancel} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" loading={saving} icon="💾">
                  Save Changes
                </Button>
              </div>
            </div>
          </form>
        ) : (
          /* ══════════════════════════════════════════
             VIEW MODE (PER SELECTED SETTINGS CARD)
             ══════════════════════════════════════════ */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {activeTab === 'branding' && (
              <>
                {/* Hero Branding Banner */}
                <div className="settings-hero-card" style={styles.heroCard}>
                  <div className="settings-hero-row">
                    <div style={styles.heroLogoWrapper}>
                      <img
                        src={getAppLogoUrl(businessInfo)}
                        alt={businessInfo.name || 'Business logo'}
                        style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#ffffff', padding: 4 }}
                        onError={(e) => {
                          if (!e.currentTarget.src.endsWith(DEFAULT_APP_LOGO)) {
                            e.currentTarget.src = DEFAULT_APP_LOGO;
                          }
                        }}
                      />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <h2 style={styles.heroBusinessName}>{businessInfo.name || 'Business Name Not Set'}</h2>
                        {businessInfo.tin && (
                          <span style={styles.tinBadge}>TIN: {businessInfo.tin}</span>
                        )}
                      </div>
                      {businessInfo.tagline ? (
                        <p style={styles.heroTagline}>{businessInfo.tagline}</p>
                      ) : (
                        <p style={{ fontSize: 13, color: '#94a3b8', margin: '4px 0 0 0' }}>
                          No tagline configured. Click &ldquo;Edit Information&rdquo; to add a tagline or update your logo.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Official Digital Signature */}
                <div className="settings-info-card" style={styles.infoCard}>
                  <div className="settings-info-card-header" style={styles.infoCardHeader}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span style={{ fontSize: 18 }}>✍️</span>
                      <h3 style={styles.infoCardTitle}>Official Digital Signature</h3>
                    </div>
                    {getDocumentSignatureUrl(businessInfo) ? (
                      <span style={styles.badgeSuccess}>Active on Documents</span>
                    ) : (
                      <span style={styles.badgeWarning}>Not Configured</span>
                    )}
                  </div>
                  <div className="settings-info-card-body" style={styles.infoCardBody}>
                    {getDocumentSignatureUrl(businessInfo) ? (
                      <div style={styles.signatureSpecimenCard}>
                        <img
                          data-testid="settings-signature-preview-img"
                          src={getDocumentSignatureUrl(businessInfo)}
                          alt="Digital Signature"
                          style={{ maxHeight: 65, maxWidth: '100%', objectFit: 'contain', display: 'block', margin: '0 auto' }}
                        />
                        <div style={styles.sigSpecimenLine}></div>
                        <div style={styles.sigSpecimenLabel}>Authorized Signatory</div>
                        <p style={{ margin: '8px 0 0', fontSize: 11, color: '#64748b' }}>
                          Automatically embedded on invoices, quotations, and sales receipts across all devices.
                        </p>
                      </div>
                    ) : (
                      <div style={styles.emptySpecimenBox}>
                        <span style={{ fontSize: 24, marginBottom: 4 }}>📝</span>
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>
                          No digital signature uploaded
                        </span>
                        <p style={{ margin: '4px 0 0', fontSize: 11, color: '#94a3b8' }}>
                          Click &ldquo;Edit Information&rdquo; to upload or draw your authorized signature.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Receipt & Invoice Color Theme */}
                <div className="settings-info-card" style={styles.infoCard}>
                  <div className="settings-info-card-header" style={styles.infoCardHeader}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span style={{ fontSize: 18 }}>🎨</span>
                      <h3 style={styles.infoCardTitle}>Receipt &amp; Invoice Color Theme</h3>
                    </div>
                    <span style={styles.badgeSecondary}>Document Styling</span>
                  </div>
                  <div className="settings-info-card-body" style={styles.infoCardBody}>
                    {(() => {
                      const currentTheme = getReceiptTheme(businessInfo.receipt_color || 'rose');
                      return (
                        <div className="settings-theme-active-chip" style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 10px', padding: '10px 14px', borderRadius: 0, background: currentTheme.light, border: `1.5px solid ${currentTheme.border}`, maxWidth: '100%', boxSizing: 'border-box' }}>
                          <span style={{ width: 14, height: 14, borderRadius: 0, background: currentTheme.primary, display: 'inline-block', flexShrink: 0 }}></span>
                          <span style={{ fontWeight: 700, color: currentTheme.dark, fontSize: '13px' }}>{currentTheme.name}</span>
                          <span style={{ fontSize: '12px', color: '#64748b' }}>— {currentTheme.description}</span>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'contacts' && (
              <div className="settings-contacts-view" data-testid="settings-contacts-view" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                {/* Quick Contact Overview Strip */}
                <div className="settings-contact-summary-strip" data-testid="settings-contact-summary">
                  <div className="settings-contact-stat-tile" style={{ borderTop: '3px solid #0891b2' }}>
                    <div className="settings-contact-stat-icon" style={{ background: '#ecfeff', color: '#0891b2', borderColor: '#a5f3fc' }}>
                      <i className="fa-solid fa-phone" aria-hidden="true" />
                    </div>
                    <div className="settings-contact-stat-copy">
                      <span className="settings-contact-stat-label">Primary Helpline</span>
                      {businessInfo.phone ? (
                        <a href={`tel:${businessInfo.phone}`} className="settings-contact-stat-value settings-contact-link">
                          {businessInfo.phone}
                        </a>
                      ) : (
                        <span className="settings-contact-stat-empty">Not configured</span>
                      )}
                    </div>
                  </div>

                  <div className="settings-contact-stat-tile" style={{ borderTop: '3px solid #4f46e5' }}>
                    <div className="settings-contact-stat-icon" style={{ background: '#eef2ff', color: '#4f46e5', borderColor: '#c7d2fe' }}>
                      <i className="fa-solid fa-envelope" aria-hidden="true" />
                    </div>
                    <div className="settings-contact-stat-copy">
                      <span className="settings-contact-stat-label">Official Email</span>
                      {businessInfo.email ? (
                        <a href={`mailto:${businessInfo.email}`} className="settings-contact-stat-value settings-contact-link">
                          {businessInfo.email}
                        </a>
                      ) : (
                        <span className="settings-contact-stat-empty">Not configured</span>
                      )}
                    </div>
                  </div>

                  <div className="settings-contact-stat-tile" style={{ borderTop: '3px solid #16a34a' }}>
                    <div className="settings-contact-stat-icon" style={{ background: '#f0fdf4', color: '#16a34a', borderColor: '#bbf7d0' }}>
                      <i className="fa-solid fa-headset" aria-hidden="true" />
                    </div>
                    <div className="settings-contact-stat-copy">
                      <span className="settings-contact-stat-label">Additional Lines</span>
                      <span className="settings-contact-stat-value">
                        {businessInfo.contacts && businessInfo.contacts.length > 0
                          ? `${businessInfo.contacts.length} ${businessInfo.contacts.length === 1 ? 'Extra Line' : 'Extra Lines'}`
                          : 'Primary Line Only'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="settings-view-grid">
                  {/* Contact Directory */}
                  <div className="settings-info-card" style={{ ...styles.infoCard, borderTop: '3px solid #0891b2' }}>
                    <div className="settings-info-card-header" style={styles.infoCardHeader}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <span className="settings-card-fa-badge" style={{ background: '#ecfeff', color: '#0891b2', borderColor: '#a5f3fc' }}>
                          <i className="fa-solid fa-address-book" aria-hidden="true" />
                        </span>
                        <h3 style={styles.infoCardTitle}>Contacts &amp; Phone Lines</h3>
                      </div>
                      <span style={styles.badgeSecondary}>Customer Reach</span>
                    </div>
                    <div className="settings-info-card-body" style={styles.infoCardBody}>
                      <div className="settings-detail-list">
                        <div className="settings-detail-item">
                          <span className="settings-detail-item-label">
                            <i className="fa-solid fa-phone" aria-hidden="true" style={{ color: '#0891b2' }} /> Primary Phone
                          </span>
                          <span className="settings-detail-item-value">
                            {businessInfo.phone || <span className="settings-muted-placeholder">Not added yet</span>}
                          </span>
                        </div>

                        <div className="settings-detail-item">
                          <span className="settings-detail-item-label">
                            <i className="fa-solid fa-envelope" aria-hidden="true" style={{ color: '#4f46e5' }} /> Official Email
                          </span>
                          <span className="settings-detail-item-value">
                            {businessInfo.email || <span className="settings-muted-placeholder">Not added yet</span>}
                          </span>
                        </div>

                        <div className="settings-detail-item settings-detail-item-block">
                          <span className="settings-detail-item-label">
                            <i className="fa-solid fa-list-ul" aria-hidden="true" style={{ color: '#16a34a' }} /> Additional Contact Lines
                          </span>
                          {businessInfo.contacts && businessInfo.contacts.length > 0 ? (
                            <div className="settings-contact-lines-list">
                              {businessInfo.contacts.map((c, idx) => {
                                const channelMeta =
                                  c.type === 'whatsapp'
                                    ? { icon: 'fa-brands fa-whatsapp', label: 'WhatsApp', color: '#16a34a' }
                                    : c.type === 'office'
                                    ? { icon: 'fa-solid fa-building', label: 'Office', color: '#4f46e5' }
                                    : c.type === 'landline'
                                    ? { icon: 'fa-solid fa-phone-office', label: 'Landline', color: '#0891b2' }
                                    : c.type === 'support'
                                    ? { icon: 'fa-solid fa-headset', label: 'Support', color: '#d97706' }
                                    : { icon: 'fa-solid fa-mobile-screen', label: 'Mobile', color: '#0f172a' };

                                return (
                                  <div key={idx} className="settings-contact-line-pill">
                                    <span className="settings-contact-line-type" style={{ color: channelMeta.color }}>
                                      <i className={channelMeta.icon} aria-hidden="true" />
                                      <span>{channelMeta.label}</span>
                                    </span>
                                    <span className="settings-contact-line-num">{c.number || '—'}</span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="settings-empty-inline">
                              No additional phone or WhatsApp lines configured.
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Physical Location & Online Presence */}
                  <div className="settings-info-card" style={{ ...styles.infoCard, borderTop: '3px solid #4f46e5' }}>
                    <div className="settings-info-card-header" style={styles.infoCardHeader}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <span className="settings-card-fa-badge" style={{ background: '#eef2ff', color: '#4f46e5', borderColor: '#c7d2fe' }}>
                          <i className="fa-solid fa-location-dot" aria-hidden="true" />
                        </span>
                        <h3 style={styles.infoCardTitle}>Location &amp; Website</h3>
                      </div>
                      <span style={styles.badgeSecondary}>Storefront Info</span>
                    </div>
                    <div className="settings-info-card-body" style={styles.infoCardBody}>
                      <div className="settings-detail-list">
                        <div className="settings-detail-item settings-detail-item-block">
                          <span className="settings-detail-item-label">
                            <i className="fa-solid fa-map-location-dot" aria-hidden="true" style={{ color: '#4f46e5' }} /> Shop / Office Address
                          </span>
                          {businessInfo.address ? (
                            <div className="settings-address-box">
                              {businessInfo.address}
                            </div>
                          ) : (
                            <div className="settings-empty-inline">
                              No physical shop or office address configured yet.
                            </div>
                          )}
                        </div>

                        <div className="settings-detail-item settings-detail-item-block">
                          <span className="settings-detail-item-label">
                            <i className="fa-solid fa-globe" aria-hidden="true" style={{ color: '#0891b2' }} /> Business Website
                          </span>
                          {businessInfo.website ? (
                            <a
                              href={businessInfo.website.startsWith('http') ? businessInfo.website : `https://${businessInfo.website}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="settings-website-pill"
                            >
                              <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" />
                              <span>{businessInfo.website}</span>
                            </a>
                          ) : (
                            <div className="settings-empty-inline">
                              No website URL added yet.
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'invoicing' && (
              <div className="settings-info-card" data-testid="settings-invoicing-view" style={{ ...styles.infoCard, borderTop: '3px solid #16a34a' }}>
                <div className="settings-info-card-header" style={styles.infoCardHeader}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span className="settings-card-fa-badge" style={{ background: '#f0fdf4', color: '#16a34a', borderColor: '#bbf7d0' }}>
                      <i className="fa-solid fa-file-invoice-dollar" aria-hidden="true" />
                    </span>
                    <h3 style={styles.infoCardTitle}>Invoicing, Tax &amp; Payment Remittances</h3>
                  </div>
                  <span style={styles.badgeSecondary}>Customer Payment Info</span>
                </div>
                <div className="settings-info-card-body" style={styles.infoCardBody}>
                  <div className="settings-grid-3">
                    <div className="settings-remittance-card" style={{ ...styles.remittanceBox, borderTop: '3px solid #4f46e5' }}>
                      <div className="settings-remittance-head">
                        <i className="fa-solid fa-building-columns" aria-hidden="true" style={{ color: '#4f46e5' }} />
                        <span>Bank Account</span>
                      </div>
                      <div style={styles.remittanceItem}>
                        <strong>Bank:</strong> {businessInfo.bank_name || 'Not configured'}
                      </div>
                      <div style={styles.remittanceItem}>
                        <strong>Account Name:</strong> {businessInfo.account_name || '—'}
                      </div>
                      <div style={styles.remittanceItem}>
                        <strong>Account Number:</strong>{' '}
                        <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: '#0f172a' }}>
                          {businessInfo.account_number || '—'}
                        </span>
                      </div>
                    </div>

                    <div className="settings-remittance-card" style={{ ...styles.remittanceBox, borderTop: '3px solid #16a34a' }}>
                      <div className="settings-remittance-head">
                        <i className="fa-solid fa-mobile-screen-button" aria-hidden="true" style={{ color: '#16a34a' }} />
                        <span>Mobile Money</span>
                      </div>
                      <div style={styles.remittanceItem}>
                        <strong>Number:</strong> {businessInfo.mobile_money_number || 'Not configured'}
                      </div>
                      <div style={styles.remittanceItem}>
                        <strong>Merchant Name:</strong> {businessInfo.mobile_money_name || '—'}
                      </div>
                    </div>

                    <div className="settings-remittance-card" style={{ ...styles.remittanceBox, borderTop: '3px solid #0891b2' }}>
                      <div className="settings-remittance-head">
                        <i className="fa-solid fa-scale-balanced" aria-hidden="true" style={{ color: '#0891b2' }} />
                        <span>Terms &amp; Tax</span>
                      </div>
                      <div style={styles.remittanceItem}>
                        <strong>TIN / VAT:</strong> {businessInfo.tin || '—'}
                      </div>
                      <div style={styles.remittanceItem}>
                        <strong>Terms:</strong> {businessInfo.payment_terms || 'Due upon receipt'}
                      </div>
                    </div>
                  </div>

                  {businessInfo.invoice_notes && (
                    <div style={styles.notesBox}>
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>Default Notes: </span>
                      {businessInfo.invoice_notes}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div style={styles.footerNote}>
              <span>
                Last updated: {businessInfo.updated_at ? formatDateTime(businessInfo.updated_at, 'Recently') : 'Recently'}
              </span>
              {activeTab !== 'contacts' && (
                <span>All business updates reflect across dashboard headers, receipts, and invoices.</span>
              )}
            </div>
          </div>
        )
      )}

      {/* ══════════════════════════════════════════
          TAB: SUBSCRIPTION & BILLING (NEXUMPAY)
         ══════════════════════════════════════════ */}
      {activeTab === 'subscription' && (
        <div
          className="settings-section-card settings-sub-shell"
          data-testid="settings-subscription-view"
          style={styles.sectionCard}
        >
          <div className="settings-card-header settings-sub-header" style={styles.cardHeader}>
            <div className="settings-sub-header-top">
              <div className="settings-sub-title-block">
                <span className="settings-card-fa-badge" style={{ background: '#fffbeb', color: '#d97706', borderColor: '#fde68a', marginTop: 2 }}>
                  <i className="fa-solid fa-crown" aria-hidden="true" />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h2 style={styles.cardTitle}>Subscription &amp; Billing (NexumPay)</h2>
                  <p style={styles.cardSubtitle}>
                    Upgrade or renew your Catalog Plus subscription instantly with MTN Mobile Money or Airtel Money.
                  </p>
                </div>
              </div>

              <div className="settings-sub-status-row">
                <span
                  data-testid="settings-current-tier-badge"
                  className="settings-sub-status-badge"
                  style={{
                    borderRadius: 0,
                    background: isExpired ? '#fef2f2' : activeStatus === 'ACTIVE' ? '#ecfdf5' : '#fef3c7',
                    color: isExpired ? '#b91c1c' : activeStatus === 'ACTIVE' ? '#047857' : '#92400e',
                    border: isExpired ? '1px solid #fecaca' : activeStatus === 'ACTIVE' ? '1px solid #a7f3d0' : '1px solid #fde68a',
                  }}
                >
                  <i
                    className={isExpired ? 'fa-solid fa-lock' : 'fa-solid fa-circle-check'}
                    aria-hidden="true"
                    style={{ fontSize: 11 }}
                  />
                  <span>Current Tier: {getPlanDisplayName({ subscription_plan: activePlanKey, subscription_status: businessInfo.subscription_status }).toUpperCase()} ({activeStatus})</span>
                </span>
                {remainingSubscriptionDays > 0 && (
                  <span
                    data-testid="settings-remaining-days"
                    className="settings-sub-status-badge"
                    style={{
                      borderRadius: 0,
                      background: '#eef2ff',
                      color: '#3730a3',
                      border: '1px solid #c7d2fe',
                    }}
                  >
                    <i className="fa-regular fa-clock" aria-hidden="true" style={{ fontSize: 11 }} />
                    <span>
                      {remainingSubscriptionDays} {remainingSubscriptionDays === 1 ? 'day' : 'days'} left
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="settings-sub-body">
            {/* Billing Cycle Toggle */}
            <div className="settings-sub-cycle-bar">
              <div className="settings-sub-cycle-copy">
                Select a plan below to open <strong>NexumPay Checkout</strong> and authorize payment on your phone.
              </div>
              <div className="settings-sub-cycle-toggle" data-testid="settings-billing-cycle-toggle">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`settings-sub-cycle-btn ${billingCycle === 'monthly' ? 'active' : ''}`}
                  style={{ borderRadius: 0 }}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`settings-sub-cycle-btn ${billingCycle === 'annual' ? 'active' : ''}`}
                  style={{ borderRadius: 0 }}
                >
                  Annual (Save 16%)
                </button>
              </div>
            </div>

            <div className="settings-sub-plans-grid" data-testid="settings-sub-plans-grid">
              {Object.values(NEXUMPAY_PLANS).map((plan) => {
                const isCurrent = !isExpired && activePlanKey === plan.id && activeStatus === 'ACTIVE';
                const price = billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;
                const topAccent = isCurrent
                  ? '#059669'
                  : plan.id === 'business_plus'
                    ? '#800020'
                    : '#071629';

                return (
                  <div
                    key={plan.id}
                    className={`settings-sub-plan-card ${isCurrent ? 'is-current' : ''}`}
                    data-testid={`settings-plan-card-${plan.id}`}
                    style={{
                      border: isCurrent
                        ? '1.5px solid #059669'
                        : plan.id === 'business_max'
                          ? '1.5px solid #071629'
                          : '1px solid #cbd5e1',
                      borderTop: `3px solid ${topAccent}`,
                      borderRadius: 0,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="settings-sub-plan-eyebrow">
                        <span className="settings-sub-plan-badge">{plan.badge}</span>
                        {isCurrent && (
                          <span className="settings-sub-active-pill" style={{ borderRadius: 0 }}>
                            Active Plan
                          </span>
                        )}
                      </div>
                      <h3 className="settings-sub-plan-name">{plan.name}</h3>
                      <p className="settings-sub-plan-tagline">{plan.tagline}</p>

                      <div className="settings-sub-price-row">
                        <span className="settings-sub-price-amount">{formatUgx(price)}</span>
                        <span className="settings-sub-price-period">
                          {billingCycle === 'annual' ? '/ year' : '/ month'}
                        </span>
                      </div>

                      <ul className="settings-sub-features">
                        {plan.features.slice(0, 5).map((feat, i) => (
                          <li key={i} className="settings-sub-feature-item">
                            <i className="fa-solid fa-check" aria-hidden="true" style={{ color: '#059669', fontSize: 11, marginTop: 3, flexShrink: 0 }} />
                            <span style={{ minWidth: 0, wordBreak: 'break-word' }}>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => setCheckoutPlan(plan.id)}
                      className="settings-sub-cta-btn"
                      style={{
                        background: plan.id === 'business_plus' ? '#800020' : '#071629',
                        color: '#ffffff',
                        borderRadius: 0,
                      }}
                    >
                      {isCurrent ? `Renew ${plan.name} via NexumPay` : `Subscribe to ${plan.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* NexumPay Checkout Modal */}
      <NexumPayCheckoutModal
        isOpen={Boolean(checkoutPlan)}
        isModal={true}
        initialPlanId={checkoutPlan || 'business'}
        initialBillingCycle={billingCycle}
        currentTenant={effectiveTenant}
        prefillCustomer={{
          name: user?.name || businessInfo.name || '',
          email: businessInfo.email || user?.email || '',
          businessName: businessInfo.name || user?.tenant?.name || '',
          phone: businessInfo.phone || user?.tenant?.phone || '',
        }}
        onClose={() => setCheckoutPlan(null)}
        onPaymentSuccess={handleSubscriptionSuccess}
      />
    </div>
  );
}

// ── MODERN AESTHETIC STYLES ──
const styles = {
  container: {
    padding: '28px 24px',
    maxWidth: '1020px',
    width: '100%',
    boxSizing: 'border-box',
    margin: '0 auto',
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    color: '#0f172a',
  },
  loadingCard: {
    padding: '60px 20px',
    textAlign: 'center',
    background: '#ffffff',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingSpinner: {
    width: '36px',
    height: '36px',
    border: '3px solid #e2e8f0',
    borderTop: '3px solid #4f46e5',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  },
  settingsHero: {
    background: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 100%)',
    borderRadius: 0,
    padding: '28px 32px',
    marginBottom: '26px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    boxShadow: '0 4px 24px rgba(15,23,42,0.14)',
  },
  settingsHeroEyebrow: {
    margin: '0 0 4px',
    fontSize: '11px',
    fontWeight: '700',
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
  },
  settingsHeroTitle: {
    margin: '0 0 6px',
    fontSize: '24px',
    fontWeight: '700',
    color: '#f8fafc',
    letterSpacing: '-0.3px',
  },
  settingsHeroSubtitle: {
    margin: 0,
    fontSize: '13.5px',
    color: '#cbd5e1',
    lineHeight: 1.5,
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: '20px',
    gap: '16px',
    flexWrap: 'wrap',
  },
  title: {
    fontSize: '26px',
    fontWeight: '800',
    color: '#0f172a',
    margin: 0,
    letterSpacing: '-0.02em',
  },
  headerBadge: {
    background: '#ede9fe',
    color: '#5b21b6',
    fontSize: '11px',
    fontWeight: '700',
    padding: '3px 9px',
    borderRadius: '12px',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  },
  ownerBadge: {
    background: '#fef3c7',
    color: '#92400e',
    fontSize: '11px',
    fontWeight: '700',
    padding: '3px 9px',
    borderRadius: '12px',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    border: '1px solid #fde68a',
  },
  subtitle: {
    fontSize: '14px',
    color: '#64748b',
    margin: '6px 0 0 0',
  },
  tabBar: {
    display: 'flex',
    gap: '8px',
    marginBottom: '22px',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '8px',
    overflowX: 'auto',
  },
  tabButton: {
    background: 'transparent',
    border: 'none',
    padding: '9px 16px',
    fontSize: '14px',
    fontWeight: '600',
    color: '#64748b',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    whiteSpace: 'nowrap',
  },
  tabButtonActive: {
    background: '#4f46e5',
    border: 'none',
    padding: '9px 16px',
    fontSize: '14px',
    fontWeight: '600',
    color: '#ffffff',
    borderRadius: '8px',
    cursor: 'pointer',
    boxShadow: '0 2px 4px rgba(79, 70, 229, 0.2)',
    whiteSpace: 'nowrap',
  },
  tabButtonModules: {
    background: 'transparent',
    border: '1.5px dashed #cbd5e1',
    padding: '8px 16px',
    fontSize: '14px',
    fontWeight: '700',
    color: '#475569',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    whiteSpace: 'nowrap',
  },
  tabButtonActiveModules: {
    background: '#0f172a',
    border: '1.5px solid #0f172a',
    padding: '8px 16px',
    fontSize: '14px',
    fontWeight: '700',
    color: '#ffffff',
    borderRadius: '8px',
    cursor: 'pointer',
    boxShadow: '0 2px 6px rgba(15, 23, 42, 0.25)',
    whiteSpace: 'nowrap',
  },
  sectionCard: {
    background: '#ffffff',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
    overflow: 'hidden',
    marginBottom: '20px',
  },
  cardHeader: {
    padding: '20px 24px',
    borderBottom: '1px solid #f1f5f9',
    background: '#fafafa',
  },
  cardTitle: {
    fontSize: '17px',
    fontWeight: '700',
    color: '#0f172a',
    margin: '0 0 4px 0',
  },
  cardSubtitle: {
    fontSize: '13px',
    color: '#64748b',
    margin: 0,
  },
  cardBody: {
    padding: '24px',
  },
  grid2: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
    gap: '18px',
  },
  grid3: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '16px',
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    minWidth: 0,
  },
  label: {
    fontSize: '13px',
    fontWeight: '600',
    color: '#334155',
  },
  required: {
    color: '#dc2626',
    fontWeight: '700',
  },
  input: {
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    padding: '9px 13px',
    borderRadius: 0,
    border: '1px solid #cbd5e1',
    fontSize: '14px',
    color: '#0f172a',
    backgroundColor: '#ffffff',
    outline: 'none',
    transition: 'border-color 0.15s ease',
  },
  textarea: {
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    padding: '10px 13px',
    borderRadius: 0,
    border: '1px solid #cbd5e1',
    fontSize: '14px',
    color: '#0f172a',
    backgroundColor: '#ffffff',
    outline: 'none',
    fontFamily: 'inherit',
    lineHeight: 1.5,
  },
  fieldHelp: {
    fontSize: '12px',
    color: '#64748b',
    margin: '2px 0 0 0',
  },
  divider: {
    height: '1px',
    background: '#e2e8f0',
    margin: '20px 0',
  },
  assetBlock: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  assetPreviewRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '20px',
    flexWrap: 'wrap',
  },
  logoPreviewBox: {
    width: '100px',
    height: '100px',
    borderRadius: 0,
    border: '1.5px dashed #cbd5e1',
    background: '#f8fafc',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '8px',
    overflow: 'hidden',
  },
  placeholderAsset: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileButton: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 16px',
    borderRadius: 0,
    background: '#f1f5f9',
    color: '#1e293b',
    fontSize: '13px',
    fontWeight: '600',
    border: '1px solid #cbd5e1',
    cursor: 'pointer',
    width: 'fit-content',
    transition: 'all 0.15s ease',
  },
  removeAssetBtn: {
    background: 'transparent',
    border: 'none',
    color: '#dc2626',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer',
    textAlign: 'left',
    padding: '2px 0',
    width: 'fit-content',
  },
  badgePrimary: {
    fontSize: '10px',
    fontWeight: '700',
    background: '#ede9fe',
    color: '#6d28d9',
    padding: '2px 7px',
    borderRadius: 0,
    textTransform: 'uppercase',
  },
  subTab: {
    background: '#f8fafc',
    border: '1px solid #cbd5e1',
    color: '#475569',
    padding: '6px 14px',
    fontSize: '12px',
    fontWeight: '600',
    borderRadius: 0,
    cursor: 'pointer',
  },
  subTabActive: {
    background: '#0f172a',
    border: '1px solid #0f172a',
    color: '#ffffff',
    padding: '6px 14px',
    fontSize: '12px',
    fontWeight: '600',
    borderRadius: 0,
    cursor: 'pointer',
  },
  sigUploadContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: '20px',
    flexWrap: 'wrap',
    background: '#f8fafc',
    padding: '16px',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
  },
  sigPreviewBox: {
    minWidth: '220px',
    maxWidth: '100%',
    height: '110px',
    borderRadius: 0,
    border: '1px solid #cbd5e1',
    background: '#ffffff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '12px',
    boxSizing: 'border-box',
  },
  sigSpecimenLine: {
    borderBottom: '1.5px solid #94a3b8',
    width: '160px',
    margin: '4px auto 2px',
  },
  sigSpecimenLabel: {
    fontSize: '10px',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    color: '#64748b',
    fontWeight: '700',
  },
  canvasContainer: {
    background: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: 0,
    padding: '16px',
    boxSizing: 'border-box',
    maxWidth: '100%',
  },
  canvasSmallBtn: {
    background: '#ffffff',
    border: '1px solid #cbd5e1',
    color: '#475569',
    fontSize: '12px',
    fontWeight: '600',
    padding: '4px 10px',
    borderRadius: 0,
    cursor: 'pointer',
  },
  canvasApplyBtn: {
    background: '#16a34a',
    border: '1px solid #16a34a',
    color: '#ffffff',
    fontSize: '12px',
    fontWeight: '600',
    padding: '4px 12px',
    borderRadius: 0,
    cursor: 'pointer',
  },
  canvasWrapper: {
    position: 'relative',
    background: '#ffffff',
    borderRadius: 0,
    border: '1.5px solid #cbd5e1',
    display: 'block',
    width: '100%',
    maxWidth: '440px',
    cursor: 'crosshair',
    overflow: 'hidden',
    boxSizing: 'border-box',
  },
  canvas: {
    display: 'block',
    width: '100%',
    height: '140px',
    touchAction: 'none',
  },
  canvasBaseline: {
    position: 'absolute',
    bottom: '30px',
    left: '20px',
    right: '20px',
    height: '1px',
    background: '#cbd5e1',
    pointerEvents: 'none',
  },
  contactRow: {
    display: 'flex',
    gap: '10px',
    alignItems: 'center',
  },
  removeContactBtn: {
    background: '#fee2e2',
    color: '#dc2626',
    border: 'none',
    width: '36px',
    height: '36px',
    borderRadius: 0,
    cursor: 'pointer',
    fontSize: '14px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    transition: 'all 0.15s ease',
  },
  emptyContacts: {
    padding: '16px',
    background: '#f8fafc',
    border: '1px dashed #cbd5e1',
    borderRadius: 0,
    textAlign: 'center',
  },
  formBottomBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '12px',
    padding: '16px 20px',
    background: '#ffffff',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
    boxShadow: '0 2px 4px rgba(0,0,0,0.03)',
  },

  /* ── VIEW MODE STYLES ── */
  heroCard: {
    background: '#ffffff',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
    padding: '24px',
    boxShadow: '0 2px 5px rgba(0,0,0,0.03)',
  },
  heroLogoWrapper: {
    width: '90px',
    height: '90px',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
    background: '#f8fafc',
    padding: '6px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroLogoPlaceholder: {
    fontSize: '32px',
    fontWeight: '900',
    color: '#4f46e5',
  },
  heroBusinessName: {
    fontSize: '22px',
    fontWeight: '800',
    color: '#0f172a',
    margin: 0,
  },
  tinBadge: {
    background: '#f1f5f9',
    color: '#334155',
    border: '1px solid #cbd5e1',
    fontSize: '11px',
    fontWeight: '700',
    padding: '2px 8px',
    borderRadius: 0,
    fontVariantNumeric: 'tabular-nums',
  },
  heroTagline: {
    fontSize: '13px',
    color: '#64748b',
    margin: '4px 0 10px 0',
    fontStyle: 'italic',
  },
  heroContactRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px',
  },
  heroContactChip: {
    fontSize: '12px',
    color: '#334155',
    background: '#f8fafc',
    border: '1px solid #e2e8f0',
    padding: '4px 10px',
    borderRadius: '6px',
  },
  heroWebsiteLink: {
    fontSize: '12px',
    color: '#4f46e5',
    background: '#eef2ff',
    border: '1px solid #c7d2fe',
    padding: '4px 10px',
    borderRadius: '6px',
    textDecoration: 'none',
    fontWeight: '600',
  },
  viewGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gap: '20px',
  },
  infoCard: {
    background: '#ffffff',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
    overflow: 'hidden',
    boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
  },
  infoCardHeader: {
    padding: '16px 20px',
    borderBottom: '1px solid #f1f5f9',
    background: '#fafafa',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  infoCardTitle: {
    fontSize: '15px',
    fontWeight: '700',
    color: '#0f172a',
    margin: 0,
  },
  infoCardBody: {
    padding: '20px',
  },
  badgeSuccess: {
    background: '#ecfdf5',
    color: '#065f46',
    border: '1px solid #a7f3d0',
    fontSize: '11px',
    fontWeight: '700',
    padding: '2px 8px',
    borderRadius: 0,
  },
  badgeWarning: {
    background: '#fffbeb',
    color: '#92400e',
    border: '1px solid #fde68a',
    fontSize: '11px',
    fontWeight: '700',
    padding: '2px 8px',
    borderRadius: 0,
  },
  badgeSecondary: {
    background: '#f1f5f9',
    color: '#475569',
    fontSize: '11px',
    fontWeight: '600',
    padding: '2px 8px',
    borderRadius: 0,
  },
  signatureSpecimenCard: {
    background: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: 0,
    padding: '16px',
    textAlign: 'center',
  },
  emptySpecimenBox: {
    padding: '24px 16px',
    borderRadius: 0,
    border: '1.5px dashed #cbd5e1',
    background: '#f8fafc',
    textAlign: 'center',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  specRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: '13px',
    padding: '6px 0',
    borderBottom: '1px solid #f8fafc',
  },
  specLabel: {
    color: '#64748b',
    fontWeight: '500',
  },
  specValue: {
    color: '#0f172a',
    fontWeight: '600',
    textAlign: 'right',
  },
  contactTag: {
    fontSize: '12px',
    color: '#334155',
    background: '#f1f5f9',
    padding: '3px 8px',
    borderRadius: '6px',
    fontWeight: '500',
  },
  remittanceBox: {
    background: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: 0,
    padding: '14px',
  },
  remittanceTitle: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: '8px',
  },
  remittanceItem: {
    fontSize: '12px',
    color: '#475569',
    lineHeight: 1.6,
  },
  notesBox: {
    marginTop: '16px',
    padding: '12px 14px',
    borderRadius: 0,
    background: '#eff6ff',
    border: '1px solid #bfdbfe',
    fontSize: '12.5px',
    color: '#1e40af',
    lineHeight: 1.55,
    wordBreak: 'break-word',
  },
  footerNote: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: '12px',
    color: '#94a3b8',
    padding: '8px 4px',
    flexWrap: 'wrap',
    gap: '8px',
  },

  /* ── MODULE MANAGEMENT STYLES ── */
  modulesHeaderCard: {
    background: '#ffffff',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
    padding: '20px 24px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
  },
  moduleGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
    gap: '16px',
  },
  moduleCard: {
    borderRadius: 0,
    border: '1.5px solid #e2e8f0',
    padding: '18px 20px',
    transition: 'all 0.2s ease',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  moduleIconBox: {
    width: '44px',
    height: '44px',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  moduleCategoryTag: {
    display: 'inline-block',
    fontSize: '10px',
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    marginTop: '2px',
  },
  coreSystemBox: {
    background: '#f8fafc',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
    padding: '16px 20px',
  },
};
