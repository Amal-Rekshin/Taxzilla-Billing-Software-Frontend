import { useContext, useEffect, useSyncExternalStore } from 'react';
import { UNSAFE_NavigationContext } from 'react-router-dom';
import { askToDiscard, discardForm, formsLostOnLeave, unsavedForms, unsavedQuestion } from '../../utils/unsavedForms';
import AppConfirmationModal from './AppConfirmationModal';

const pathOf = (to) => (typeof to === 'string' ? to.split(/[?#]/)[0] : to?.pathname || '');

/**
 * Mounted once in the app. Asks before unsaved document work is lost by an in-app link, a refresh or a closed tab.
 * BrowserRouter has no useBlocker, so push/replace wait on the navigator (as useUnsavedChangesGuard does). The
 * browser's Back button cannot be held back; the draft is still there when the user goes Forward again.
 */
export default function UnsavedWorkGuard() {
  const { navigator } = useContext(UNSAFE_NavigationContext);
  const question = useSyncExternalStore(unsavedQuestion.subscribe, unsavedQuestion.get, unsavedQuestion.get);

  useEffect(() => {
    const warn = (e) => {
      if (unsavedForms().length === 0) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    const original = { push: navigator.push, replace: navigator.replace };
    for (const method of ['push', 'replace']) {
      navigator[method] = (to, ...rest) => {
        const go = () => original[method].call(navigator, to, ...rest);
        const lost = formsLostOnLeave();
        // Signing out or an expired session must never be held back.
        if (lost.length === 0 || /login|maintenance/.test(pathOf(to))) {
          go();
          return;
        }
        askToDiscard('leave').then((ok) => {
          if (!ok) return;
          lost.forEach(discardForm);
          go();
        });
      };
    }
    return () => {
      window.removeEventListener('beforeunload', warn);
      navigator.push = original.push;
      navigator.replace = original.replace;
    };
  }, [navigator]);

  return (
    <AppConfirmationModal
      isOpen={Boolean(question)}
      title="You have unsaved changes"
      description={question?.text}
      confirmText="Discard changes"
      cancelText="Keep editing"
      variant="warning"
      onConfirm={() => unsavedQuestion.answer(true)}
      onCancel={() => unsavedQuestion.answer(false)}
    />
  );
}
