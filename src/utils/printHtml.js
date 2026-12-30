/**
 * Print an HTML document across desktop, Android, and iPhone (iOS Safari / standalone PWA).
 * Uses window.open when allowed, and seamlessly falls back to a hidden iframe when
 * iOS Safari or standalone PWA mode blocks pop-ups.
 */
export function printHtmlDocument(html) {
  const triggerPrintOnce = (targetWin, cleanup) => {
    let printed = false;
    const run = () => {
      if (printed) return;
      printed = true;
      try {
        targetWin.focus();
        targetWin.print();
      } catch {
        // Ignore print errors in headless/restricted environments
      }
      if (typeof cleanup === 'function') {
        setTimeout(cleanup, 1500);
      }
    };

    if (typeof targetWin.addEventListener === 'function') {
      targetWin.addEventListener('load', () => {
        setTimeout(run, 300);
      });
    }

    // Fallback in case `load` already fired synchronously after document.close() (common on iOS Safari)
    setTimeout(run, 650);
  };

  let win;
  try {
    win = window.open('', '_blank', 'width=800,height=900');
  } catch {
    win = null;
  }

  if (win && win.document) {
    win.document.write(html);
    win.document.close();
    triggerPrintOnce(win);
    return true;
  }

  // Fallback for iPhone Safari / iOS Home Screen PWA where window.open is blocked
  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';

  document.body.appendChild(iframe);

  const frameWin = iframe.contentWindow;
  const frameDoc = frameWin?.document;
  if (!frameWin || !frameDoc) {
    iframe.remove();
    return false;
  }

  frameDoc.open();
  frameDoc.write(html);
  frameDoc.close();

  triggerPrintOnce(frameWin, () => {
    try {
      iframe.remove();
    } catch {
      // Ignore cleanup errors
    }
  });

  return true;
}
