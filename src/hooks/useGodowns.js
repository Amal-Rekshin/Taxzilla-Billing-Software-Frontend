import { useState, useEffect, useCallback } from 'react';
import itemsStorage, { deduplicateGodowns } from '../utils/itemsStorage';

const FALLBACK_GODOWNS = [
  { id: 'default-main-godown', name: 'Main Godown', type: 'Main Godown', isDefault: true },
];

export function useGodowns() {
  const getCleanGodowns = useCallback(() => {
    const list = itemsStorage.getGodowns();
    if (Array.isArray(list) && list.length > 0) {
      return typeof deduplicateGodowns === 'function' ? deduplicateGodowns(list) : list;
    }
    return FALLBACK_GODOWNS;
  }, []);

  const [godowns, setGodowns] = useState(getCleanGodowns);

  useEffect(() => {
    // Ensure backend sync is requested
    itemsStorage.syncFromBackend().then(() => {
      setGodowns(getCleanGodowns());
    }).catch(() => {});

    const handleUpdate = (e) => {
      const key = e?.detail?.key;
      if (!key || key === itemsStorage.KEYS.GODOWNS || key === 'all' || key === 'godowns') {
        setGodowns(getCleanGodowns());
      }
    };
    window.addEventListener(itemsStorage.EVENT_NAME, handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener(itemsStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [getCleanGodowns]);

  const godownNames = Array.from(
    new Set(
      (godowns || [])
        .map((g) => (typeof g === 'string' ? g : (g?.name || 'Main Godown')).replace(/^Godown:\s*/i, '').trim())
        .filter(Boolean)
    )
  );

  return { godowns, godownNames };
}

export default useGodowns;
