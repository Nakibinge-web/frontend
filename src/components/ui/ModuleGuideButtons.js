import React, { useState } from 'react';
import { getModuleGuide } from '../../config/moduleGuides';
import ModuleGuideModal from './ModuleGuideModal';

export default function ModuleGuideButtons({
  moduleId,
  variant = 'light',
  className = '',
  style = undefined,
}) {
  const guide = getModuleGuide(moduleId);
  const [openDevice, setOpenDevice] = useState(null);

  if (!guide) return null;

  return (
    <>
      <div
        className={`module-guide-bar module-guide-bar--${variant}${className ? ` ${className}` : ''}`}
        data-testid={`module-guide-bar-${moduleId}`}
        style={style}
      >
        <button
          type="button"
          className={`btn-module-guide module-guide-btn module-guide-btn--${variant}`}
          data-testid={`module-guide-desktop-btn-${moduleId}`}
          aria-label={`How to use the ${guide.sectionName} on Desktop`}
          onClick={() => setOpenDevice('desktop')}
        >
          <i className="fa-solid fa-desktop" aria-hidden="true" />
          <span>How to use the {guide.sectionName} (Desktop)</span>
        </button>
        <button
          type="button"
          className={`btn-module-guide module-guide-btn module-guide-btn--${variant}`}
          data-testid={`module-guide-mobile-btn-${moduleId}`}
          aria-label={`How to use the ${guide.sectionName} on Mobile`}
          onClick={() => setOpenDevice('mobile')}
        >
          <i className="fa-solid fa-mobile-screen-button" aria-hidden="true" />
          <span>How to use the {guide.sectionName} (Mobile)</span>
        </button>
      </div>

      <ModuleGuideModal
        isOpen={Boolean(openDevice)}
        onClose={() => setOpenDevice(null)}
        guide={guide}
        initialDevice={openDevice || 'desktop'}
      />
    </>
  );
}
