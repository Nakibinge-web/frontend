import React, { useState, useEffect, useCallback } from 'react';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';
import developerApi from './developerApi';
import { formatDateTime } from '../utils/dateFormat';

const CATEGORY_LABELS = {
  general: 'General Experience',
  feature_request: 'Feature Request',
  usability: 'Usability & Design',
  performance: 'Speed & Performance',
  bug_report: 'Bug Report',
  support: 'Customer Support',
};

const STATUS_META = {
  new: { label: 'Pending Review', variant: 'warning' },
  reviewed: { label: 'Reviewed', variant: 'info' },
  resolved: { label: 'Resolved', variant: 'success' },
};

const DEFAULT_SUMMARY = {
  total: 0,
  average_rating: 0,
  unreviewed: 0,
  reviewed: 0,
  resolved: 0,
  five_star: 0,
  low_rating: 0,
  distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
};

function renderStars(rating) {
  const score = Math.max(0, Math.min(5, Number(rating) || 0));
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }} aria-label={`${score} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <i
          key={star}
          className={star <= score ? 'fa-solid fa-star' : 'fa-regular fa-star'}
          aria-hidden="true"
          style={{ color: star <= score ? '#f59e0b' : '#cbd5e1', fontSize: '13px' }}
        />
      ))}
    </span>
  );
}

export default function DeveloperReviews({ token, onNotify }) {
  const [reviews, setReviews] = useState([]);
  const [summary, setSummary] = useState(DEFAULT_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ current_page: 1, total: 0, last_page: 1, per_page: 25 });

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [ratingFilter, setRatingFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [page, setPage] = useState(1);

  // Inspect & Review Modal state
  const [activeReview, setActiveReview] = useState(null);
  const [modalStatus, setModalStatus] = useState('reviewed');
  const [modalNotes, setModalNotes] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [modalError, setModalError] = useState(null);

  const fetchReviews = useCallback(async () => {
    try {
      setLoading(true);
      const res = await developerApi.getFeedback(token, {
        search,
        review_status: statusFilter,
        rating: ratingFilter,
        category: categoryFilter,
        page,
        per_page: 25,
      });

      if (res.success) {
        setReviews(Array.isArray(res.data) ? res.data : []);
        if (res.summary) {
          setSummary({
            ...DEFAULT_SUMMARY,
            ...res.summary,
            distribution: {
              ...DEFAULT_SUMMARY.distribution,
              ...(res.summary.distribution || {}),
            },
          });
        }
        if (res.pagination) {
          setPagination(res.pagination);
        }
      } else if (onNotify) {
        onNotify(res.message || 'Failed to load customer reviews.', 'error');
      }
    } catch (err) {
      if (onNotify) {
        onNotify(err.message || 'Error loading customer feedback.', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [token, search, statusFilter, ratingFilter, categoryFilter, page, onNotify]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  const handleOpenReviewModal = (item) => {
    setActiveReview(item);
    const currentStatus = item.review_status || 'new';
    setModalStatus(currentStatus === 'new' ? 'reviewed' : currentStatus);
    setModalNotes(item.developer_notes || '');
    setModalError(null);
  };

  const handleSaveReview = async () => {
    if (!activeReview) return;
    try {
      setSavingReview(true);
      setModalError(null);
      const res = await developerApi.reviewFeedback(token, activeReview.id, {
        review_status: modalStatus,
        developer_notes: modalNotes,
      });

      if (res.success) {
        const updated = res.data;
        setReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        if (res.summary) {
          setSummary({
            ...DEFAULT_SUMMARY,
            ...res.summary,
            distribution: {
              ...DEFAULT_SUMMARY.distribution,
              ...(res.summary.distribution || {}),
            },
          });
        }
        if (onNotify) {
          onNotify(`Feedback #${updated.id} marked as ${STATUS_META[updated.review_status]?.label || updated.review_status}.`, 'success');
        }
        setActiveReview(null);
        // Re-fetch when filtering by status so moved items reflect cleanly
        if (statusFilter !== 'all' && updated.review_status !== statusFilter) {
          fetchReviews();
        }
      } else {
        setModalError(res.message || 'Failed to save review.');
      }
    } catch (err) {
      setModalError(err.message || 'Could not update feedback review.');
    } finally {
      setSavingReview(false);
    }
  };

  const hasActiveFilters = Boolean(search || statusFilter !== 'all' || ratingFilter || categoryFilter !== 'all');

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setRatingFilter('');
    setCategoryFilter('all');
    setPage(1);
  };

  const cardStyle = {
    backgroundColor: '#ffffff',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
    padding: '16px 18px',
  };

  const inputStyle = {
    width: '100%',
    padding: '8px 10px',
    borderRadius: 0,
    border: '1px solid #cbd5e1',
    fontSize: '13.5px',
    backgroundColor: '#ffffff',
    color: '#0f172a',
    boxSizing: 'border-box',
  };

  return (
    <div data-testid="developer-reviews-view" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 700, color: '#0f172a', margin: '0 0 4px 0' }}>
            Customer Reviews &amp; Feedback
          </h1>
          <p style={{ fontSize: '13.5px', color: '#64748b', margin: 0 }}>
            Inspect star ratings and comments sent by business owners, record developer notes, and track resolution status.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={fetchReviews} loading={loading} style={{ borderRadius: 0 }}>
          ↻ Refresh Reviews
        </Button>
      </div>

      {/* KPI Summary Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '14px' }}>
        <div
          style={{ ...cardStyle, borderTop: '3px solid #f59e0b', cursor: 'pointer' }}
          onClick={() => { setStatusFilter('all'); setRatingFilter(''); setPage(1); }}
        >
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Average Rating
          </div>
          <div
            data-testid="dev-reviews-avg-rating"
            style={{ fontSize: '26px', fontWeight: 800, color: '#0f172a', marginTop: '4px', display: 'flex', alignItems: 'baseline', gap: '8px' }}
          >
            <span>{loading ? '...' : Number(summary.average_rating || 0).toFixed(1)}</span>
            <span style={{ fontSize: '13px', fontWeight: 600, color: '#64748b' }}>/ 5.0</span>
          </div>
          <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#64748b' }}>
            {renderStars(Math.round(Number(summary.average_rating || 0)))}
            <span>({summary.total} total)</span>
          </div>
        </div>

        <div
          style={{ ...cardStyle, borderTop: '3px solid #800020', cursor: 'pointer' }}
          onClick={() => { setStatusFilter('new'); setPage(1); }}
        >
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Pending Review
          </div>
          <div data-testid="dev-reviews-unreviewed-count" style={{ fontSize: '26px', fontWeight: 800, color: '#800020', marginTop: '4px' }}>
            {loading ? '...' : summary.unreviewed}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            Awaiting developer review
          </div>
        </div>

        <div
          style={{ ...cardStyle, borderTop: '3px solid #4f46e5', cursor: 'pointer' }}
          onClick={() => { setStatusFilter('reviewed'); setPage(1); }}
        >
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Reviewed
          </div>
          <div data-testid="dev-reviews-reviewed-count" style={{ fontSize: '26px', fontWeight: 800, color: '#4f46e5', marginTop: '4px' }}>
            {loading ? '...' : summary.reviewed}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            Acknowledged by team
          </div>
        </div>

        <div
          style={{ ...cardStyle, borderTop: '3px solid #16a34a', cursor: 'pointer' }}
          onClick={() => { setStatusFilter('resolved'); setPage(1); }}
        >
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Resolved
          </div>
          <div data-testid="dev-reviews-resolved-count" style={{ fontSize: '26px', fontWeight: 800, color: '#16a34a', marginTop: '4px' }}>
            {loading ? '...' : summary.resolved}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            Actioned &amp; closed
          </div>
        </div>

        <div
          style={{ ...cardStyle, borderTop: '3px solid #dc2626', cursor: 'pointer' }}
          onClick={() => { setRatingFilter('1'); setStatusFilter('all'); setPage(1); }}
        >
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Low Ratings (1–2★)
          </div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: summary.low_rating > 0 ? '#dc2626' : '#059669', marginTop: '4px' }}>
            {loading ? '...' : summary.low_rating}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            <strong>{summary.five_star}</strong> five-star reviews
          </div>
        </div>
      </div>

      {/* Star Breakdown Quick Filter Strip */}
      <div
        style={{
          ...cardStyle,
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          Rating Breakdown:
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          {[5, 4, 3, 2, 1].map((star) => {
            const active = String(ratingFilter) === String(star);
            const count = summary.distribution?.[star] ?? 0;
            return (
              <button
                key={star}
                type="button"
                data-testid={`dev-reviews-star-pill-${star}`}
                onClick={() => {
                  setRatingFilter(active ? '' : String(star));
                  setPage(1);
                }}
                style={{
                  padding: '5px 11px',
                  borderRadius: 0,
                  border: `1px solid ${active ? '#800020' : '#cbd5e1'}`,
                  backgroundColor: active ? '#800020' : '#f8fafc',
                  color: active ? '#ffffff' : '#0f172a',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span>{star} ★</span>
                <span style={{ opacity: active ? 0.9 : 0.7 }}>({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: 0,
          border: '1px solid #e2e8f0',
          padding: '14px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '10px',
          alignItems: 'center',
        }}
      >
        <div style={{ flex: '1 1 240px', minWidth: '180px' }}>
          <input
            type="text"
            data-testid="dev-reviews-search"
            placeholder="Search by business, owner, email, comment, or developer notes..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            style={inputStyle}
          />
        </div>

        <div style={{ width: '170px' }}>
          <select
            aria-label="Filter review status"
            data-testid="dev-reviews-status-filter"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            style={inputStyle}
          >
            <option value="all">All Statuses</option>
            <option value="new">Pending Review</option>
            <option value="reviewed">Reviewed</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>

        <div style={{ width: '150px' }}>
          <select
            aria-label="Filter star rating"
            data-testid="dev-reviews-rating-filter"
            value={ratingFilter}
            onChange={(e) => { setRatingFilter(e.target.value); setPage(1); }}
            style={inputStyle}
          >
            <option value="">All Ratings</option>
            <option value="5">5 Stars</option>
            <option value="4">4 Stars</option>
            <option value="3">3 Stars</option>
            <option value="2">2 Stars</option>
            <option value="1">1 Star</option>
          </select>
        </div>

        <div style={{ width: '185px' }}>
          <select
            aria-label="Filter feedback topic"
            data-testid="dev-reviews-category-filter"
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
            style={inputStyle}
          >
            <option value="all">All Topics</option>
            {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </div>

        {hasActiveFilters && (
          <Button variant="secondary" size="sm" onClick={clearFilters} style={{ borderRadius: 0 }}>
            Clear Filters
          </Button>
        )}
      </div>

      {/* Reviews Table */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: 0,
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        }}
      >
        {loading ? (
          <div style={{ padding: '36px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
            Loading customer feedback...
          </div>
        ) : reviews.length === 0 ? (
          <div style={{ padding: '28px' }}>
            <EmptyState
              title="No customer reviews found"
              description={
                hasActiveFilters
                  ? 'No reviews match your current search or filter criteria.'
                  : 'Customer ratings and comments submitted in System Settings will appear here for review.'
              }
            />
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '880px' }}>
              <thead>
                <tr
                  style={{
                    backgroundColor: '#f8fafc',
                    borderBottom: '1px solid #e2e8f0',
                    color: '#64748b',
                    fontSize: '11px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  <th style={{ padding: '12px 14px' }}>Business &amp; Owner</th>
                  <th style={{ padding: '12px 14px' }}>Rating</th>
                  <th style={{ padding: '12px 14px' }}>Topic</th>
                  <th style={{ padding: '12px 14px' }}>Customer Comment</th>
                  <th style={{ padding: '12px 14px' }}>Review Status</th>
                  <th style={{ padding: '12px 14px' }}>Submitted</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {reviews.map((item, idx) => {
                  const statusKey = item.review_status || 'new';
                  const statusInfo = STATUS_META[statusKey] || STATUS_META.new;
                  const categoryLabel = CATEGORY_LABELS[item.category] || 'General Experience';

                  return (
                    <tr
                      key={item.id}
                      data-testid={`dev-review-row-${item.id}`}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fafafa',
                        fontSize: '13px',
                        color: '#334155',
                        verticalAlign: 'top',
                      }}
                    >
                      <td style={{ padding: '12px 14px', minWidth: '185px' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>
                          {item.tenant?.name || `Tenant #${item.tenant_id}`}
                        </div>
                        <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                          {item.user?.name || 'Business Owner'}
                        </div>
                        <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                          {item.user?.email || item.tenant?.email || '—'}
                        </div>
                      </td>

                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {renderStars(item.rating)}
                          <span
                            data-testid={`dev-review-rating-${item.id}`}
                            style={{
                              display: 'inline-block',
                              width: 'fit-content',
                              padding: '2px 7px',
                              backgroundColor: '#fffbeb',
                              border: '1px solid #fde68a',
                              color: '#92400e',
                              fontSize: '11px',
                              fontWeight: 700,
                              borderRadius: 0,
                            }}
                          >
                            {item.rating} / 5
                          </span>
                        </div>
                      </td>

                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        <Badge variant="neutral" style={{ borderRadius: 0 }}>
                          {categoryLabel}
                        </Badge>
                      </td>

                      <td style={{ padding: '12px 14px', maxWidth: '320px' }}>
                        <div style={{ color: '#0f172a', lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                          {item.comment}
                        </div>
                        {item.developer_notes && (
                          <div
                            style={{
                              marginTop: '6px',
                              padding: '6px 8px',
                              backgroundColor: '#eff6ff',
                              borderLeft: '3px solid #2563eb',
                              fontSize: '11.5px',
                              color: '#1e3a8a',
                              borderRadius: 0,
                            }}
                          >
                            <strong>Dev Note:</strong> {item.developer_notes}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                          <Badge
                            variant={statusInfo.variant}
                            data-testid={`dev-review-status-${item.id}`}
                            style={{ borderRadius: 0 }}
                          >
                            {statusInfo.label}
                          </Badge>
                          {item.reviewer?.name && (
                            <span style={{ fontSize: '11px', color: '#64748b' }}>
                              by {item.reviewer.name}
                            </span>
                          )}
                        </div>
                      </td>

                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', fontSize: '12px', color: '#64748b' }}>
                        {formatDateTime(item.created_at, '—')}
                      </td>

                      <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <Button
                          variant="primary"
                          size="sm"
                          data-testid={`dev-review-open-${item.id}`}
                          onClick={() => handleOpenReviewModal(item)}
                          style={{ borderRadius: 0 }}
                        >
                          Review
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {!loading && pagination.last_page > 1 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 16px',
              borderTop: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc',
              flexWrap: 'wrap',
              gap: '10px',
              fontSize: '12.5px',
              color: '#475569',
            }}
          >
            <span>
              Page <strong>{pagination.current_page}</strong> of <strong>{pagination.last_page}</strong> ({pagination.total} reviews)
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Button
                variant="secondary"
                size="sm"
                disabled={pagination.current_page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                style={{ borderRadius: 0 }}
              >
                ← Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={pagination.current_page >= pagination.last_page}
                onClick={() => setPage((p) => Math.min(pagination.last_page, p + 1))}
                style={{ borderRadius: 0 }}
              >
                Next →
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Inspect & Review Feedback Modal */}
      {activeReview && (
        <Modal
          isOpen={Boolean(activeReview)}
          onClose={() => !savingReview && setActiveReview(null)}
          title={`Review Feedback #${activeReview.id}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Customer & Business Info Box */}
            <div
              style={{
                padding: '14px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 0,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '10px',
                fontSize: '12.5px',
              }}
            >
              <div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Business</div>
                <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                  {activeReview.tenant?.name || `Tenant #${activeReview.tenant_id}`}
                </div>
                <div style={{ color: '#64748b', fontSize: '11.5px' }}>
                  Plan: {(activeReview.tenant?.subscription_plan || 'free').toUpperCase()}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Submitted By</div>
                <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                  {activeReview.user?.name || 'Owner'}
                </div>
                <div style={{ color: '#64748b', fontSize: '11.5px' }}>
                  {activeReview.user?.email || activeReview.tenant?.email || '—'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Submitted On</div>
                <div style={{ fontWeight: 600, color: '#0f172a', marginTop: '2px' }}>
                  {formatDateTime(activeReview.created_at, '—')}
                </div>
                {activeReview.tenant?.phone && (
                  <div style={{ color: '#64748b', fontSize: '11.5px' }}>
                    {activeReview.tenant.phone}
                  </div>
                )}
              </div>
            </div>

            {/* Rating & Full Comment */}
            <div
              style={{
                padding: '14px',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderLeft: '4px solid #f59e0b',
                borderRadius: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
                {renderStars(activeReview.rating)}
                <strong style={{ fontSize: '13px', color: '#0f172a' }}>{activeReview.rating} / 5 Stars</strong>
                <Badge variant="neutral" style={{ borderRadius: 0 }}>
                  {CATEGORY_LABELS[activeReview.category] || 'General Experience'}
                </Badge>
              </div>
              <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.6, color: '#1e293b', whiteSpace: 'pre-wrap' }}>
                {activeReview.comment}
              </p>
            </div>

            {/* Developer Review Controls */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label
                  htmlFor="dev-review-modal-status"
                  style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}
                >
                  Review Status
                </label>
                <select
                  id="dev-review-modal-status"
                  data-testid="dev-review-modal-status"
                  value={modalStatus}
                  onChange={(e) => setModalStatus(e.target.value)}
                  style={inputStyle}
                >
                  <option value="new">Pending Review</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="dev-review-modal-notes"
                  style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}
                >
                  Developer Review Notes (Internal)
                </label>
                <textarea
                  id="dev-review-modal-notes"
                  data-testid="dev-review-modal-notes"
                  rows={4}
                  maxLength={2000}
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                  placeholder="Record investigation findings, roadmap item, or resolution details..."
                  style={{ ...inputStyle, fontFamily: 'inherit', resize: 'vertical', lineHeight: 1.5 }}
                />
              </div>

              {activeReview.reviewer?.name && (
                <div style={{ fontSize: '12px', color: '#64748b' }}>
                  Last reviewed by <strong>{activeReview.reviewer.name}</strong>
                  {activeReview.reviewed_at ? ` on ${formatDateTime(activeReview.reviewed_at)}` : ''}
                </div>
              )}

              {modalError && (
                <div
                  role="alert"
                  style={{
                    padding: '10px 12px',
                    backgroundColor: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#991b1b',
                    fontSize: '12.5px',
                    borderRadius: 0,
                  }}
                >
                  {modalError}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '6px' }}>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={savingReview}
                  onClick={() => setActiveReview(null)}
                  style={{ borderRadius: 0 }}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  loading={savingReview}
                  data-testid="dev-review-modal-save"
                  onClick={handleSaveReview}
                  style={{ borderRadius: 0 }}
                >
                  Save Review
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
