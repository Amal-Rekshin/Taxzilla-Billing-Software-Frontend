/**
 * The one draft of the Permission Matrix and Permission Templates pages (Owner and Developer panels).
 *
 * The saved configuration is the React Query cache; this store holds only what differs from it:
 *   drafts:      { [templateId]: { version, codes: { [code]: true | false }, name?, description? } }
 *   newTemplate: null | { name, description, permissionCodes, initial }
 * `version` is the server version the first edit was made on, so a save over someone else's change is refused.
 * Nothing here talks to the server.
 */
const EMPTY = { drafts: {}, newTemplate: null };

let state = EMPTY;
let ownerId = null;
const listeners = new Set();

function set(next) {
  if (next === state) return;
  state = next;
  listeners.forEach((l) => l());
}

export const permissionDrafts = {
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => state,
  reset: () => set(EMPTY),
  /** Drafts belong to one account; another sign-in in the same tab starts empty. */
  switchAccount(id) {
    if (id !== ownerId) {
      ownerId = id;
      state = EMPTY;
    }
  },

  setCodes(template, codes, checked) {
    const saved = new Set(template.permissionCodes || []);
    update(template, (draft) => {
      const next = { ...draft.codes };
      for (const code of codes) {
        if (saved.has(code) === checked) delete next[code];
        else next[code] = checked;
      }
      return { ...draft, codes: next };
    });
  },

  setField(template, field, value) {
    update(template, (draft) => {
      const next = { ...draft, [field]: value };
      if (value === (template[field] || '')) delete next[field];
      return next;
    });
  },

  discard(ids) {
    const drafts = { ...state.drafts };
    ids.forEach((id) => delete drafts[id]);
    set({ ...state, drafts });
  },

  /** Keeps the edits but bases them on the latest saved version. */
  rebase(templates) {
    const byId = new Map(templates.map((t) => [t.id, t]));
    const drafts = {};
    for (const [id, draft] of Object.entries(state.drafts)) {
      const template = byId.get(id);
      const pruned = template && prune(template, { ...draft, version: template.version });
      if (pruned) drafts[id] = pruned;
    }
    set({ ...state, drafts });
  },

  /** After a reload: drops edits that the saved state already contains. A lost save response resolves itself here. */
  reconcile(templates) {
    let changed = false;
    const drafts = { ...state.drafts };
    for (const template of templates) {
      const draft = drafts[template.id];
      if (!draft || draft.version === template.version) continue;
      const pruned = prune(template, draft);
      if (!pruned) {
        delete drafts[template.id];
        changed = true;
      } else if (countEdits(pruned) !== countEdits(draft)) {
        drafts[template.id] = pruned;
        changed = true;
      }
    }
    if (changed) set({ ...state, drafts });
  },

  startNew(initial) {
    set({ ...state, newTemplate: { ...initial, initial } });
  },
  editNew(patch) {
    if (state.newTemplate) set({ ...state, newTemplate: { ...state.newTemplate, ...patch } });
  },
  clearNew() {
    if (state.newTemplate) set({ ...state, newTemplate: null });
  },
};

function update(template, fn) {
  const current = state.drafts[template.id] || { version: template.version, codes: {} };
  const next = fn(current);
  const drafts = { ...state.drafts };
  if (countEdits(next) === 0) delete drafts[template.id];
  else drafts[template.id] = next;
  set({ ...state, drafts });
}

function prune(template, draft) {
  const saved = new Set(template.permissionCodes || []);
  const codes = {};
  for (const [code, checked] of Object.entries(draft.codes)) {
    if (saved.has(code) !== checked) codes[code] = checked;
  }
  const next = { ...draft, codes };
  for (const field of ['name', 'description']) {
    if (next[field] !== undefined && next[field] === (template[field] || '')) delete next[field];
  }
  return countEdits(next) === 0 ? null : next;
}

export function countEdits(draft) {
  if (!draft) return 0;
  return Object.keys(draft.codes).length
    + (draft.name !== undefined ? 1 : 0)
    + (draft.description !== undefined ? 1 : 0);
}

/** The template as it will look after saving. Returns the same object when there is no draft. */
export function applyDraft(template, draft) {
  if (!draft) return template;
  const codes = new Set(template.permissionCodes || []);
  for (const [code, checked] of Object.entries(draft.codes)) {
    if (checked) codes.add(code);
    else codes.delete(code);
  }
  return {
    ...template,
    name: draft.name ?? template.name,
    description: draft.description ?? template.description,
    permissionCodes: Array.from(codes),
  };
}

/** The request body: only changed templates, fields and codes. */
export function buildChanges(drafts, ids = Object.keys(drafts)) {
  return ids.filter((id) => drafts[id]).map((id) => {
    const draft = drafts[id];
    const entries = Object.entries(draft.codes);
    return {
      templateId: id,
      version: draft.version,
      ...(draft.name !== undefined ? { name: draft.name.trim() } : {}),
      ...(draft.description !== undefined ? { description: draft.description.trim() } : {}),
      add: entries.filter(([, checked]) => checked).map(([code]) => code),
      remove: entries.filter(([, checked]) => !checked).map(([code]) => code),
    };
  });
}

export function isNewTemplateDirty(draft) {
  if (!draft) return false;
  const { initial } = draft;
  return draft.name !== initial.name
    || draft.description !== initial.description
    || draft.permissionCodes.length !== initial.permissionCodes.length
    || draft.permissionCodes.some((c) => !initial.permissionCodes.includes(c));
}
