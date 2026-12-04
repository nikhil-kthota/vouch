// No login in this version (see README). The clerk's name is kept on this device and
// attached to every edit and decision so the audit trail says who did what.
const KEY = 'vouch.clerk';

export function getActor() {
  try { return localStorage.getItem(KEY) || ''; } catch { return ''; }
}
export function setActor(name) {
  try { localStorage.setItem(KEY, name.trim().slice(0, 60)); } catch { /* private mode */ }
  window.dispatchEvent(new Event('vouch:actor'));
}
