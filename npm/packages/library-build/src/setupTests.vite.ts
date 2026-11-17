import { afterAll, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';

declare global {
  interface Window {
    HN: Record<string, unknown>;
  }
}

window.HN = {
  Page: {},
  Rest: {
    TjenesterApiUrl: 'http://tjenester.helsenorge.utvikling',
  },
  User: {},
  Commands: {},
  PortalCommands: {},
};

const MatchMediaMock = vi.fn((query: string) => ({
  matches: query !== '(prefers-reduced-motion)',
  addListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
}));

vi.stubGlobal('matchMedia', MatchMediaMock);

const IntersectionObserverMock = vi.fn(
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
);

vi.stubGlobal('IntersectionObserver', IntersectionObserverMock);

const ResizeObserverMock = vi.fn(
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
);

vi.stubGlobal('ResizeObserver', ResizeObserverMock);

const MutationObserverMock = vi.fn(
  class {
    observe = vi.fn();
    disconnect = vi.fn();
  }
);

vi.stubGlobal('MutationObserver', MutationObserverMock);

window.HTMLElement.prototype.scrollIntoView = vi.fn();

// Hindrer at rAF-callbacks (f.eks. fra Redux Toolkit) kjører etter at jsdom er revet ned
const originalRequestAnimationFrame = window.requestAnimationFrame.bind(window);
const originalCancelAnimationFrame = window.cancelAnimationFrame.bind(window);
const pendingFrames = new Map<number, FrameRequestCallback>();
let isTornDown = false;

const runSafely = (callback: FrameRequestCallback): void => {
  try {
    callback(performance.now());
  } catch {
    // Miljøet kan være revet ned
  }
};

window.requestAnimationFrame = (callback: FrameRequestCallback): number => {
  if (isTornDown) {
    queueMicrotask(() => runSafely(callback));
    return 0;
  }

  const handle = originalRequestAnimationFrame(time => {
    pendingFrames.delete(handle);
    callback(time);
  });
  pendingFrames.set(handle, callback);

  return handle;
};

window.cancelAnimationFrame = (handle: number): void => {
  pendingFrames.delete(handle);
  originalCancelAnimationFrame(handle);
};

afterAll(() => {
  isTornDown = true;

  // Kjør ventende frames mens miljøet fortsatt finnes
  for (const [handle, callback] of pendingFrames) {
    originalCancelAnimationFrame(handle);
    runSafely(callback);
  }
  pendingFrames.clear();
});
