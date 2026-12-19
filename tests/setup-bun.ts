import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/en/simulator',
});

const windowPropertyNames = [
  'window',
  'document',
  'navigator',
  'HTMLElement',
  'HTMLButtonElement',
  'HTMLInputElement',
  'HTMLCanvasElement',
  'Element',
  'Node',
  'Event',
  'KeyboardEvent',
  'MouseEvent',
  'CustomEvent',
  'localStorage',
  'sessionStorage',
] as const;

for (const propertyName of windowPropertyNames) {
  Object.defineProperty(globalThis, propertyName, {
    configurable: true,
    value: dom.window[propertyName],
  });
}

// Preserve the DOM receiver without binding constructors or changing their identity.
for (const name of ['getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame'] as const) {
  Object.defineProperty(globalThis, name, {
    configurable: true,
    value: dom.window[name]?.bind(dom.window),
  });
}

const { afterEach } = await import('vitest');
const { cleanup } = await import('@testing-library/react');
await import('@testing-library/jest-dom/vitest');

afterEach(() => {
  cleanup();
});
