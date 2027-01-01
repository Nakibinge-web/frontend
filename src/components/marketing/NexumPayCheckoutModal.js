import React, { useState, useEffect, useRef, useCallback } from 'react';
import { navigateTo } from '../../utils/navigation';
import { CheckIcon, ArrowRightIcon } from './Icons';
import { API_URL as API } from '../../config/api';
import { formatDateTime } from '../../utils/dateFormat';
import {
  computeExtendedSubscriptionExpiry,
  getDurationDays,
  getRemainingSubscriptionDays,
  isTenantSubscriptionExpired,
  normalizePlanKey,
} from '../../utils/subscription';

function getStoredAuthToken() {
  if (typeof window === 'undefined') return null;
  try {
    const token = localStorage.getItem('token');
    return token && String(token).trim() ? String(token).trim() : null;
  } catch {
    return null;
  }
}

function buildPaymentAuthHeaders(extra = {}) {
  const token = getStoredAuthToken();
  const headers = {
    Accept: 'application/json',
    ...extra,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function formatPaymentErrorMessage(rawMessage) {
  const clean = String(rawMessage || '').trim();
  if (!clean) {
    return 'Your payment failed. Please try again later.';
  }
  if (/try again later/i.test(clean)) {
    return clean;
  }
  return `${clean.replace(/[.\s]+$/, '')}. Please try again later.`;
}

export const NEXUMPAY_PLANS = {
  business: {
    id: 'business',
    name: 'Business Plan',
    badge: 'Essential Suite',
    tagline: 'Core inventory and POS operations for small shops and startups.',
    monthlyPrice: 30000,
    annualMonthlyRate: 25000,
    annualPrice: 300000,
    features: [
      'Up to 500 products',
      '10 users (1 owner and 9 other users)',
      'Point of sale (POS) terminal',
      'Products, Stock & Categories',
      'Sales History, Purchases & Movements',
      'Reports',
    ],
  },
  business_plus: {
    id: 'business_plus',
    name: 'Business Plus',
    badge: 'Growing Teams',
    tagline: 'For growing stores managing customers, suppliers, and documents.',
    monthlyPrice: 50000,
    annualMonthlyRate: 41667,
    annualPrice: 500000,
    features: [
      'Up to 1,000 products',
      '20 user accounts for one business',
      'All features in Business',
      'Customers & Suppliers',
      'Documents (Invoices and Quotations)',
    ],
  },
  business_max: {
    id: 'business_max',
    name: 'Business Max',
    badge: 'Most Popular',
    tagline: 'Unlimited products, users, and built-in AI assistant insights.',
    monthlyPrice: 100000,
    annualMonthlyRate: 83333,
    annualPrice: 1000000,
    features: [
      'Unlimited products',
      'Unlimited users',
      'All features in Business Plus',
      'AI Assistant',
    ],
  },
};

export function formatUgx(amount) {
  return 'UGX ' + Number(amount || 0).toLocaleString('en-US');
}

export function detectUgandanNetwork(phoneInput, fallbackNetwork = 'mtn') {
  const digits = String(phoneInput || '').replace(/[^0-9]/g, '');
  let local = digits;
  if (digits.startsWith('256') && digits.length >= 5) {
    local = '0' + digits.slice(3);
  } else if (digits.length >= 2 && !digits.startsWith('0')) {
    local = '0' + digits;
  }

  const prefix = local.slice(0, 3);
  if (['077', '078', '076', '039'].includes(prefix)) return 'mtn';
  if (['070', '075', '074', '020'].includes(prefix)) return 'airtel';
  return fallbackNetwork;
}

/**
 * NexumPayCheckoutModal
 * Custom Subscription Checkout UI powered by NexumPay (https://nexumpay.araknerd.com).
 * Supports both Modal Overlay presentation (`isModal={true}`) and Full-Page presentation (`isModal={false}`).
 */
export default function NexumPayCheckoutModal({
  isOpen = true,
  isModal = true,
  initialPlanId = 'business',
  initialBillingCycle = 'monthly',
  currentTenant = null,
  prefillCustomer = null,
  continueLabel = null,
  onContinue = null,
  onClose,
  onPaymentSuccess,
}) {
  const [selectedPlanId, setSelectedPlanId] = useState(
    initialPlanId === 'business_max'
      ? 'business_max'
      : initialPlanId === 'business_plus'
        ? 'business_plus'
        : 'business'
  );
  const [billingCycle, setBillingCycle] = useState(
    initialBillingCycle === 'annual' ? 'annual' : 'monthly'
  );
  const [selectedNetwork, setSelectedNetwork] = useState('mtn'); // 'mtn' | 'airtel'

  // Sync props when opened with a new plan/cycle
  useEffect(() => {
    if (
      initialPlanId === 'business' ||
      initialPlanId === 'business_plus' ||
      initialPlanId === 'business_max'
    ) {
      setSelectedPlanId(initialPlanId);
    } else if (initialPlanId === 'starter') {
      setSelectedPlanId('business');
    }
  }, [initialPlanId]);

  useEffect(() => {
    if (initialBillingCycle === 'monthly' || initialBillingCycle === 'annual') {
      setBillingCycle(initialBillingCycle);
    }
  }, [initialBillingCycle]);

  // Pre-fill from logged-in user if available
  const [formData, setFormData] = useState(() => {
    let savedUser = null;
    try {
      const raw = localStorage.getItem('user');
      if (raw) savedUser = JSON.parse(raw);
    } catch {
      // Ignore invalid localStorage payload
    }

    return {
      name: prefillCustomer?.name || savedUser?.name || '',
      email: prefillCustomer?.email || savedUser?.email || savedUser?.tenant?.email || '',
      businessName: prefillCustomer?.businessName || savedUser?.tenant?.name || '',
      phone: prefillCustomer?.phone || savedUser?.tenant?.phone || '',
    };
  });

  // Sync prefilled customer info when opened with explicit tenant/renewal context
  useEffect(() => {
    if (!isOpen || !prefillCustomer) return;
    setFormData((prev) => ({
      name: prefillCustomer.name || prev.name,
      email: prefillCustomer.email || prev.email,
      businessName: prefillCustomer.businessName || prev.businessName,
      phone: prefillCustomer.phone || prev.phone,
    }));
  }, [isOpen, prefillCustomer]);

  // Gateway configuration state
  const [configStatus, setConfigStatus] = useState(null);

  // Payment lifecycle state: 'IDLE' | 'INITIATING' | 'AWAITING_PIN' | 'SUCCESSFUL' | 'FAILED'
  const [txState, setTxState] = useState('IDLE');
  const [txData, setTxData] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [timerSeconds, setTimerSeconds] = useState(120);
  const [checkingNow, setCheckingNow] = useState(false);
  const [simulating, setSimulating] = useState(false);

  const pollIntervalRef = useRef(null);
  const firstPollTimeoutRef = useRef(null);
  const timerIntervalRef = useRef(null);
  const errorBannerRef = useRef(null);

  const currentPlan = NEXUMPAY_PLANS[selectedPlanId] || NEXUMPAY_PLANS.business;
  const currentPrice =
    billingCycle === 'annual' ? currentPlan.annualPrice : currentPlan.monthlyPrice;

  const stopTimers = useCallback(() => {
    if (firstPollTimeoutRef.current) {
      clearTimeout(firstPollTimeoutRef.current);
      firstPollTimeoutRef.current = null;
    }
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }, []);

  // Scroll error alert into view immediately whenever a payment fails
  useEffect(() => {
    if (errorMessage && errorBannerRef.current && typeof errorBannerRef.current.scrollIntoView === 'function') {
      errorBannerRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [errorMessage]);

  // Reset transient transaction state whenever the checkout modal opens
  useEffect(() => {
    if (!isOpen) return;
    stopTimers();
    setTxState('IDLE');
    setTxData(null);
    setErrorMessage('');
  }, [isOpen, stopTimers]);

  // Check backend NexumPay config on mount (authenticated requests only)
  useEffect(() => {
    if (!isOpen) return;
    const token = getStoredAuthToken();
    if (!token) return;
    fetch(`${API}/nexumpay/config-check`, {
      headers: buildPaymentAuthHeaders(),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.configuration) {
          setConfigStatus(data.configuration);
        }
      })
      .catch(() => {});
  }, [isOpen]);

  // Cleanup timers on unmount or close
  useEffect(() => {
    return () => stopTimers();
  }, [stopTimers]);

  // Lock body scroll when modal is open
  useEffect(() => {
    if (!isModal || !isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isModal, isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isModal || !isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && txState !== 'INITIATING') {
        if (onClose) onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModal, isOpen, txState, onClose]);

  const syncLocalSubscription = useCallback(
    (transactionObj) => {
      let resolvedExpiresAt = transactionObj?.tenant_subscription?.subscription_expires_at || null;
      try {
        const rawUser = localStorage.getItem('user');
        if (rawUser) {
          const parsed = JSON.parse(rawUser);
          if (parsed && parsed.tenant) {
            const nextExpiresAt = computeExtendedSubscriptionExpiry(
              parsed.tenant,
              selectedPlanId,
              billingCycle,
              resolvedExpiresAt
            );
            resolvedExpiresAt = nextExpiresAt;
            parsed.tenant.subscription_plan = selectedPlanId;
            parsed.tenant.subscription_status = 'active';
            parsed.tenant.is_subscription_expired = false;
            parsed.tenant.subscription_expires_at = nextExpiresAt;
            if (transactionObj?.tenant_subscription?.enabled_modules) {
              parsed.tenant.enabled_modules = transactionObj.tenant_subscription.enabled_modules;
            }
            if (transactionObj?.tenant_subscription?.plan_limits) {
              parsed.tenant.plan_limits = transactionObj.tenant_subscription.plan_limits;
            }
            localStorage.setItem('user', JSON.stringify(parsed));
            try {
              window.dispatchEvent(new CustomEvent('subscription_updated', { detail: parsed }));
            } catch {
              // Ignore window event dispatch errors
            }
          }
        }
        // Also store pending checkout details for new users heading to /register
        sessionStorage.setItem(
          'nexumpay_completed_subscription',
          JSON.stringify({
            plan_id: selectedPlanId,
            plan_name: currentPlan.name,
            billing_cycle: billingCycle,
            amount: currentPrice,
            client_ref: transactionObj?.client_ref || transactionObj?.external_id,
            internal_ref: transactionObj?.internal_ref || transactionObj?.financial_transaction_id,
            customer_name: formData.name,
            customer_email: formData.email,
            business_name: formData.businessName,
            customer_phone: formData.phone,
          })
        );
      } catch {
        // Ignore storage persistence errors
      }

      if (onPaymentSuccess) {
        onPaymentSuccess({
          ...(transactionObj || {}),
          resolved_expires_at: resolvedExpiresAt,
        });
      }
    },
    [selectedPlanId, currentPlan.name, billingCycle, currentPrice, formData, onPaymentSuccess]
  );

  // Poll transaction status from backend (/api/nexumpay/status/{reference})
  const checkStatusOnce = useCallback(
    async (reference) => {
      if (!reference) return;
      const token = getStoredAuthToken();
      if (!token) {
        stopTimers();
        setTxState('FAILED');
        setErrorMessage('Please sign in to verify your payment status.');
        return;
      }

      try {
        const res = await fetch(`${API}/nexumpay/status/${encodeURIComponent(reference)}`, {
          headers: buildPaymentAuthHeaders(),
        });
        const data = await res.json().catch(() => null);

        // Treat rate-limit (429) or transient 5xx responses as temporary — keep polling cleanly
        if (res.status === 429 || res.status >= 500) {
          return;
        }

        if (res.status === 401) {
          stopTimers();
          setTxState('FAILED');
          setErrorMessage('Your session has expired. Please sign in again to check your payment.');
          return;
        }

        if (!res.ok) {
          const errStatus = String(data?.status || '').toUpperCase();
          if (['FAILED', 'FAIL', 'REJECTED', 'TIMEOUT', 'CANCELLED', 'CANCELED'].includes(errStatus) || res.status >= 400) {
            stopTimers();
            setTxState('FAILED');
            setErrorMessage(
              formatPaymentErrorMessage(
                data?.transaction?.failure_reason ||
                  data?.message ||
                  'Payment could not be verified'
              )
            );
          }
          return;
        }

        if (data && data.success) {
          const status = (data.status || '').toUpperCase();

          if (status === 'SUCCESSFUL' || status === 'SUCCESS') {
            stopTimers();
            setTxState('SUCCESSFUL');
            setTxData(data.transaction || data);
            syncLocalSubscription(data.transaction || data);
          } else if (['FAILED', 'FAIL', 'REJECTED', 'TIMEOUT', 'CANCELLED', 'CANCELED'].includes(status)) {
            stopTimers();
            setTxState('FAILED');
            const rawReason = data.transaction?.failure_reason || data.message || '';
            const isGenericFail = !rawReason || /status is:\s*failed/i.test(rawReason);
            setErrorMessage(
              formatPaymentErrorMessage(
                isGenericFail
                  ? 'The Mobile Money payment was declined or cancelled on your phone. Please confirm you have sufficient balance'
                  : rawReason
              )
            );
          }
        } else if (data && data.success === false) {
          stopTimers();
          setTxState('FAILED');
          setErrorMessage(
            formatPaymentErrorMessage(data.message || 'Your payment failed')
          );
        }
      } catch {
        // Ignore transient network hiccup during polling
      }
    },
    [stopTimers, syncLocalSubscription]
  );

  const startPolling = useCallback(
    (reference) => {
      stopTimers();

      // Countdown timer (120s matching NexumPay short-lived API key window)
      setTimerSeconds(120);
      timerIntervalRef.current = setInterval(() => {
        setTimerSeconds((prev) => {
          if (prev <= 1) {
            stopTimers();
            setTxState('FAILED');
            setErrorMessage(
              formatPaymentErrorMessage('The Mobile Money PIN prompt timed out after 120 seconds')
            );
            // Notify backend (authenticated) so timed-out attempt is recorded for Developer Portal visibility
            if (getStoredAuthToken()) {
              fetch(`${API}/nexumpay/fail/${encodeURIComponent(reference)}`, {
                method: 'POST',
                headers: buildPaymentAuthHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                  status: 'TIMEOUT',
                  reason: 'The Mobile Money PIN prompt timed out after 120 seconds.',
                }),
              }).catch(() => {});
            }
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      // Immediate early check + status polling every 2.5 seconds so failures surface fast
      firstPollTimeoutRef.current = setTimeout(() => {
        checkStatusOnce(reference);
      }, 1200);

      pollIntervalRef.current = setInterval(() => {
        checkStatusOnce(reference);
      }, 2500);
    },
    [stopTimers, checkStatusOnce]
  );

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (name === 'phone') {
      const detected = detectUgandanNetwork(value, selectedNetwork);
      setSelectedNetwork(detected);
    }
  };

  // Initiate NexumPay Collection Request
  const handleInitiatePayment = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!formData.name.trim()) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (!formData.email.trim() || !formData.email.includes('@')) {
      setErrorMessage('Please enter a valid email address for your subscription receipt.');
      return;
    }
    const cleanDigits = formData.phone.replace(/[^0-9]/g, '');
    if (cleanDigits.length < 9) {
      setErrorMessage(
        'Please enter a valid Ugandan MTN or Airtel Mobile Money number (e.g. 0772 123 456 or 0701 123 456).'
      );
      return;
    }

    const token = getStoredAuthToken();
    if (!token) {
      setErrorMessage('Please sign in to your account before making a subscription payment.');
      return;
    }

    setTxState('INITIATING');

    try {
      const response = await fetch(`${API}/nexumpay/initiate`, {
        method: 'POST',
        headers: buildPaymentAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          plan_id: selectedPlanId,
          billing_cycle: billingCycle,
          phone: formData.phone.trim(),
          customer_name: formData.name.trim(),
          customer_email: formData.email.trim(),
          business_name: formData.businessName.trim() || formData.name.trim(),
        }),
      });

      const data = await response.json().catch(() => ({}));
      const returnedStatus = String(data?.status || '').toUpperCase();

      if (
        !response.ok ||
        !data.success ||
        ['FAILED', 'FAIL', 'REJECTED', 'CANCELLED', 'TIMEOUT'].includes(returnedStatus)
      ) {
        stopTimers();
        setTxState('FAILED');
        setErrorMessage(
          formatPaymentErrorMessage(
            data?.message ||
              data?.transaction?.failure_reason ||
              'Payment could not be initiated'
          )
        );
        return;
      }

      setTxData(data);
      setTxState('AWAITING_PIN');
      startPolling(data.client_ref || data.reference_id);
    } catch {
      stopTimers();
      setTxState('FAILED');
      setErrorMessage(
        formatPaymentErrorMessage('Payment failed because the payment server could not be reached')
      );
    }
  };

  const handleManualCheck = async () => {
    if (!txData) return;
    setCheckingNow(true);
    await checkStatusOnce(txData.client_ref || txData.reference_id);
    setTimeout(() => setCheckingNow(false), 600);
  };

  const handleSimulateOutcome = async (action = 'SUCCESS') => {
    if (!txData || !getStoredAuthToken()) return;
    setSimulating(true);
    try {
      const ref = txData.client_ref || txData.reference_id;
      const res = await fetch(`${API}/nexumpay/simulate/${encodeURIComponent(ref)}`, {
        method: 'POST',
        headers: buildPaymentAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (data && data.success) {
        if (data.status === 'SUCCESSFUL') {
          stopTimers();
          setTxState('SUCCESSFUL');
          setTxData(data.transaction);
          syncLocalSubscription(data.transaction);
        } else {
          stopTimers();
          setTxState('FAILED');
          setErrorMessage(
            formatPaymentErrorMessage(
              data.transaction?.failure_reason ||
                data.message ||
                'Payment was declined or cancelled'
            )
          );
        }
      }
    } catch {
      stopTimers();
      setTxState('FAILED');
      setErrorMessage(formatPaymentErrorMessage('Payment failed while processing your request'));
    } finally {
      setSimulating(false);
    }
  };

  const handleReset = () => {
    stopTimers();
    setTxState('IDLE');
    setErrorMessage('');
  };

  const handleContinueAfterSuccess = () => {
    if (onContinue) {
      onContinue(txData);
      return;
    }
    const isLoggedIn = Boolean(localStorage.getItem('token') && localStorage.getItem('user'));
    if (onClose) onClose();
    if (isLoggedIn) {
      navigateTo('/overview');
    } else {
      navigateTo('/register');
    }
  };

  if (!isOpen) return null;

  const isLoggedIn = Boolean(getStoredAuthToken());
  if (!isLoggedIn) {
    return null;
  }
  const networkLabel =
    selectedNetwork === 'airtel' ? 'Airtel Money Uganda' : 'MTN Mobile Money';

  let activeTenant = currentTenant;
  if (!activeTenant) {
    try {
      const rawUser = localStorage.getItem('user');
      if (rawUser) activeTenant = JSON.parse(rawUser)?.tenant || null;
    } catch {
      // Ignore storage read errors
    }
  }
  const currentRemainingDays = getRemainingSubscriptionDays(activeTenant);
  const cycleDays = getDurationDays(billingCycle);
  const currentPlanKey = normalizePlanKey(activeTenant?.subscription_plan);
  const selectedPlanKey = normalizePlanKey(selectedPlanId);
  const isSamePlanExtension = Boolean(
    activeTenant &&
      !isTenantSubscriptionExpired(activeTenant) &&
      currentRemainingDays > 0 &&
      currentPlanKey &&
      currentPlanKey === selectedPlanKey
  );
  const isPlanSwitch = Boolean(
    activeTenant &&
      !isTenantSubscriptionExpired(activeTenant) &&
      currentRemainingDays > 0 &&
      currentPlanKey &&
      selectedPlanKey &&
      currentPlanKey !== selectedPlanKey
  );

  const checkoutContent = (
    <div
      className={`nxp-checkout-shell ${isModal ? 'nxp-is-modal' : 'nxp-is-page'}`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Header Bar */}
      <div className="nxp-shell-topbar" data-testid="nxp-shell-topbar">
        <div className="nxp-brand-cluster">
          <span className="nxp-brand-name">CATALOGPLUS SUBSCRIPTION PAYMENT</span>
        </div>

        <div className="nxp-topbar-actions">
          {isModal && onClose && (
            <button
              type="button"
              className="nxp-close-btn"
              style={{ borderRadius: 0 }}
              onClick={onClose}
              aria-label="Close checkout"
            >
              &#10005;
            </button>
          )}
        </div>
      </div>

      {/* Main Body */}
      <div className="nxp-shell-body">
        {/* LEFT COLUMN: Plan Switcher & Order Summary */}
        <aside className="nxp-summary-pane">
          <div className="nxp-pane-eyebrow">SUBSCRIPTION SUMMARY</div>

          {/* Plan Switcher Tabs */}
          <div className="nxp-plan-tabs" role="tablist" aria-label="Choose Subscription Plan">
            {Object.values(NEXUMPAY_PLANS).map((plan) => (
              <button
                key={plan.id}
                type="button"
                role="tab"
                aria-selected={selectedPlanId === plan.id}
                className={`nxp-plan-tab ${selectedPlanId === plan.id ? 'active' : ''}`}
                onClick={() => {
                  if (txState === 'IDLE' || txState === 'FAILED') {
                    setSelectedPlanId(plan.id);
                  }
                }}
                disabled={txState === 'INITIATING' || txState === 'AWAITING_PIN'}
              >
                <span className="nxp-plan-tab-name">{plan.name.replace(' Plan', '')}</span>
                <span className="nxp-plan-tab-badge">{plan.badge}</span>
              </button>
            ))}
          </div>

          {/* Billing Cycle Toggle */}
          <div className="nxp-cycle-box">
            <span className="nxp-cycle-label">Billing Cycle</span>
            <div className="nxp-cycle-switch">
              <button
                type="button"
                className={`nxp-cycle-btn ${billingCycle === 'monthly' ? 'active' : ''}`}
                onClick={() => setBillingCycle('monthly')}
                disabled={txState === 'INITIATING' || txState === 'AWAITING_PIN'}
              >
                Monthly
              </button>
              <button
                type="button"
                className={`nxp-cycle-btn ${billingCycle === 'annual' ? 'active' : ''}`}
                onClick={() => setBillingCycle('annual')}
                disabled={txState === 'INITIATING' || txState === 'AWAITING_PIN'}
              >
                Annual <span className="nxp-cycle-save">Save 16%</span>
              </button>
            </div>
          </div>

          {/* Selected Plan Card */}
          <div className="nxp-selected-plan-box">
            <div className="nxp-selected-plan-head">
              <div>
                <h3 className="nxp-selected-plan-name">{currentPlan.name}</h3>
                <p className="nxp-selected-plan-tagline">{currentPlan.tagline}</p>
              </div>
            </div>

            <div className="nxp-price-hero">
              <span className="nxp-price-amount">{formatUgx(currentPrice)}</span>
              <span className="nxp-price-period">
                {billingCycle === 'annual' ? '/ year' : '/ month'}
              </span>
            </div>

            {billingCycle === 'annual' && (
              <div className="nxp-annual-note">
                Equivalent to {formatUgx(currentPlan.annualMonthlyRate)}/month billed annually
              </div>
            )}
          </div>

          {/* Feature Checklist */}
          <div className="nxp-features-section">
            <div className="nxp-features-heading">INCLUDED IN {currentPlan.name.toUpperCase()}:</div>
            <ul className="nxp-features-list">
              {currentPlan.features.map((feat, idx) => (
                <li key={idx} className="nxp-feature-row">
                  <span className="nxp-feature-check">
                    <CheckIcon size={12} />
                  </span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Total Breakdown */}
          <div className="nxp-totals-box">
            <div className="nxp-total-line">
              <span>Plan Tier</span>
              <strong>{currentPlan.name}</strong>
            </div>
            <div className="nxp-total-line">
              <span>Duration</span>
              <span>{billingCycle === 'annual' ? '365 Days (Annual)' : '30 Days (Monthly)'}</span>
            </div>
            {isSamePlanExtension && (
              <div className="nxp-total-line" data-testid="nxp-extension-summary">
                <span>Subscription Extension</span>
                <span>
                  +{cycleDays} days ({currentRemainingDays} + {cycleDays} ={' '}
                  {currentRemainingDays + cycleDays} days left)
                </span>
              </div>
            )}
            {isPlanSwitch && (
              <div
                className="nxp-total-line"
                data-testid="nxp-plan-switch-notice"
                style={{
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  padding: '8px 10px',
                  color: '#92400e',
                  fontSize: '12px',
                  lineHeight: 1.45,
                  display: 'block',
                  margin: '6px 0',
                }}
              >
                <strong>Plan Switch Notice:</strong> Changing to {currentPlan.name} will cancel your remaining{' '}
                <strong>
                  {currentRemainingDays} {currentRemainingDays === 1 ? 'day' : 'days'}
                </strong>{' '}
                on your previous plan and start a fresh <strong>{cycleDays}-day</strong> cycle.
              </div>
            )}
            <div className="nxp-total-line">
              <span>Payment Channel</span>
              <span>NexumPay ({selectedNetwork === 'airtel' ? 'Airtel' : 'MTN'})</span>
            </div>
            <div className="nxp-total-line grand">
              <span>Total Due Now</span>
              <span className="nxp-grand-val">{formatUgx(currentPrice)}</span>
            </div>
          </div>
        </aside>

        {/* RIGHT COLUMN: Interactive Payment Stage */}
        <section className="nxp-payment-pane">
          {/* ERROR BANNER */}
          {errorMessage && (
            <div ref={errorBannerRef} className="nxp-error-banner" role="alert" data-testid="nxp-payment-error">
              <div className="nxp-error-icon">!</div>
              <div className="nxp-error-text">
                <strong>Payment Failed:</strong> {errorMessage}
              </div>
              {txState === 'FAILED' && (
                <button type="button" className="nxp-retry-mini" onClick={handleReset}>
                  Dismiss
                </button>
              )}
            </div>
          )}

          {/* STAGE A: FORM (IDLE / INITIATING / FAILED) */}
          {(txState === 'IDLE' || txState === 'INITIATING' || txState === 'FAILED') && (
            <form onSubmit={handleInitiatePayment} className="nxp-form">
              <div className="nxp-step-block">
                <div className="nxp-step-header">
                  <span className="nxp-step-badge">1</span>
                  <div>
                    <h3 className="nxp-step-title">Subscriber &amp; Business Details</h3>
                    <p className="nxp-step-sub">
                      Used to activate your Catalog Plus workspace and send your digital receipt.
                    </p>
                  </div>
                </div>

                <div className="nxp-grid-2">
                  <div className="nxp-field">
                    <label htmlFor="nxp_name" className="nxp-label">
                      Full Name <span className="nxp-req">*</span>
                    </label>
                    <input
                      id="nxp_name"
                      type="text"
                      name="name"
                      className="nxp-input"
                      placeholder="e.g. Nakibinge Moses"
                      value={formData.name}
                      onChange={handleInputChange}
                      required
                      disabled={txState === 'INITIATING'}
                    />
                  </div>

                  <div className="nxp-field">
                    <label htmlFor="nxp_email" className="nxp-label">
                      Email Address <span className="nxp-req">*</span>
                    </label>
                    <input
                      id="nxp_email"
                      type="email"
                      name="email"
                      className="nxp-input"
                      placeholder="owner@myshop.ug"
                      value={formData.email}
                      onChange={handleInputChange}
                      required
                      disabled={txState === 'INITIATING'}
                    />
                  </div>
                </div>

                <div className="nxp-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="nxp_business" className="nxp-label">
                    Business / Store Name
                  </label>
                  <input
                    id="nxp_business"
                    type="text"
                    name="businessName"
                    className="nxp-input"
                    placeholder="e.g. Kampala Hardware & General Merchandise"
                    value={formData.businessName}
                    onChange={handleInputChange}
                    disabled={txState === 'INITIATING'}
                  />
                </div>
              </div>

              <div className="nxp-step-block">
                <div className="nxp-step-header">
                  <span className="nxp-step-badge">2</span>
                  <div>
                    <h3 className="nxp-step-title">Mobile Money Network &amp; Phone Number</h3>
                    <p className="nxp-step-sub">
                      NexumPay will send an instant USSD PIN prompt directly to your phone.
                    </p>
                  </div>
                </div>

                {/* Network Provider Selector Cards */}
                <div className="nxp-network-grid">
                  <button
                    type="button"
                    className={`nxp-network-card mtn ${
                      selectedNetwork === 'mtn' ? 'selected' : ''
                    }`}
                    onClick={() => setSelectedNetwork('mtn')}
                    disabled={txState === 'INITIATING'}
                  >
                    <div className="nxp-net-badge mtn">MTN MoMo</div>
                    <div className="nxp-net-info">
                      <strong>MTN Mobile Money</strong>
                      <span>077 / 078 / 076 / 039</span>
                    </div>
                    <span className="nxp-net-radio" />
                  </button>

                  <button
                    type="button"
                    className={`nxp-network-card airtel ${
                      selectedNetwork === 'airtel' ? 'selected' : ''
                    }`}
                    onClick={() => setSelectedNetwork('airtel')}
                    disabled={txState === 'INITIATING'}
                  >
                    <div className="nxp-net-badge airtel">Airtel</div>
                    <div className="nxp-net-info">
                      <strong>Airtel Money</strong>
                      <span>070 / 075 / 074 / 020</span>
                    </div>
                    <span className="nxp-net-radio" />
                  </button>
                </div>

                {/* Phone Number Input */}
                <div className="nxp-field">
                  <label htmlFor="nxp_phone" className="nxp-label">
                    {networkLabel} Phone Number <span className="nxp-req">*</span>
                  </label>
                  <div className="nxp-phone-group">
                    <div className="nxp-phone-prefix">
                      <span role="img" aria-label="Uganda">
                        🇺🇬
                      </span>
                      <span>+256</span>
                    </div>
                    <input
                      id="nxp_phone"
                      type="tel"
                      name="phone"
                      className="nxp-phone-input"
                      placeholder={
                        selectedNetwork === 'airtel' ? '0701 234 567' : '0772 123 456'
                      }
                      value={formData.phone}
                      onChange={handleInputChange}
                      required
                      disabled={txState === 'INITIATING'}
                    />
                    <span className={`nxp-detected-pill ${selectedNetwork}`}>
                      {selectedNetwork === 'airtel' ? 'Airtel' : 'MTN'}
                    </span>
                  </div>
                  <div className="nxp-field-hint">
                    Keep your phone unlocked nearby. A USSD push prompt will appear asking for your{' '}
                    <strong>{networkLabel} PIN</strong>.
                  </div>
                </div>

                {/* USSD Instruction Strip */}
                <div className="nxp-how-strip">
                  <div className="nxp-how-step">
                    <span className="nxp-how-num">1</span>
                    <span>Click Pay below</span>
                  </div>
                  <div className="nxp-how-arrow">&rarr;</div>
                  <div className="nxp-how-step">
                    <span className="nxp-how-num">2</span>
                    <span>USSD prompt appears on phone</span>
                  </div>
                  <div className="nxp-how-arrow">&rarr;</div>
                  <div className="nxp-how-step">
                    <span className="nxp-how-num">3</span>
                    <span>Enter PIN to activate</span>
                  </div>
                </div>

                {/* Submit CTA */}
                <button
                  type="submit"
                  className="nxp-pay-btn"
                  disabled={txState === 'INITIATING'}
                >
                  {txState === 'INITIATING' ? (
                    <>
                      <span className="nxp-spinner" />
                      <span>Sending NexumPay USSD Push to Phone...</span>
                    </>
                  ) : (
                    <>
                      <span>
                        Pay {formatUgx(currentPrice)} via NexumPay ({selectedNetwork.toUpperCase()})
                      </span>
                      <ArrowRightIcon size={16} />
                    </>
                  )}
                </button>

                <div className="nxp-security-foot">
                  <span>Powered by NexumPay Uganda</span>
                </div>
              </div>
            </form>
          )}

          {/* STAGE B: AWAITING PIN ON PHONE */}
          {txState === 'AWAITING_PIN' && (
            <div className="nxp-awaiting-box">
              <div className="nxp-pulse-ring-wrap">
                <div className="nxp-pulse-ring r1" />
                <div className="nxp-pulse-ring r2" />
                <div className="nxp-phone-avatar">
                  <svg
                    width="30"
                    height="30"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
                    <line x1="12" y1="18" x2="12.01" y2="18" />
                  </svg>
                </div>
              </div>

              <span className="nxp-awaiting-badge">USSD PUSH SENT TO YOUR PHONE</span>
              <h3 className="nxp-awaiting-title">Authorize Payment on Your Handset</h3>
              <p className="nxp-awaiting-desc">
                NexumPay has sent a payment collection prompt to{' '}
                <strong>{txData?.customer_phone || formData.phone}</strong> ({txData?.network || networkLabel}).
              </p>

              {/* Simulated Phone Screen Preview */}
              <div className="nxp-ussd-dialog-preview">
                <div className="nxp-ussd-dialog-header">
                  <span>{txData?.network || networkLabel} Prompt</span>
                  <span className="nxp-ussd-ref">Ref: {txData?.client_ref}</span>
                </div>
                <div className="nxp-ussd-dialog-body">
                  You have requested to pay <strong>{formatUgx(currentPrice)}</strong> to{' '}
                  <strong>Catalog Plus ({currentPlan.name})</strong> via <strong>NexumPay</strong>.
                  <br />
                  <span>Please enter your Mobile Money PIN to confirm:</span>
                </div>
                <div className="nxp-ussd-pin-dots">
                  <span>&bull;</span>
                  <span>&bull;</span>
                  <span>&bull;</span>
                  <span>&bull;</span>
                </div>
              </div>

              {/* Countdown & Polling Bar */}
              <div className="nxp-timer-row">
                <span className="nxp-spinner dark" />
                <span>
                  Waiting for PIN confirmation &mdash;{' '}
                  <strong>{timerSeconds}s remaining</strong>
                </span>
              </div>

              <div className="nxp-awaiting-actions">
                <button
                  type="button"
                  className="nxp-check-now-btn"
                  onClick={handleManualCheck}
                  disabled={checkingNow}
                >
                  {checkingNow ? 'Checking Status...' : "I've Entered My PIN — Check Status Now"}
                </button>

                <button type="button" className="nxp-cancel-link" onClick={handleReset}>
                  Cancel or Change Phone Number
                </button>
              </div>

              {/* Sandbox / Simulation Quick-Test Bar (when live .env keys aren't set yet) */}
              {(txData?.mode === 'simulation' || configStatus?.mode === 'simulation') && (
                <div className="nxp-sim-box">
                  <div className="nxp-sim-head">
                    <strong>Sandbox Simulation Mode</strong>
                    <span>
                      (Add <code>NEXUMPAY_WALLET_ADDRESS</code> &amp;{' '}
                      <code>NEXUMPAY_AUTH_TOKEN</code> in <code>backend/.env</code> for live USSD push)
                    </span>
                  </div>
                  <div className="nxp-sim-btns">
                    <button
                      type="button"
                      className="nxp-sim-approve-btn"
                      onClick={() => handleSimulateOutcome('SUCCESS')}
                      disabled={simulating}
                    >
                      &#10003; Simulate PIN Approval (Success)
                    </button>
                    <button
                      type="button"
                      className="nxp-sim-fail-btn"
                      onClick={() => handleSimulateOutcome('FAILED')}
                      disabled={simulating}
                    >
                      &#10005; Simulate Decline
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STAGE C: PAYMENT CONFIRMED & RECEIPT */}
          {txState === 'SUCCESSFUL' && (
            <div className="nxp-success-box">
              <div className="nxp-success-check-circle">
                <CheckIcon size={28} />
              </div>

              <span className="nxp-success-pill">NEXUMPAY COLLECTION CONFIRMED</span>
              <h3 className="nxp-success-title">Subscription Activated!</h3>
              <p className="nxp-success-desc">
                Thank you, <strong>{formData.name}</strong>. Your payment of{' '}
                <strong>{formatUgx(currentPrice)}</strong> for the{' '}
                <strong>{currentPlan.name}</strong> has been verified by NexumPay.
              </p>

              {/* Official Receipt Card */}
              <div className="nxp-receipt-card">
                <div className="nxp-receipt-head">
                  <span>OFFICIAL NEXUMPAY RECEIPT</span>
                  <span className="nxp-receipt-status">SUCCESS</span>
                </div>
                <div className="nxp-receipt-rows">
                  <div className="nxp-receipt-row">
                    <span>Subscription Plan</span>
                    <strong>
                      {currentPlan.name} ({billingCycle === 'annual' ? 'Annual' : 'Monthly'})
                    </strong>
                  </div>
                  <div className="nxp-receipt-row">
                    <span>Amount Paid</span>
                    <strong className="nxp-receipt-amount">{formatUgx(currentPrice)}</strong>
                  </div>
                  <div className="nxp-receipt-row">
                    <span>Mobile Money Number</span>
                    <span>{txData?.customer_phone || formData.phone}</span>
                  </div>
                  <div className="nxp-receipt-row">
                    <span>NexumPay Client Ref</span>
                    <code>{txData?.client_ref || txData?.external_id}</code>
                  </div>
                  {txData?.internal_ref && (
                    <div className="nxp-receipt-row">
                      <span>NexumPay Internal Ref</span>
                      <code>{txData.internal_ref}</code>
                    </div>
                  )}
                  {txData?.tenant_subscription?.remaining_days != null && (
                    <div className="nxp-receipt-row" data-testid="nxp-receipt-remaining-days">
                      <span>Total Days Remaining</span>
                      <strong>
                        {txData.tenant_subscription.remaining_days}{' '}
                        {txData.tenant_subscription.remaining_days === 1 ? 'day' : 'days'}
                      </strong>
                    </div>
                  )}
                  <div className="nxp-receipt-row">
                    <span>Transaction Date</span>
                    <span>{formatDateTime(txData?.transaction_date || new Date())}</span>
                  </div>
                </div>
              </div>

              <div className="nxp-success-actions">
                <button
                  type="button"
                  className="nxp-pay-btn"
                  onClick={handleContinueAfterSuccess}
                >
                  <span>
                    {continueLabel ||
                      (isLoggedIn
                        ? 'Return to Business Dashboard'
                        : 'Continue to Complete Store Registration')}
                  </span>
                  <ArrowRightIcon size={16} />
                </button>

                <button
                  type="button"
                  className="nxp-print-btn"
                  onClick={() => window.print()}
                >
                  Print Receipt
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );

  if (!isModal) {
    return checkoutContent;
  }

  return (
    <div
      className="nxp-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="NexumPay Subscription Checkout"
      onClick={() => {
        if (txState !== 'INITIATING' && onClose) {
          onClose();
        }
      }}
    >
      {checkoutContent}
    </div>
  );
}

