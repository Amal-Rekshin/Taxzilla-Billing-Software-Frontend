// @vitest-environment jsdom
// Regression: releasing the mouse before React applied the last mousemove update crashed the table
// ("Cannot read properties of null (reading 'colKey')" in GSTR-1 and every other resizable report).
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { useTableResize } from '../hooks/useTableResize';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;
let hook;

function Probe() {
  hook = useTableResize({ name: 100 });
  return (
    <table>
      <thead>
        <tr>
          <th>
            <span data-testid="handle" onMouseDown={(e) => hook.handleResizeStart('name', e)}>|</span>
          </th>
        </tr>
      </thead>
    </table>
  );
}

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  root = null;
});

describe('useTableResize', () => {
  it('keeps the dragged width when mouseup arrives before the pending update renders', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root.render(<Probe />));

    const handle = container.querySelector('[data-testid="handle"]');
    await act(async () => {
      handle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 0 }));
      // Same act batch. React computes the first update eagerly, but the second stays queued until render, after
      // mouseup has cleared the resize state.
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 20 }));
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 50 }));
      window.dispatchEvent(new MouseEvent('mouseup', { clientX: 50 }));
    });

    expect(hook.colWidths.name).toBe(150);
    expect(document.body.style.cursor).toBe('');
  });
});
