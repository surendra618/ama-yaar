import { useEffect, useState } from 'react';
import api from './axios';

const CACHE_KEY = 'ay_phone_login_enabled';

function readCachedFlag() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return null;
}

let state = {
  enabled: readCachedFlag() ?? false,
  ready: false,
};

let inFlight = null;
const listeners = new Set();

function notify() {
  const snapshot = { ...state };
  listeners.forEach((fn) => fn(snapshot));
}

export function loadPhoneLoginSetting({ force = false } = {}) {
  if (inFlight && (!force || !state.ready)) return inFlight;

  const req = api
    .get('/settings/delivery', { skipLoader: true, skipErrorToast: true })
    .then((res) => {
      const val = res.data?.data?.phoneLoginEnabled;
      const enabled =
        typeof val === 'boolean'
          ? val
          : import.meta.env.VITE_ENABLE_PHONE_LOGIN === 'true';
      state = { enabled, ready: true };
      try {
        localStorage.setItem(CACHE_KEY, String(enabled));
      } catch {
        // ignore storage errors
      }
      notify();
      return state;
    })
    .catch(() => {
      if (!state.ready) {
        const cached = readCachedFlag();
        state = {
          enabled:
            cached !== null
              ? cached
              : import.meta.env.VITE_ENABLE_PHONE_LOGIN === 'true',
          ready: true,
        };
        notify();
      }
      return state;
    })
    .finally(() => {
      if (inFlight === req) inFlight = null;
    });

  inFlight = req;
  return req;
}

export function getPhoneLoginState() {
  return { ...state };
}

export function usePhoneLoginSetting(refreshTrigger = false) {
  const [snapshot, setSnapshot] = useState(() => ({ ...state }));

  useEffect(() => {
    listeners.add(setSnapshot);
    setSnapshot({ ...state });
    if (!state.ready || refreshTrigger) {
      loadPhoneLoginSetting({ force: state.ready && Boolean(refreshTrigger) });
    }
    return () => {
      listeners.delete(setSnapshot);
    };
  }, [refreshTrigger]);

  return snapshot;
}
