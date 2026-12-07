import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import api, { authStore } from '../../services/api';
import { applyDraft, buildChanges, countEdits, isNewTemplateDirty, permissionDrafts } from './permissionDrafts';

const MATRIX_KEY = ['owner', 'permission-matrix'];
const TEMPLATES_KEY = ['owner', 'templates'];
const NONE = [];

/** Their names carry rules on the server, so they cannot be renamed. */
export const BUILT_IN_TEMPLATES = new Set([
  'DEVELOPER_DEFAULT', 'OWNER_DEFAULT', 'SUPER_ADMIN_DEFAULT', 'ADMIN_DEFAULT', 'USER_DEFAULT',
]);

// A template keeps its identity until its own draft changes, so only edited columns and cards are recalculated.
const views = new WeakMap();
function viewOf(saved, draft) {
  const hit = views.get(saved);
  if (hit && hit.draft === draft) return hit.view;
  const view = applyDraft(saved, draft);
  views.set(saved, { draft, view });
  return view;
}

const byName = (a, b) => (a.name || '').localeCompare(b.name || '');

/** Saved configuration, drafts and the explicit save operations shared by both permission pages. */
export function usePermissionManagement({ isDev, enabled = true }) {
  permissionDrafts.switchAccount(authStore.getUser?.()?.id ?? null);
  const queryClient = useQueryClient();
  const { drafts, newTemplate } = useSyncExternalStore(permissionDrafts.subscribe, permissionDrafts.get, permissionDrafts.get);
  const { data, isLoading, isFetching, error: loadError, refetch } = useQuery({
    queryKey: MATRIX_KEY,
    queryFn: () => api.owner.permissionMatrix.get(),
    enabled,
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const inFlight = useRef(false);

  const allPermissions = data?.allPermissions || NONE;
  const savedTemplates = data?.templates || NONE;

  useEffect(() => {
    if (savedTemplates.length > 0) permissionDrafts.reconcile(savedTemplates);
  }, [savedTemplates]);

  const savedById = useMemo(() => new Map(savedTemplates.map((t) => [t.id, t])), [savedTemplates]);

  const templates = useMemo(() => savedTemplates.map((t) => viewOf(t, drafts[t.id])), [savedTemplates, drafts]);

  const pendingIds = useMemo(() => Object.keys(drafts), [drafts]);
  const pendingCount = useMemo(() => Object.values(drafts).reduce((n, d) => n + countEdits(d), 0), [drafts]);
  const outdatedIds = useMemo(
    () => (data ? pendingIds.filter((id) => savedById.get(id)?.version !== drafts[id].version) : NONE),
    [data, pendingIds, savedById, drafts],
  );

  const isTemplateLocked = useCallback((t) => t.name === 'DEVELOPER_DEFAULT' && !isDev, [isDev]);

  /** Runs one server operation at a time, so a double click cannot send it twice. */
  const run = useCallback(async (operation, fallbackMessage) => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      setFeedback(await operation());
      return true;
    } catch (err) {
      setError(err?.data?.message && err.status === 409 ? err.data.message : err?.message || fallbackMessage);
      if (err?.data?.code === 'TEMPLATE_VERSION_CONFLICT' || err?.code === 'TEMPLATE_VERSION_CONFLICT') {
        queryClient.invalidateQueries({ queryKey: MATRIX_KEY });
        queryClient.invalidateQueries({ queryKey: TEMPLATES_KEY });
      }
      return false;
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }, [queryClient]);

  /** Puts the confirmed server result into the two caches instead of loading everything again. */
  const patchCaches = useCallback(async (changeList) => {
    await queryClient.cancelQueries({ queryKey: MATRIX_KEY });
    queryClient.setQueryData(MATRIX_KEY, (old) => (old ? { ...old, templates: changeList(old.templates || []) } : old));
    queryClient.setQueryData(TEMPLATES_KEY, (old) => {
      if (!old) return old;
      return Array.isArray(old) ? changeList(old) : { ...old, items: changeList(old.items || []) };
    });
  }, [queryClient]);

  const save = useCallback((ids) => run(async () => {
    const current = permissionDrafts.get().drafts;
    const changes = buildChanges(current, ids);
    if (changes.length === 0) return null;
    if (changes.some((c) => c.name === '')) throw new Error('Template name is required.');
    const count = changes.reduce((n, c) => n + countEdits(current[c.templateId]), 0);
    const result = await api.owner.permissionMatrix.applyChanges(changes);
    const saved = new Map((result?.templates || []).map((t) => [t.id, t]));
    await patchCaches((list) => list.map((t) => saved.get(t.id) || t).sort(byName));
    permissionDrafts.discard(changes.map((c) => c.templateId));
    return `Saved ${count} change${count === 1 ? '' : 's'} in ${changes.length} template${changes.length === 1 ? '' : 's'}.`;
  }, 'Failed to save changes.'), [run, patchCaches]);

  const createTemplate = useCallback(() => run(async () => {
    const draft = permissionDrafts.get().newTemplate;
    if (!draft.name.trim()) throw new Error('Template name is required.');
    const created = await api.owner.templates.create({
      name: draft.name.trim(),
      description: draft.description.trim(),
      permissionCodes: draft.permissionCodes,
    });
    await patchCaches((list) => [...list, created].sort(byName));
    permissionDrafts.clearNew();
    return `Template "${created.name}" created successfully.`;
  }, 'Failed to create the template.'), [run, patchCaches]);

  const deleteTemplate = useCallback((template) => run(async () => {
    await api.owner.templates.delete(template.id);
    await patchCaches((list) => list.filter((t) => t.id !== template.id));
    permissionDrafts.discard([template.id]);
    return `Template "${template.name}" deleted successfully.`;
  }, 'Failed to delete template.'), [run, patchCaches]);

  return {
    allPermissions, templates, savedById, drafts, newTemplate,
    newTemplateDirty: isNewTemplateDirty(newTemplate),
    pendingIds, pendingCount, outdatedIds,
    isLoading, isFetching, loadError, refetch, saving,
    error, setError, feedback, setFeedback,
    isTemplateLocked,
    save, createTemplate, deleteTemplate,
    discardAll: () => {
      setError(null);
      permissionDrafts.discard(Object.keys(permissionDrafts.get().drafts));
    },
    keepMyChanges: () => {
      setError(null);
      permissionDrafts.rebase(savedTemplates);
    },
  };
}
