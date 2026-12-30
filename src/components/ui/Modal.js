import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { theme } from '../../styles/theme';

export default function Modal({ 
  isOpen, 
  onClose, 
  title, 
  children, 
  footer,
  size = 'md',
  maxWidth,
  contentStyle,
  zIndex = 1000,
  className = '' 
}) {
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;

    // Dismiss any open iOS/mobile virtual keyboard so the visual viewport restores immediately
    try {
      const active = document.activeElement;
      if (active && typeof active.blur === 'function' && active !== document.body) {
        active.blur();
      }
    } catch {
      // Ignore focus blur errors
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const sizes = {
    sm: { maxWidth: '400px' },
    md: { maxWidth: '600px' },
    lg: { maxWidth: '860px' },
    xl: { maxWidth: '1100px' }
  };

  const overlayStyles = {
    position: 'fixed',
    top: 0, left: 0, right: 0, bottom: 0,
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    backdropFilter: 'blur(4px)',
    WebkitBackdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex,
    padding: '16px',
    animation: 'fadeIn 0.2s ease-out',
    overflow: 'hidden',
    boxSizing: 'border-box',
  };

  const modalStyles = {
    position: 'relative',
    backgroundColor: '#ffffff',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
    width: '100%',
    maxHeight: '90%',
    minHeight: 0,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    animation: 'slideIn 0.2s ease-out',
    boxSizing: 'border-box',
    ...sizes[size],
    ...(maxWidth ? { maxWidth } : {})
  };

  const headerStyles = {
    padding: '16px 24px',
    borderBottom: '1px solid #e2e8f0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0,
    minHeight: 56,
  };

  const titleStyles = {
    fontSize: '18px',
    fontWeight: 700,
    color: '#0f172a',
    letterSpacing: '-0.015em',
    margin: 0,
  };

  const closeButtonStyles = {
    background: 'none',
    border: 'none',
    fontSize: '20px',
    cursor: 'pointer',
    color: '#64748b',
    padding: '6px',
    borderRadius: 0,
    transition: 'all 0.15s ease',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '36px',
    height: '36px',
    flexShrink: 0,
  };

  const contentStyles = {
    padding: '24px 28px',
    flex: '1 1 auto',
    minHeight: 0,
    overflowY: 'auto',
    overflowX: 'hidden',
    WebkitOverflowScrolling: 'touch',
    overscrollBehavior: 'contain',
    ...(contentStyle || {}),
  };

  const footerStyles = {
    padding: '16px 24px',
    borderTop: '1px solid #e2e8f0',
    backgroundColor: '#f8fafc',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: '12px',
    flex: '0 0 auto',
    flexShrink: 0,
    position: 'relative',
    zIndex: 2,
    width: '100%',
    boxSizing: 'border-box',
  };

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) onClose();
  };

  const handleCloseHover = (e, isEntering) => {
    e.target.style.backgroundColor = isEntering ? theme.colors.neutral[100] : 'transparent';
    e.target.style.color = isEntering ? theme.colors.neutral[600] : theme.colors.neutral[400];
  };

  const modalNode = (
    <div style={overlayStyles} className="modal-overlay-responsive" onClick={handleOverlayClick}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        style={modalStyles}
        className={`modal-responsive ${className}`}
      >
        {title && (
          <div style={headerStyles} className="modal-header-responsive">
            <h2 style={titleStyles}>{title}</h2>
            <button
              type="button"
              style={closeButtonStyles}
              onClick={onClose}
              onMouseEnter={(e) => handleCloseHover(e, true)}
              onMouseLeave={(e) => handleCloseHover(e, false)}
              aria-label="Close"
            >
              ×
            </button>
          </div>
        )}
        <div style={contentStyles} className="modal-content-responsive">
          {children}
        </div>
        {footer && (
          <div style={footerStyles} className="modal-footer-responsive">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalNode, document.body);
  }

  return modalNode;
}

// Add CSS animations
const styleSheet = document.createElement('style');
styleSheet.textContent = `
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes slideIn {
    from { opacity: 0; transform: translateY(-20px) scale(0.95); }
    to   { opacity: 1; transform: translateY(0) scale(1); }
  }
`;
if (!document.head.querySelector('style[data-component="Modal"]')) {
  styleSheet.setAttribute('data-component', 'Modal');
  document.head.appendChild(styleSheet);
}
