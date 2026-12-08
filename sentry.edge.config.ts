import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry";

// Edge runtime, loaded by `register` in instrumentation.ts.
Sentry.init(sentryOptions());
