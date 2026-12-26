export const THEME_STORAGE_KEY = 'catalogplus_theme';
export const THEME_CHANGE_EVENT = 'catalogplus_theme_changed';

export function normalizeThemeMode(value) {
  return String(value || '').toLowerCase() === 'dark' ? 'dark' : 'light';
}

export function getStoredThemeMode() {
  if (typeof window === 'undefined') return 'light';
  try {
    return normalizeThemeMode(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'light';
  }
}

export function applyThemeMode(mode) {
  const normalized = normalizeThemeMode(mode);

  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', normalized);
    document.documentElement.classList.toggle('dark-mode', normalized === 'dark');
    if (document.body) {
      document.body.setAttribute('data-theme', normalized);
      document.body.classList.toggle('dark-mode', normalized === 'dark');
    }
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage persistence errors in restricted environments
    }
    try {
      window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: { theme: normalized } }));
    } catch {
      // Ignore event dispatch errors
    }
  }

  return normalized;
}

export function initThemeMode() {
  return applyThemeMode(getStoredThemeMode());
}

export function toggleThemeMode() {
  const current = getStoredThemeMode();
  return applyThemeMode(current === 'dark' ? 'light' : 'dark');
}
