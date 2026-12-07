import { useState } from 'react';
import { useNavigationType } from 'react-router-dom';

/**
 * Wraps a document creation screen. Every time the screen is opened for a new document (any navigation except
 * browser Back/Forward), it starts from a completely fresh form: unsaved draft tabs of that screen and any
 * remembered "edit" record are cleared before the screen mounts. Give it {@code key={location.key}} so the
 * screen is remounted on each opening. Opening with edit data, or going Back to the screen, keeps that data.
 */
export default function FreshDocumentRoute({ editData, reset, children }) {
  const navigationType = useNavigationType();
  useState(() => {
    if (!editData && navigationType !== 'POP') {
      try {
        reset?.();
      } catch {
        /* a failed reset must not block the screen */
      }
    }
    return null;
  });
  return children;
}
