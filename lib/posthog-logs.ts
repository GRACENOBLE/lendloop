import { SeverityNumber } from '@opentelemetry/api-logs'
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http'
import { resourceFromAttributes } from '@opentelemetry/resources'
import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs'

const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim()
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim()

let hasWarnedMissingConfiguration = false
let loggerProvider: LoggerProvider | null = null

function warnMissingConfiguration(variable: string) {
  if (hasWarnedMissingConfiguration || process.env.NODE_ENV === 'production') return

  hasWarnedMissingConfiguration = true
  console.warn(
    `${variable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${variable} is configured`,
  )
}

if (!token) {
  warnMissingConfiguration('NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN')
} else if (!host) {
  warnMissingConfiguration('NEXT_PUBLIC_POSTHOG_HOST')
} else {
  loggerProvider = new LoggerProvider({
    resource: resourceFromAttributes({
      'service.name': 'lendloop',
      'deployment.environment': process.env.NODE_ENV ?? 'development',
    }),
    processors: [
      new BatchLogRecordProcessor({
        exporter: new OTLPLogExporter({
          url: `${host.replace(/\/+$/, '')}/i/v1/logs`,
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }),
      }),
    ],
  })
}

// This dedicated logger ensures only log lines introduced for PostHog leave the application.
const posthogLogger = loggerProvider?.getLogger('lendloop.posthog') ?? null

export function logPostHogLoggerInitialized() {
  posthogLogger?.emit({
    body: 'PostHog log exporter initialized',
    severityNumber: SeverityNumber.INFO,
    attributes: { event: 'posthog_log_exporter_initialized' },
  })
}

export function logTrpcRequestCompleted(method: string, statusCode: number) {
  posthogLogger?.emit({
    body: 'tRPC request completed',
    severityNumber: SeverityNumber.INFO,
    attributes: {
      event: 'trpc_request_completed',
      method,
      status_code: statusCode,
    },
  })
}

export async function flushPostHogLogs() {
  if (!loggerProvider) return

  await Promise.race([
    loggerProvider.forceFlush(),
    new Promise<void>((resolve) => setTimeout(resolve, 2_000)),
  ]).catch(() => {})
}
