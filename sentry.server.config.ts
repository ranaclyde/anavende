import * as Sentry from "@sentry/nextjs";

import { dataCollection, scrubEvent } from "@/lib/sentry-scrub";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
  environment: process.env.NODE_ENV,
  tracesSampleRate: 0.1,
  dataCollection,
  beforeSend: scrubEvent,
  // El túnel del navegador (`tunnel` en `instrumentation-client.ts`). Lo
  // contesta el SDK antes que la app, así que no pasa por `proxy.ts`.
  integrations: [Sentry.serveTunnelIntegration({ path: "/monitoring" })],
});
