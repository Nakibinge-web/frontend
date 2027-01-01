import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import PullToRefresh from './PullToRefresh';
import { __resetNetworkStatusForTests } from '../../utils/networkStatus';

function setIosStandalone(value) {
  Object.defineProperty(window.navigator, 'standalone', {
    configurable: true,
    value,
  });
}

function setScrollY(value) {
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    value,
  });
}

function setNavigatorOnline(value) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value,
  });
}

function dispatchTouch(target, type, clientX, clientY) {
  const evt = new Event(type, { bubbles: true, cancelable: true });
  const touchList = type === 'touchend' || type === 'touchcancel' ? [] : [{ clientX, clientY }];
  Object.defineProperty(evt, 'touches', { value: touchList });
  target.dispatchEvent(evt);
  return evt;
}

describe('iPhone Home Screen PWA Pull-to-Refresh', () => {
  beforeEach(() => {
    __resetNetworkStatusForTests();
    setIosStandalone(false);
    setScrollY(0);
    setNavigatorOnline(true);
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    cleanup();
    setIosStandalone(false);
    setScrollY(0);
    setNavigatorOnline(true);
    __resetNetworkStatusForTests();
    vi.restoreAllMocks();
  });

  test('activates in iPhone Home Screen standalone mode and refreshes on pull past threshold', async () => {
    setIosStandalone(true);
    const onRefresh = vi.fn();
    render(
      <div>
        <PullToRefresh onRefresh={onRefresh} />
        <main data-testid="page-body">Hello iPhone PWA</main>
      </div>
    );

    const target = screen.getByTestId('page-body');

    await act(async () => {
      dispatchTouch(target, 'touchstart', 150, 40);
      dispatchTouch(target, 'touchmove', 150, 120); // deltaY = 80 -> pulling
    });
    expect(screen.getByTestId('pwa-pull-to-refresh-indicator')).toHaveTextContent(/Pull down to refresh/i);

    await act(async () => {
      dispatchTouch(target, 'touchmove', 150, 220); // deltaY = 180 -> past 72px threshold -> ready
    });
    expect(screen.getByTestId('pwa-pull-to-refresh-indicator')).toHaveTextContent(/Release to refresh/i);

    await act(async () => {
      dispatchTouch(target, 'touchend', 150, 220);
    });

    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });
  });

  test('does not hijack pull gestures outside standalone mode (normal Safari tab)', async () => {
    setIosStandalone(false);
    const onRefresh = vi.fn();
    render(
      <div>
        <PullToRefresh onRefresh={onRefresh} />
        <main data-testid="page-body">Browser Tab</main>
      </div>
    );

    const target = screen.getByTestId('page-body');
    await act(async () => {
      dispatchTouch(target, 'touchstart', 150, 40);
      dispatchTouch(target, 'touchmove', 150, 240);
      dispatchTouch(target, 'touchend', 150, 240);
    });

    expect(screen.queryByTestId('pwa-pull-to-refresh-indicator')).not.toBeInTheDocument();
    expect(onRefresh).not.toHaveBeenCalled();
  });

  test('ignores short pulls, scrolled pages, horizontal swipes, modals, and signature canvases', async () => {
    setIosStandalone(true);
    const onRefresh = vi.fn();
    render(
      <div>
        <PullToRefresh onRefresh={onRefresh} />
        <main data-testid="page-body">
          <canvas data-testid="sig-canvas" />
          <div role="dialog" data-testid="modal-box">Modal</div>
        </main>
      </div>
    );

    const body = screen.getByTestId('page-body');

    // 1. Short pull (< threshold) does NOT trigger refresh
    await act(async () => {
      dispatchTouch(body, 'touchstart', 150, 40);
      dispatchTouch(body, 'touchmove', 150, 90);
      dispatchTouch(body, 'touchend', 150, 90);
    });
    expect(onRefresh).not.toHaveBeenCalled();

    // 2. Horizontal swipe does NOT trigger refresh
    await act(async () => {
      dispatchTouch(body, 'touchstart', 50, 100);
      dispatchTouch(body, 'touchmove', 220, 120);
      dispatchTouch(body, 'touchend', 220, 120);
    });
    expect(onRefresh).not.toHaveBeenCalled();

    // 3. Touch inside signature canvas or open modal does NOT trigger refresh
    for (const ignoredEl of [screen.getByTestId('sig-canvas'), screen.getByTestId('modal-box')]) {
      await act(async () => {
        dispatchTouch(ignoredEl, 'touchstart', 150, 40);
        dispatchTouch(ignoredEl, 'touchmove', 150, 260);
        dispatchTouch(ignoredEl, 'touchend', 150, 260);
      });
      expect(onRefresh).not.toHaveBeenCalled();
    }

    // 4. Scrolled page (scrollY > 0) does NOT trigger refresh
    setScrollY(120);
    await act(async () => {
      dispatchTouch(body, 'touchstart', 150, 40);
      dispatchTouch(body, 'touchmove', 150, 260);
      dispatchTouch(body, 'touchend', 150, 260);
    });
    expect(onRefresh).not.toHaveBeenCalled();
  });

  test('shows offline saved-data notice instead of reloading when genuinely offline', async () => {
    setIosStandalone(true);
    setNavigatorOnline(false);
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

    const onRefresh = vi.fn();
    render(
      <div>
        <PullToRefresh onRefresh={onRefresh} />
        <main data-testid="page-body">Offline PWA</main>
      </div>
    );

    const body = screen.getByTestId('page-body');
    await act(async () => {
      dispatchTouch(body, 'touchstart', 150, 40);
      dispatchTouch(body, 'touchmove', 150, 240);
      dispatchTouch(body, 'touchend', 150, 240);
    });

    await waitFor(() => {
      expect(screen.getByTestId('pwa-pull-to-refresh-indicator')).toHaveTextContent(
        /Offline — showing saved data/i
      );
    });
    expect(onRefresh).not.toHaveBeenCalled();
  });
});
