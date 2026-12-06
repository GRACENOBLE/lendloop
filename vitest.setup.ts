import '@testing-library/jest-dom'

// jsdom does not implement ResizeObserver. Radix UI's popper (tooltips, popovers,
// selects) calls it when its content opens, so provide a minimal no-op stub.
if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver
}
