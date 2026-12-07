import { useEffect, useRef } from 'react';

/**
 * Custom hook to detect clicks outside of a referenced element.
 * @param {Function} callback - Function called when a click or Escape occurs outside
 * @param {boolean} active - Whether the listener should be active
 * @returns {React.RefObject} - Ref to attach to the container element
 */
export default function useClickOutside(callback, active = true) {
  const ref = useRef(null);

  useEffect(() => {
    if (!active) return;

    const handleClickOutside = (event) => {
      if (ref.current && !ref.current.contains(event.target)) {
        callback(event);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        callback(event);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [callback, active]);

  return ref;
}
