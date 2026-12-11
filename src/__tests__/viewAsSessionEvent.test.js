import { afterEach, describe, expect, it } from 'vitest';
import { authStore } from '../services/api';

// The Super Admin layout reloads the active View-as session on 'taxzilla_view_as_changed' and stores its id again; when an
// unchanged id was announced again, the two fed each other in a loop of requests.
describe('authStore.setViewAsSessionId', () => {
  afterEach(() => sessionStorage.clear());

  it('announces only a change of the View-as session', () => {
    let events = 0;
    const onChange = () => { events++; };
    window.addEventListener('taxzilla_view_as_changed', onChange);
    try {
      authStore.setViewAsSessionId('s-1');
      authStore.setViewAsSessionId('s-1');
      authStore.setViewAsSessionId('s-1');
      expect(events).toBe(1);
      expect(authStore.getViewAsSessionId()).toBe('s-1');
      authStore.setViewAsSessionId('s-2');
      expect(events).toBe(2);
      authStore.setViewAsSessionId(null);
      authStore.setViewAsSessionId(null);
      expect(events).toBe(3);
      expect(authStore.getViewAsSessionId()).toBeNull();
    } finally {
      window.removeEventListener('taxzilla_view_as_changed', onChange);
    }
  });
});
