import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry";

// Browser: Next.js runs this file before the app becomes interactive.
Sentry.init(sentryOptions());
