import * as Sentry from "@sentry/nextjs";

import "@/lib/zod-spanish";
import { dataCollection, scrubEvent } from "@/lib/sentry-scrub";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
  environment: process.env.NODE_ENV,
  tracesSampleRate: 0.1,
  // El reproductor de sesión grabaría la pantalla del comprador (§16).
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,
  dataCollection,
  beforeSend: scrubEvent,
  // Directo a `sentry.io` los eventos los frenan los bloqueadores. Lo sirve
  // `serveTunnelIntegration`, en `sentry.server.config.ts`.
  tunnel: { path: "/monitoring" },
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
