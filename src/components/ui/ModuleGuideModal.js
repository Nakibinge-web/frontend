import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';

function formatClock(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export default function ModuleGuideModal({
  isOpen,
  onClose,
  guide,
  initialDevice = 'desktop',
}) {
  const [device, setDevice] = useState(initialDevice);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hasError, setHasError] = useState(false);
  const videoRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setDevice(initialDevice || 'desktop');
      setCurrentTime(0);
      setDuration(0);
      setHasError(false);
    }
  }, [isOpen, initialDevice, guide?.id]);

  // Auto-play with sound whenever modal opens or device switches
  useEffect(() => {
    if (!isOpen || !guide) return undefined;
    const vid = videoRef.current;
    if (!vid) return undefined;

    vid.muted = isMuted;
    vid.volume = volume;
    setCurrentTime(0);
    setHasError(false);

    let active = true;
    const tryPlay = () => {
      if (!active || !vid || typeof vid.play !== 'function') return;
      const promise = vid.play();
      if (promise && typeof promise.then === 'function') {
        promise
          .then(() => {
            if (active) setIsPlaying(true);
          })
          .catch(() => {
            if (active) setIsPlaying(false);
          });
      }
    };

    tryPlay();

    return () => {
      active = false;
      if (vid && typeof vid.pause === 'function') {
        vid.pause();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, device, guide?.id]);

  const togglePlay = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      const p = typeof vid.play === 'function' ? vid.play() : null;
      if (p && typeof p.then === 'function') {
        p.then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      } else {
        setIsPlaying(true);
      }
    } else if (typeof vid.pause === 'function') {
      vid.pause();
      setIsPlaying(false);
    }
  }, []);

  const toggleMute = useCallback(() => {
    const vid = videoRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (vid) {
      vid.muted = nextMuted;
      if (!nextMuted && vid.volume === 0) {
        vid.volume = 1;
        setVolume(1);
      }
    }
  }, [isMuted]);

  const handleVolumeChange = useCallback((e) => {
    const val = parseFloat(e.target.value);
    const clamped = Number.isFinite(val) ? Math.max(0, Math.min(1, val)) : 1;
    setVolume(clamped);
    const nextMuted = clamped === 0;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.volume = clamped;
      videoRef.current.muted = nextMuted;
    }
  }, []);

  const handleSeek = useCallback((e) => {
    const val = parseFloat(e.target.value);
    if (!Number.isFinite(val)) return;
    setCurrentTime(val);
    if (videoRef.current) {
      videoRef.current.currentTime = val;
    }
  }, []);

  const handleReplay = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = 0;
    setCurrentTime(0);
    if (typeof vid.play === 'function') {
      const p = vid.play();
      if (p && typeof p.then === 'function') {
        p.then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      } else {
        setIsPlaying(true);
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      } else if (e.key === ' ' && e.target?.tagName !== 'INPUT' && e.target?.tagName !== 'BUTTON') {
        e.preventDefault();
        togglePlay();
      } else if ((e.key === 'm' || e.key === 'M') && e.target?.tagName !== 'INPUT') {
        toggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose, togglePlay, toggleMute]);

  if (!isOpen || !guide) return null;

  const isMobileVideo = device === 'mobile';
  const activeSrc = isMobileVideo ? guide.mobileVideo : guide.desktopVideo;

  const modalContent = (
    <div
      className="module-guide-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="module-guide-modal-title"
      data-testid="module-guide-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`module-guide-dialog${isMobileVideo ? ' is-mobile-video' : ''}`}
        data-testid="module-guide-dialog"
      >
        {/* Modal Header */}
        <div className="module-guide-header">
          <div className="module-guide-header-copy">
            <span className="module-guide-kicker">
              {isMobileVideo ? 'MOBILE VIDEO GUIDE' : 'DESKTOP VIDEO GUIDE'}
            </span>
            <h2 id="module-guide-modal-title" className="module-guide-title">
              How to use the {guide.sectionName}
            </h2>
          </div>

          <div className="module-guide-header-actions">
            <div className="module-guide-device-switch" role="group" aria-label="Switch guide device view">
              <button
                type="button"
                className={`module-guide-switch-btn${device === 'desktop' ? ' is-active' : ''}`}
                data-testid="module-guide-switch-desktop"
                onClick={() => setDevice('desktop')}
              >
                <i className="fa-solid fa-desktop" aria-hidden="true" />
                <span>Desktop</span>
              </button>
              <button
                type="button"
                className={`module-guide-switch-btn${device === 'mobile' ? ' is-active' : ''}`}
                data-testid="module-guide-switch-mobile"
                onClick={() => setDevice('mobile')}
              >
                <i className="fa-solid fa-mobile-screen-button" aria-hidden="true" />
                <span>Mobile</span>
              </button>
            </div>

            <button
              type="button"
              className="module-guide-close-btn"
              data-testid="module-guide-close-btn"
              aria-label="Close tutorial video"
              onClick={onClose}
            >
              <i className="fa-solid fa-xmark" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Video Stage */}
        <div className={`module-guide-stage${isMobileVideo ? ' is-portrait' : ' is-landscape'}`}>
          {hasError ? (
            <div className="module-guide-error" data-testid="module-guide-error">
              <i className="fa-solid fa-circle-exclamation" aria-hidden="true" />
              <p>Could not load this tutorial video right now. Please try again.</p>
              <button type="button" className="module-guide-ctrl-btn" onClick={() => setHasError(false)}>
                Retry
              </button>
            </div>
          ) : (
            <video
              key={activeSrc}
              ref={videoRef}
              src={activeSrc}
              playsInline
              preload="metadata"
              muted={isMuted}
              data-testid="module-guide-video"
              className="module-guide-video"
              onClick={togglePlay}
              onLoadedMetadata={(e) => {
                setDuration(e.currentTarget.duration || 0);
                e.currentTarget.muted = isMuted;
                e.currentTarget.volume = volume;
              }}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
              onError={() => setHasError(true)}
            />
          )}
        </div>

        {/* Custom Accessible Controls Bar */}
        <div className="module-guide-controls" data-testid="module-guide-controls">
          <div className="module-guide-controls-left">
            <button
              type="button"
              className="module-guide-ctrl-btn is-primary"
              data-testid="module-guide-play-pause"
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              onClick={togglePlay}
            >
              <i className={`fa-solid ${isPlaying ? 'fa-pause' : 'fa-play'}`} aria-hidden="true" />
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              className="module-guide-ctrl-btn"
              data-testid="module-guide-mute-toggle"
              aria-label={isMuted ? 'Unmute video' : 'Mute video'}
              onClick={toggleMute}
            >
              <i className={`fa-solid ${isMuted || volume === 0 ? 'fa-volume-xmark' : 'fa-volume-high'}`} aria-hidden="true" />
              <span>{isMuted || volume === 0 ? 'Unmute' : 'Mute'}</span>
            </button>

            <button
              type="button"
              className="module-guide-ctrl-btn"
              data-testid="module-guide-replay"
              aria-label="Replay video from start"
              onClick={handleReplay}
            >
              <i className="fa-solid fa-rotate-left" aria-hidden="true" />
              <span className="module-guide-hide-xs">Replay</span>
            </button>
          </div>

          <div className="module-guide-scrubber-wrap">
            <span className="module-guide-time">{formatClock(currentTime)}</span>
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(currentTime, duration || 0)}
              onChange={handleSeek}
              aria-label="Video playback progress"
              data-testid="module-guide-seek"
              className="module-guide-range"
            />
            <span className="module-guide-time">{formatClock(duration)}</span>
          </div>

          <div className="module-guide-volume-wrap">
            <label htmlFor="module-guide-volume" className="module-guide-volume-label">
              Vol
            </label>
            <input
              id="module-guide-volume"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={handleVolumeChange}
              aria-label="Audio volume"
              data-testid="module-guide-volume"
              className="module-guide-range module-guide-volume-range"
            />
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
