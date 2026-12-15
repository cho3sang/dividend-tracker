import { vi } from "vitest";

// Node 25 exposes its own incomplete storage shim. Always use the test DOM's store.
if (globalThis.jsdom) vi.stubGlobal("localStorage", globalThis.jsdom.window.localStorage);
