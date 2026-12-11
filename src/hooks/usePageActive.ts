import { useSyncExternalStore } from 'react';

export const IDLE_TIMEOUT_MS = 5 * 60 * 1000;
const ACTIVITY_THROTTLE_MS = 1000;
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart'] as const;

let active = true;
let timer: ReturnType<typeof setTimeout> | undefined;
let lastActivity = 0;
let listening = false;
const listeners = new Set<() => void>();

function isVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden';
}

function emit() {
  listeners.forEach((listener) => listener());
}

function setActive(next: boolean) {
  if (active === next) return;
  active = next;
  emit();
}

function clearTimer() {
  if (timer === undefined) return;
  clearTimeout(timer);
  timer = undefined;
}

function scheduleIdle() {
  clearTimer();
  if (!isVisible()) {
    setActive(false);
    return;
  }
  setActive(true);
  timer = setTimeout(() => {
    timer = undefined;
    setActive(false);
  }, IDLE_TIMEOUT_MS);
}

function onActivity() {
  if (!isVisible()) return;
  // Mousemove fires continuously; one timer reset per second is enough.
  const now = Date.now();
  if (now - lastActivity < ACTIVITY_THROTTLE_MS) return;
  lastActivity = now;
  scheduleIdle();
}

function onVisibilityChange() {
  lastActivity = Date.now();
  scheduleIdle();
}

function start() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  lastActivity = Date.now();
  document.addEventListener('visibilitychange', onVisibilityChange);
  ACTIVITY_EVENTS.forEach((event) => {
    window.addEventListener(event, onActivity, { passive: true });
  });
  // Scroll does not bubble; capture it from any scroll container.
  document.addEventListener('scroll', onActivity, { passive: true, capture: true });
  scheduleIdle();
}

function stop() {
  if (!listening) return;
  listening = false;
  clearTimer();
  document.removeEventListener('visibilitychange', onVisibilityChange);
  ACTIVITY_EVENTS.forEach((event) => {
    window.removeEventListener(event, onActivity);
  });
  document.removeEventListener('scroll', onActivity, true);
  active = true;
  lastActivity = 0;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop();
  };
}

function getSnapshot() {
  return active && isVisible();
}

function getServerSnapshot() {
  return true;
}

/**
 * True while the tab is visible and the user interacted within the last five
 * minutes. Polling stops in hidden tabs and after five minutes without input.
 */
export function usePageActive(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
