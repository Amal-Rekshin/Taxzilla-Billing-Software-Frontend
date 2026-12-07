import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useVisibleInterval from '../hooks/useVisibleInterval';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let hidden = false;

function Probe({ cb, delay }) {
  useVisibleInterval(cb, delay);
  return null;
}

/** Mounts the hook; returns helpers to re-render it with another callback and to unmount it. */
function mount(cb, delay = 30_000) {
  const root = createRoot(document.createElement('div'));
  const render = (next) => act(() => root.render(<Probe cb={next} delay={delay} />));
  render(cb);
  return { rerender: render, unmount: () => act(() => root.unmount()) };
}

function setHidden(value) {
  hidden = value;
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('useVisibleInterval', () => {
  beforeEach(() => {
    hidden = false;
    vi.useFakeTimers();
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('repeats while visible and stops on unmount', () => {
    const fn = vi.fn();
    const { unmount } = mount(fn);
    vi.advanceTimersByTime(90_000);
    expect(fn).toHaveBeenCalledTimes(3);
    unmount();
    vi.advanceTimersByTime(90_000);
    setHidden(false);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('makes no calls while hidden and catches up once when visible again', () => {
    const fn = vi.fn();
    mount(fn);
    setHidden(true);
    vi.advanceTimersByTime(300_000);
    expect(fn).not.toHaveBeenCalled();
    setHidden(false);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('does not call again on a quick tab switch, and uses the latest callback', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = mount(first);
    setHidden(true);
    vi.advanceTimersByTime(5_000);
    setHidden(false);
    expect(first).not.toHaveBeenCalled();
    rerender(second);
    vi.advanceTimersByTime(30_000);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('does nothing without a delay', () => {
    const fn = vi.fn();
    mount(fn, null);
    vi.advanceTimersByTime(300_000);
    expect(fn).not.toHaveBeenCalled();
  });
});
