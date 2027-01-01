/* ── Shared password strength & username validation helpers ── */

export const MIN_PASSWORD_STRENGTH = 3; // Good (3) or Strong (4)
export const MIN_REGISTRATION_PASSWORD_STRENGTH = MIN_PASSWORD_STRENGTH;

export const STRENGTH_LABEL = ['', 'Weak', 'Fair', 'Good', 'Strong'];
export const STRENGTH_COLOR = ['', '#ef4444', '#f59e0b', '#10b981', '#059669'];

export function getStrength(pwd) {
  if (!pwd) return 0;
  const hasMinLength = pwd.length >= 8;
  const classCount =
    (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd) ? 1 : 0) +
    (/[0-9]/.test(pwd) ? 1 : 0) +
    (/[^A-Za-z0-9]/.test(pwd) ? 1 : 0);

  // Passwords shorter than 8 characters can never be rated Good or Strong
  if (!hasMinLength) {
    return Math.min(2, Math.max(1, classCount));
  }

  return 1 + classCount;
}

export function isGoodOrStrongPassword(pwd) {
  return typeof pwd === 'string' && pwd.length >= 8 && getStrength(pwd) >= MIN_PASSWORD_STRENGTH;
}

// Accepts letters, numbers, and special characters (plain letters without numbers/symbols
// are equally valid). Rejects whitespace and control characters.
export const USERNAME_REGEX = /^\S+$/;

function hasControlCharacter(value) {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 31 || code === 127) return true;
  }
  return false;
}

export function isValidUsername(username) {
  if (typeof username !== 'string') return false;
  const trimmed = username.trim();
  return (
    trimmed.length >= 3 &&
    trimmed.length <= 30 &&
    USERNAME_REGEX.test(trimmed) &&
    !hasControlCharacter(trimmed)
  );
}
