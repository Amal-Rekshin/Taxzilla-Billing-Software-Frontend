import { createContext, useContext, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import {
  askToDiscard, createForm, discardForm, draftScope, isUnsaved, markSaved, openForm, syncDraftScope, touchForm,
} from '../../utils/unsavedForms';

const FormContext = createContext(null);
const TOUCH_EVENTS = ['pointerdown', 'keydown', 'click', 'input', 'change'];
const draftEpoch = {}; // the epoch each form's stored draft belongs to

/** Called by a form: the tabs it shows now. `extra`: other unsaved work, e.g. chosen files. */
export function useUnsavedTabs(tabs, extra = false) {
  const form = useContext(FormContext);
  useLayoutEffect(() => {
    if (!form) return;
    form.tabs = Array.isArray(tabs) ? tabs.filter(Boolean) : [];
    form.extra = Boolean(extra);
  }, [form, tabs, extra]);
}

/**
 * Wraps a document form so its unsaved work stays with one user and firm and is never lost without a question:
 * a firm or user change restarts a new document empty and closes an edit; closing asks first; saving does not.
 */
export default function withDraftScope(Form, { key, clearDraft, editProp = 'editData', keepsDraft = false }) {
  function Scoped(props) {
    useState(() => syncDraftScope({ later: true }));
    const epoch = useSyncExternalStore(draftScope.subscribe, draftScope.getEpoch, draftScope.getEpoch);
    const [openedIn] = useState(epoch);
    const editing = Boolean(props[editProp]);
    const stale = editing && epoch !== openedIn; // a saved document of the firm that was left
    const { onClose } = props;
    useEffect(() => {
      if (stale) onClose?.();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stale]);
    if (stale) return null;
    return <ScopedForm key={epoch} epoch={epoch} editing={editing} formProps={props} />;
  }

  function ScopedForm({ epoch, editing, formProps }) {
    const [form] = useState(() => {
      const name = typeof key === 'function' ? key(formProps) : key;
      const clear = () => clearDraft(formProps);
      // A form that was open during the switch may have stored its old tabs once more; drop them before it reads them.
      if (draftEpoch[name] !== undefined && draftEpoch[name] !== epoch) clear();
      draftEpoch[name] = epoch;
      return createForm({ key: name, editing, keepsDraft, clearDraft: clear });
    });

    useEffect(() => {
      const close = openForm(form);
      const touch = () => touchForm(form);
      TOUCH_EVENTS.forEach((evt) => window.addEventListener(evt, touch, true));
      return () => {
        TOUCH_EVENTS.forEach((evt) => window.removeEventListener(evt, touch, true));
        close();
      };
    }, [form]);

    const onSave = formProps.onSave && ((...args) => {
      markSaved(form);
      return formProps.onSave(...args);
    });
    const onClose = formProps.onClose && ((...args) => {
      const discard = args[0]?.discardDraft === true;
      if (!isUnsaved(form) || (form.keepsDraft && !discard)) {
        if (discard && !editing) discardForm(form);
        formProps.onClose();
        return;
      }
      askToDiscard('leave').then((ok) => {
        if (!ok) return;
        discardForm(form);
        formProps.onClose();
      });
    });

    return (
      <FormContext.Provider value={form}>
        <Form {...formProps} onSave={onSave} onClose={onClose} />
      </FormContext.Provider>
    );
  }

  Scoped.displayName = `withDraftScope(${Form.displayName || Form.name || 'Form'})`;
  return Scoped;
}
