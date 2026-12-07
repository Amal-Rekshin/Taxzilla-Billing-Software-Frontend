import { useEffect, useState } from 'react';

/**
 * A number that changes whenever one of the given storages receives new data. Put it in the dependency list of a
 * useMemo that reads those storages, so the screen fills in when the data arrives after the first render.
 */
export default function useStorageVersion(...storages) {
  const events = storages.map((s) => s?.EVENT_NAME).filter(Boolean).join('|');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    const names = events.split('|').filter(Boolean);
    names.forEach((n) => window.addEventListener(n, bump));
    return () => names.forEach((n) => window.removeEventListener(n, bump));
  }, [events]);
  return version;
}
