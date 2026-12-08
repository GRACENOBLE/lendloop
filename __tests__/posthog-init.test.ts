import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const posthog = vi.hoisted(() => ({ init: vi.fn() }));
vi.mock("posthog-js", () => ({ default: posthog }));
vi.mock("@sentry/nextjs", () => ({ init: vi.fn() }));

beforeEach(() => {
  vi.resetModules();
  posthog.init.mockClear();
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://us.i.posthog.com");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("PostHog in instrumentation-client", () => {
  it("starts with the project token and host", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "phc_test");
    await import("../instrumentation-client");
    expect(posthog.init).toHaveBeenCalledWith(
      "phc_test",
      expect.objectContaining({ api_host: "https://us.i.posthog.com" }),
    );
  });

  it("leaves error reporting to Sentry", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "phc_test");
    await import("../instrumentation-client");
    expect(posthog.init.mock.calls[0][1]).toMatchObject({ capture_exceptions: false });
  });

  it("tells PostHog not to look up a location from the IP address, on every event", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "phc_test");
    await import("../instrumentation-client");
    const { loaded } = posthog.init.mock.calls[0][1] as { loaded: (instance: unknown) => void };
    const register = vi.fn();
    loaded({ register });
    expect(register).toHaveBeenCalledWith({ $geoip_disable: true });
  });

  it("stays off without a token", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await import("../instrumentation-client");
    expect(posthog.init).not.toHaveBeenCalled();
  });
});
