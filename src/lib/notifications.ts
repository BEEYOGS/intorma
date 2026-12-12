/** Sinkronisasi ringan antar komponen inbox tanpa menambah state global. */
export const NOTIFICATIONS_CHANGED_EVENT = 'intorma:notifications-changed';

export function announceNotificationsChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
}
