import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry";

// Node.js runtime, loaded by `register` in instrumentation.ts.
Sentry.init(sentryOptions());
