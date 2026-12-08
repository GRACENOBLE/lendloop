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
    const { before_send } = posthog.init.mock.calls[0][1] as {
      before_send: (event: { event: string; properties: Record<string, unknown> }) => unknown;
    };
    // before_send runs on each event as it is sent, so posthog.reset() (sign-out, account switch) can't clear it.
    expect(before_send({ event: "$pageview", properties: { $current_url: "/tools" } })).toEqual({
      event: "$pageview",
      properties: { $current_url: "/tools", $geoip_disable: true },
    });
  });

  it("stays off without a token", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await import("../instrumentation-client");
    expect(posthog.init).not.toHaveBeenCalled();
  });
});
