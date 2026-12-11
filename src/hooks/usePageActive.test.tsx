import { act, renderHook } from '@testing-library/react';
import { IDLE_TIMEOUT_MS, usePageActive } from './usePageActive';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('stays active while visible and pauses after five minutes without input', () => {
  const { result } = renderHook(() => usePageActive());

  expect(result.current).toBe(true);
  act(() => { jest.advanceTimersByTime(IDLE_TIMEOUT_MS - 1); });
  expect(result.current).toBe(true);
  act(() => { jest.advanceTimersByTime(1); });
  expect(result.current).toBe(false);
});

test('resumes polling on user input and restarts the idle window', () => {
  const { result } = renderHook(() => usePageActive());

  act(() => { jest.advanceTimersByTime(IDLE_TIMEOUT_MS - 60_000); });
  expect(result.current).toBe(true);

  act(() => { window.dispatchEvent(new Event('keydown')); });
  act(() => { jest.advanceTimersByTime(IDLE_TIMEOUT_MS - 1); });
  expect(result.current).toBe(true);

  act(() => { jest.advanceTimersByTime(1); });
  expect(result.current).toBe(false);

  act(() => { window.dispatchEvent(new Event('mousemove')); });
  expect(result.current).toBe(true);
});

test('pauses in a hidden tab and resumes when visible', () => {
  const visibility = jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  try {
    const { result } = renderHook(() => usePageActive());
    expect(result.current).toBe(false);

    visibility.mockReturnValue('visible');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(result.current).toBe(true);

    visibility.mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(result.current).toBe(false);
  } finally {
    visibility.mockRestore();
  }
});

test('resumes on a scroll inside the page', () => {
  const { result } = renderHook(() => usePageActive());

  act(() => { jest.advanceTimersByTime(IDLE_TIMEOUT_MS); });
  expect(result.current).toBe(false);

  act(() => { document.dispatchEvent(new Event('scroll')); });
  expect(result.current).toBe(true);
});
