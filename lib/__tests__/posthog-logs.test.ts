import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const otel = vi.hoisted(() => ({
  emit: vi.fn(),
  forceFlush: vi.fn(),
  exporterConfig: vi.fn(),
  providerConfig: vi.fn(),
}))

vi.mock('@opentelemetry/exporter-logs-otlp-http', () => ({
  OTLPLogExporter: class {
    constructor(config: unknown) {
      otel.exporterConfig(config)
    }
  },
}))
vi.mock('@opentelemetry/sdk-logs', () => ({
  BatchLogRecordProcessor: class {},
  LoggerProvider: class {
    constructor(config: unknown) {
      otel.providerConfig(config)
    }
    getLogger() {
      return { emit: otel.emit }
    }
    forceFlush() {
      return otel.forceFlush()
    }
  },
}))

const loadLogs = () => import('../posthog-logs')

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  otel.forceFlush.mockResolvedValue(undefined)
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN', 'phc_test')
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_HOST', 'https://us.i.posthog.com/')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('posthog-logs, configured', () => {
  it("exports to PostHog's OTLP logs endpoint with the project token", async () => {
    await loadLogs()
    expect(otel.exporterConfig).toHaveBeenCalledWith({
      url: 'https://us.i.posthog.com/i/v1/logs',
      headers: { Authorization: 'Bearer phc_test', 'Content-Type': 'application/json' },
    })
  })

  it('records a completed tRPC request with its method and status only', async () => {
    const { logTrpcRequestCompleted } = await loadLogs()
    logTrpcRequestCompleted('POST', 200)
    expect(otel.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        body: 'tRPC request completed',
        attributes: { event: 'trpc_request_completed', method: 'POST', status_code: 200 },
      }),
    )
  })

  it('records that the exporter started', async () => {
    const { logPostHogLoggerInitialized } = await loadLogs()
    logPostHogLoggerInitialized()
    expect(otel.emit).toHaveBeenCalledWith(
      expect.objectContaining({ attributes: { event: 'posthog_log_exporter_initialized' } }),
    )
  })

  it('flushes pending logs', async () => {
    const { flushPostHogLogs } = await loadLogs()
    await flushPostHogLogs()
    expect(otel.forceFlush).toHaveBeenCalledTimes(1)
  })

  it('gives up on a slow flush after two seconds instead of holding the request', async () => {
    vi.useFakeTimers()
    otel.forceFlush.mockReturnValue(new Promise(() => {}))
    const { flushPostHogLogs } = await loadLogs()
    const flushed = flushPostHogLogs()
    await vi.advanceTimersByTimeAsync(2_000)
    await expect(flushed).resolves.toBeUndefined()
  })

  it('swallows a failed flush', async () => {
    otel.forceFlush.mockRejectedValue(new Error('network down'))
    const { flushPostHogLogs } = await loadLogs()
    await expect(flushPostHogLogs()).resolves.toBeUndefined()
  })
})

describe.each([
  ['NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN', 'NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN'],
  ['NEXT_PUBLIC_POSTHOG_HOST', 'NEXT_PUBLIC_POSTHOG_HOST'],
])('posthog-logs without %s', (variable) => {
  it('sends nothing and does not throw', async () => {
    vi.stubEnv(variable, '')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { flushPostHogLogs, logTrpcRequestCompleted } = await loadLogs()
    logTrpcRequestCompleted('GET', 200)
    await flushPostHogLogs()
    expect(otel.providerConfig).not.toHaveBeenCalled()
    expect(otel.emit).not.toHaveBeenCalled()
    expect(otel.forceFlush).not.toHaveBeenCalled()
  })

  it(`warns once that ${variable} is missing`, async () => {
    vi.stubEnv(variable, '')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await loadLogs()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain(variable)
  })
})
