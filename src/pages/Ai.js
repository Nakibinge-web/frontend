import React, { useState, useEffect, useRef } from 'react';
import styles from '../styles/dashboardStyles';
import ModuleGuideButtons from '../components/ui/ModuleGuideButtons';
import { API_URL } from '../config/api';
import { formatDateTime } from '../utils/dateFormat';

const WELCOME_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  text: "Hi! I'm your AI business analyst. I have access to your sales, purchases, inventory, and revenue data.\n\nAsk me anything — or pick a quick question below to get started.",
};

function formatChatRow(row, canManageAiProvider = false) {
  const text =
    canManageAiProvider && row.role === 'assistant' && row.failover_used
      ? `${row.message}\n\n_(Automatically failed over to ${row.provider_label || row.provider} after primary API limit.)_`
      : row.message;

  return {
    id: row.id,
    role: row.role,
    text,
    providerLabel: canManageAiProvider ? (row.provider_label || null) : null,
    createdAt: row.created_at || null,
  };
}

function formatChatTime(iso) {
  if (!iso) return '';
  return formatDateTime(iso, '');
}

function AiTab({ token, data, user }) {
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' };

  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [clearingChat, setClearingChat] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0); // seconds remaining
  const [aiStatus, setAiStatus] = useState(null);
  const [switchingProvider, setSwitchingProvider] = useState(false);
  const [providerNotice, setProviderNotice] = useState(null);
  const bottomRef = useRef(null);
  const messageRefs = useRef({});
  const cooldownRef = useRef(null);

  const userRoleNames = (user?.roles || []).map((r) => (typeof r === 'string' ? r : r?.name));
  const hasOwnerRole =
    userRoleNames.includes('owner') || user?.role === 'owner' || Boolean(user?.is_owner);
  const hasDeveloperRole =
    userRoleNames.includes('developer') || user?.role === 'developer';
  const canManageAiProvider = hasOwnerRole && hasDeveloperRole;

  const QUICK_PROMPTS = [
    { label: 'Sales performance', icon: '📊', text: 'How did my sales perform this month compared to last month?' },
    { label: 'Top products', icon: '🏆', text: 'Which are my top 5 best-performing products by revenue?' },
    { label: 'Forecast', icon: '🔮', text: 'Based on my sales trend over the last 6 months, forecast my revenue for next month.' },
    { label: 'Low stock alert', icon: '⚠️', text: 'Which products are running low on stock and what should I reorder first?' },
    { label: 'Profit analysis', icon: '💰', text: 'What is my estimated gross profit this month and how can I improve it?' },
    { label: 'Busiest days', icon: '📅', text: 'What are my busiest sales days and peak revenue periods?' },
  ];

  useEffect(() => {
    let cancelled = false;
    const authHeaders = { Authorization: `Bearer ${token}`, Accept: 'application/json' };

    // Reset immediately on account/tenant switch so prior session messages never leak across accounts
    setMessages([WELCOME_MESSAGE]);
    setHistoryLoading(true);

    if (canManageAiProvider) {
      fetch(`${API_URL}/ai/status`, { headers: authHeaders })
        .then((r) => (r.ok ? r.json() : null))
        .then((statusJson) => {
          if (!cancelled && statusJson?.success && statusJson.data) {
            setAiStatus(statusJson.data);
          }
        })
        .catch(() => {});
    } else {
      setAiStatus(null);
    }

    fetch(`${API_URL}/ai/chats`, { headers: authHeaders })
      .then((r) => (r.ok ? r.json() : null))
      .then((chatsJson) => {
        if (cancelled) return;
        if (chatsJson?.success && Array.isArray(chatsJson.data) && chatsJson.data.length > 0) {
          setMessages(chatsJson.data.map((row) => formatChatRow(row, canManageAiProvider)));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    return () => {
      cancelled = true;
      clearInterval(cooldownRef.current);
    };
  }, [token, user?.id, canManageAiProvider]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages, loading]);

  const startCooldown = (seconds) => {
    setCooldown(seconds);
    clearInterval(cooldownRef.current);
    cooldownRef.current = setInterval(() => {
      setCooldown(prev => {
        if (prev <= 1) { clearInterval(cooldownRef.current); return 0; }
        return prev - 1;
      });
    }, 1000);
  };

  const handleSwitchProvider = async (nextProvider) => {
    if (switchingProvider) return;
    setSwitchingProvider(true);
    setProviderNotice(null);
    try {
      const res = await fetch(`${API_URL}/ai/provider`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ provider: nextProvider }),
      });
      const json = await res.json();
      if (res.ok && json?.success && json.data) {
        setAiStatus(json.data);
        setProviderNotice({
          type: 'success',
          text: json.message || `Switched to ${json.data.active_label}.`,
        });
      } else {
        setProviderNotice({
          type: 'error',
          text: json?.message || 'Could not switch AI provider.',
        });
      }
    } catch {
      setProviderNotice({
        type: 'error',
        text: 'Network error while switching AI provider.',
      });
    } finally {
      setSwitchingProvider(false);
    }
  };

  const send = async (questionText) => {
    const q = (questionText ?? input).trim();
    if (!q || loading || cooldown > 0) return;
    const tempId = `pending-${Date.now()}`;
    setInput('');
    setMessages(prev => [...prev, { id: tempId, role: 'user', text: q, createdAt: new Date().toISOString() }]);
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/ai/chat`, { method: 'POST', headers, body: JSON.stringify({ question: q }) });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const msg = res.status === 429
          ? canManageAiProvider
            ? '⏳ The AI service is rate-limited right now. Please wait 30 seconds or switch providers.'
            : '⏳ The AI service is rate-limited right now. Please wait 30 seconds and try again.'
          : json.security_blocked
            ? `🛡️ ${json.message}`
            : json.message || 'The AI service returned an error.';
        setMessages(prev => [...prev, { id: `err-${Date.now()}`, role: 'assistant', text: msg }]);
        if (res.status === 429) startCooldown(30);
      } else {
        if (canManageAiProvider && json.provider_label) {
          setAiStatus((prev) =>
            prev
              ? { ...prev, active_provider: json.provider, active_label: json.provider_label }
              : prev
          );
        }
        const answerText = canManageAiProvider && json.failover_used
          ? `${json.answer}\n\n_(Automatically failed over to ${json.provider_label || json.provider} after primary API limit.)_`
          : json.answer;
        setMessages(prev => {
          const updated = prev.map((m) =>
            m.id === tempId && json.user_message
              ? { ...m, id: json.user_message.id, createdAt: json.user_message.created_at || m.createdAt }
              : m
          );
          return [
            ...updated,
            {
              id: json.assistant_message?.id || `ai-${Date.now()}`,
              role: 'assistant',
              text: answerText,
              providerLabel: canManageAiProvider ? (json.provider_label || null) : null,
              createdAt: json.assistant_message?.created_at || new Date().toISOString(),
            },
          ];
        });
      }
    } catch {
      setMessages(prev => [...prev, { id: `neterr-${Date.now()}`, role: 'assistant', text: '⚠️ Could not reach the server. Please check your connection.' }]);
    } finally {
      setLoading(false);
    }
  };

  const handleClearChat = async () => {
    if (clearingChat || loading) return;
    setClearingChat(true);
    try {
      await fetch(`${API_URL}/ai/chats`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
    } catch {
      // Clear local view even if offline; next online load reflects DB state
    } finally {
      setMessages([{ id: 'cleared', role: 'assistant', text: 'Chat cleared. What would you like to know?' }]);
      setClearingChat(false);
    }
  };

  const previousUserMessages = messages.filter((m) => m.role === 'user');

  const AI_FONT_FAMILY = "'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

  const formatInline = (segment) => {
    const cleaned = segment.replace(/#{1,6}\s*/g, '');
    return cleaned.split(/\*\*(.*?)\*\*/g).map((part, j) =>
      j % 2 === 1 ? <strong key={j}>{part}</strong> : part
    );
  };

  // Rich chat text renderer: strips '##' markdown prefixes, renders bold headings and real HTML bullets
  const renderText = (text) => {
    const lines = String(text || '').split('\n');
    const blocks = [];
    let bulletItems = [];

    const flushBullets = (keyPrefix) => {
      if (bulletItems.length === 0) return;
      blocks.push(
        <ul
          key={`ul-${keyPrefix}`}
          style={{
            margin: '6px 0 8px',
            paddingLeft: 20,
            listStyleType: 'disc',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            fontFamily: AI_FONT_FAMILY,
          }}
        >
          {bulletItems.map((item, idx) => (
            <li
              key={idx}
              style={{
                paddingLeft: 2,
                lineHeight: 1.6,
                listStyleType: item.nested ? 'circle' : 'disc',
                marginLeft: item.nested ? 16 : 0,
              }}
            >
              {formatInline(item.content)}
            </li>
          ))}
        </ul>
      );
      bulletItems = [];
    };

    lines.forEach((rawLine, i) => {
      const headingMatch = rawLine.match(/^\s*#{1,6}\s+(.+)$/);
      if (headingMatch) {
        flushBullets(i);
        const headingText = headingMatch[1].replace(/\*\*/g, '').trim();
        blocks.push(
          <div
            key={`h-${i}`}
            style={{
              fontWeight: 700,
              fontSize: 14.5,
              marginTop: blocks.length > 0 ? 10 : 0,
              marginBottom: 4,
              fontFamily: AI_FONT_FAMILY,
            }}
          >
            {headingText}
          </div>
        );
        return;
      }

      const bulletMatch = rawLine.match(/^(\s*)[-*•+]\s+(.+)$/);
      if (bulletMatch) {
        bulletItems.push({
          nested: bulletMatch[1].length >= 2,
          content: bulletMatch[2],
        });
        return;
      }

      flushBullets(i);
      const cleanLine = rawLine.replace(/^\s*#{1,6}\s*/g, '');
      blocks.push(
        <div key={`p-${i}`} style={{ marginBottom: cleanLine ? 4 : 8, fontFamily: AI_FONT_FAMILY }}>
          {formatInline(cleanLine)}
        </div>
      );
    });

    flushBullets('end');
    return blocks;
  };

  const activeProviderLabel = aiStatus?.active_label || 'Mistral AI / Google Gemini';
  const currentSelection = aiStatus?.tenant_override || 'auto';

  return (
    <div style={{ ...styles.pageContainer, fontFamily: AI_FONT_FAMILY }} data-testid="ai-chat-page">
      {/* Header */}
      <div className="section-hero" style={{ background: '#ffffff', borderRadius: 0, padding: '24px 28px', marginBottom: 24, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 4px 12px -2px rgba(0, 0, 0, 0.03)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: '#eef2ff', border: '1px solid #c7d2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>🤖</div>
          <div>
            {canManageAiProvider ? (
              <p style={{ margin: '0 0 2px', fontSize: 11, fontWeight: 700, color: '#4f46e5', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Powered by {activeProviderLabel}
              </p>
            ) : (
              <p style={{ margin: '0 0 2px', fontSize: 11, fontWeight: 700, color: '#4f46e5', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Catalog Plus Intelligence
              </p>
            )}
            <h1 style={{ margin: '0 0 4px', fontSize: 22, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>AI Business Assistant</h1>
            <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
              Analyse your financial data, spot trends, and forecast business performance
            </p>
            <ModuleGuideButtons moduleId="ai" variant="light" />
          </div>
        </div>

        {/* Switchable AI Provider Control — visible ONLY to owners with the developer role */}
        {canManageAiProvider && (
          <div data-testid="ai-provider-switcher" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              AI Provider {aiStatus?.auto_fallback ? '(Auto-Failover On)' : ''}
            </span>
            <div style={{ display: 'inline-flex', gap: 6, background: '#f1f5f9', padding: 4, borderRadius: 0 }}>
              {[
                { id: 'mistral', label: 'Mistral AI' },
                { id: 'gemini', label: 'Google Gemini' },
                { id: 'auto', label: 'Auto (.env)' },
              ].map((opt) => {
                const isSelected = currentSelection === opt.id;
                const providerCfg = aiStatus?.providers?.[opt.id];
                const isReady = opt.id === 'auto' || providerCfg?.configured !== false;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={switchingProvider}
                    onClick={() => handleSwitchProvider(opt.id)}
                    title={!isReady ? `${opt.label} API key is not configured in backend/.env` : `Switch AI Assistant to ${opt.label}`}
                    style={{
                      border: 'none',
                      borderRadius: 0,
                      padding: '6px 12px',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: switchingProvider ? 'not-allowed' : 'pointer',
                      background: isSelected ? '#4f46e5' : 'transparent',
                      color: isSelected ? '#ffffff' : isReady ? '#334155' : '#94a3b8',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {providerNotice && (
              <span style={{ fontSize: 11, fontWeight: 600, color: providerNotice.type === 'error' ? '#dc2626' : '#16a34a' }}>
                {providerNotice.text}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="ai-layout" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 300px', gap: 20, alignItems: 'start' }}>

        {/* ── Chat panel ── */}
        <div style={{ minWidth: 0, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>

          {/* Messages */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16, minHeight: 420, maxHeight: 560 }}>
            {historyLoading && messages.length <= 1 && (
              <div style={{ fontSize: 12, color: '#64748b', textAlign: 'center', padding: '4px 0' }}>
                Loading previous conversation…
              </div>
            )}
            {messages.map((msg, i) => {
              const msgKey = msg.id ?? `idx-${i}`;
              const timeLabel = formatChatTime(msg.createdAt);
              return (
                <div
                  key={msgKey}
                  ref={(el) => {
                    if (el) messageRefs.current[msgKey] = el;
                  }}
                  style={{ display: 'flex', gap: 10, alignItems: 'flex-start', flexDirection: msg.role === 'user' ? 'row-reverse' : 'row' }}
                >
                  {/* Avatar */}
                  <div style={{
                    width: 34, height: 34, borderRadius: 10, flexShrink: 0,
                    background: msg.role === 'user' ? '#4f46e5' : 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 15, color: '#fff', fontWeight: 700,
                  }}>
                    {msg.role === 'user' ? '👤' : '🤖'}
                  </div>
                  {/* Bubble */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '78%' }}>
                    <div data-testid={`ai-message-${msg.role}`} style={{
                      padding: '12px 16px', borderRadius: msg.role === 'user' ? '14px 4px 14px 14px' : '4px 14px 14px 14px',
                      background: msg.role === 'user' ? '#4f46e5' : '#f8fafc',
                      border: msg.role === 'user' ? 'none' : '1px solid #e2e8f0',
                      color: msg.role === 'user' ? '#fff' : '#0f172a',
                      fontSize: 14, lineHeight: '1.6',
                      fontFamily: AI_FONT_FAMILY,
                    }}>
                      {renderText(msg.text)}
                    </div>
                    {timeLabel && (
                      <span style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 4, padding: '0 4px' }}>
                        {timeLabel}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Typing indicator */}
            {loading && (
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: 'linear-gradient(135deg, #4f46e5, #7c3aed)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15 }}>🤖</div>
                <div style={{ padding: '12px 18px', borderRadius: '4px 14px 14px 14px', background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', gap: 5, alignItems: 'center' }}>
                  {[0, 1, 2].map(d => (
                    <div key={d} style={{ width: 7, height: 7, borderRadius: '50%', background: '#94a3b8', animation: `aiPulse 1.2s ease-in-out ${d * 0.2}s infinite` }} />
                  ))}
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input bar */}
          <div style={{ padding: '14px 20px', borderTop: '1px solid #f1f5f9', background: '#fafbff' }}>
            {cooldown > 0 && (
              <div style={{ marginBottom: 10, padding: '8px 14px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, fontSize: 13, color: '#92400e', display: 'flex', alignItems: 'center', gap: 8 }}>
                ⏳ Rate limited — ready again in <strong>{cooldown}s</strong>
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
              <textarea
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                placeholder="Ask anything about your business… (Enter to send, Shift+Enter for new line)"
                rows={2}
                style={{ flex: 1, padding: '10px 14px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, fontFamily: AI_FONT_FAMILY, resize: 'none', outline: 'none', background: '#fff', color: '#0f172a', lineHeight: '1.5' }}
              />
              <button
                onClick={() => send()}
                disabled={!input.trim() || loading || cooldown > 0}
                style={{ padding: '10px 18px', borderRadius: 10, border: 'none', background: input.trim() && !loading && !cooldown ? '#4f46e5' : '#e2e8f0', color: input.trim() && !loading && !cooldown ? '#fff' : '#94a3b8', cursor: input.trim() && !loading && !cooldown ? 'pointer' : 'not-allowed', fontSize: 18, transition: 'all 0.15s', flexShrink: 0, lineHeight: 1 }}
              >
                {cooldown > 0 ? `${cooldown}s` : '➤'}
              </button>
            </div>
            <p style={{ margin: '6px 0 0', fontSize: 11, color: '#94a3b8' }}>Your live business data is sent as context. Protected against prompt injection.</p>
          </div>
        </div>

        {/* ── Right panel: quick prompts + previous messages + data snapshot ── */}
        <div className="ai-sidebar" style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>

          {/* Quick prompts */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 0, padding: '18px 18px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
            <p style={{ margin: '0 0 12px', fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Quick Questions</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {QUICK_PROMPTS.map(p => (
                <button
                  key={p.label}
                  type="button"
                  className="ai-quick-prompt-btn"
                  data-testid="ai-quick-prompt-btn"
                  onClick={() => send(p.text)}
                  disabled={loading || cooldown > 0}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 0, border: '1.5px solid #e2e8f0', background: '#f8fafc', cursor: loading || cooldown > 0 ? 'not-allowed' : 'pointer', textAlign: 'left', opacity: loading || cooldown > 0 ? 0.5 : 1, transition: 'all 0.15s' }}
                  onMouseEnter={e => { if (!loading) { e.currentTarget.style.borderColor = '#a5b4fc'; e.currentTarget.style.background = '#eef2ff'; } }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = '#e2e8f0'; e.currentTarget.style.background = '#f8fafc'; }}
                >
                  <span style={{ fontSize: 16 }}>{p.icon}</span>
                  <span className="ai-quick-prompt-label" style={{ fontSize: 13, fontWeight: 600, color: '#0B1F3A' }}>{p.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* User's previous messages */}
          {previousUserMessages.length > 0 && (
            <div data-testid="ai-chat-history-prompts" style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 0, padding: '18px 18px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
              <p style={{ margin: '0 0 10px', fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                Your Previous Messages ({previousUserMessages.length})
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 190, overflowY: 'auto' }}>
                {previousUserMessages.slice().reverse().map((pm, idx) => {
                  const key = pm.id ?? `prev-${idx}`;
                  const ts = formatChatTime(pm.createdAt);
                  return (
                    <button
                      key={key}
                      type="button"
                      className="ai-prev-message-btn"
                      data-testid="ai-prev-message-btn"
                      onClick={() => messageRefs.current[pm.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                      title="Scroll to message in conversation"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 2,
                        padding: '8px 10px',
                        borderRadius: 0,
                        border: '1px solid #e2e8f0',
                        background: '#f8fafc',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <span className="ai-prev-message-text" style={{ fontSize: 12.5, fontWeight: 600, color: '#0B1F3A', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' }}>
                        {pm.text}
                      </span>
                      {ts && <span className="ai-prev-message-time" style={{ fontSize: 10.5, color: '#0B1F3A', opacity: 0.78 }}>{ts}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live data snapshot */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 0, padding: '18px 18px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
            <p style={{ margin: '0 0 12px', fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Data in Context</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { icon: '💰', label: 'Total Sales', value: `UGX ${data.stats.totalSales.toLocaleString()}` },
                { icon: '🛒', label: 'Total Purchases', value: `UGX ${data.stats.totalPurchases.toLocaleString()}` },
                { icon: '📦', label: 'Products', value: data.stats.totalProducts },
                { icon: '🧾', label: 'Transactions', value: data.sales.length },
                { icon: '⚠️', label: 'Low Stock', value: data.stats.lowStockCount },
              ].map(s => (
                <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid #f8fafc' }}>
                  <span style={{ fontSize: 13, color: '#475569' }}>{s.icon} {s.label}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{s.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Clear chat */}
          <button
            type="button"
            onClick={handleClearChat}
            disabled={clearingChat || loading}
            style={{ padding: '9px', borderRadius: 9, border: '1.5px solid #e2e8f0', background: '#fff', color: '#64748b', fontSize: 13, fontWeight: 600, cursor: clearingChat || loading ? 'not-allowed' : 'pointer', opacity: clearingChat || loading ? 0.6 : 1 }}
          >
            {clearingChat ? 'Clearing…' : '🗑 Clear Chat'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default AiTab;
export { AiTab };
