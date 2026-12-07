import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock @sentry/nextjs so tests don't try to connect
const sentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureRequestError: vi.fn(),
}));
vi.mock("@sentry/nextjs", () => sentry);

const DSN = "https://key@o1.ingest.us.sentry.io/2";

beforeEach(() => {
  vi.resetModules();
  sentry.init.mockClear();
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sentryOptions", () => {
  it("reads the DSN from NEXT_PUBLIC_SENTRY_DSN", async () => {
    const { sentryOptions } = await import("@/lib/sentry");
    expect(sentryOptions().dsn).toBe(DSN);
  });

  it("leaves the DSN unset when the variable is absent, so Sentry stays off", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", undefined);
    const { sentryOptions } = await import("@/lib/sentry");
    expect(sentryOptions().dsn).toBeUndefined();
  });

  it("keeps personal data out of events", async () => {
    const { sentryOptions } = await import("@/lib/sentry");
    const { dataCollection } = sentryOptions();
    expect(dataCollection).toMatchObject({
      userInfo: false,
      cookies: false,
      httpBodies: [],
      databaseQueryData: false,
      genAI: { inputs: false, outputs: false },
    });
  });

  it("does not turn on tracing", async () => {
    const { sentryOptions } = await import("@/lib/sentry");
    expect(sentryOptions()).not.toHaveProperty("tracesSampleRate");
  });
});

describe.each([
  ["browser", "../instrumentation-client"],
  ["Node.js", "../sentry.server.config"],
  ["edge", "../sentry.edge.config"],
])("%s Sentry config", (_runtime, path) => {
  it("initializes Sentry with the shared options", async () => {
    await import(path);
    expect(sentry.init).toHaveBeenCalledTimes(1);
    expect(sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({ dsn: DSN, dataCollection: expect.any(Object) }),
    );
  });
});

describe("instrumentation register", () => {
  it.each(["nodejs", "edge"])("initializes Sentry once in the %s runtime", async (runtime) => {
    vi.stubEnv("NEXT_RUNTIME", runtime);
    const { register } = await import("../instrumentation");
    await register();
    expect(sentry.init).toHaveBeenCalledTimes(1);
  });

  it("does nothing outside the Node.js and edge runtimes", async () => {
    vi.stubEnv("NEXT_RUNTIME", undefined);
    const { register } = await import("../instrumentation");
    await register();
    expect(sentry.init).not.toHaveBeenCalled();
  });

  it("reports server request errors to Sentry", async () => {
    const { onRequestError } = await import("../instrumentation");
    expect(onRequestError).toBe(sentry.captureRequestError);
  });
});
