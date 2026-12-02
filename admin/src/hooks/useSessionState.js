import { useEffect, useState } from 'react';

/** State that survives leaving the page and coming back in the same tab. */
export default function useSessionState(key, initialValue) {
  const storageKey = `ama-admin:${key}`;

  const [value, setValue] = useState(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw == null) return initialValue;
      return JSON.parse(raw);
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      /* ignore quota / private mode */
    }
  }, [storageKey, value]);

  return [value, setValue];
}
