"use client";

import * as Sentry from "@sentry/browser";
import { PRIVACY_DATA_COLLECTION, scrubUrl } from "./error-tracking";

let initialized = false;

export function initBrowserErrorTracking(dsn: string, release: string) {
  if (initialized || !dsn) return;
  Sentry.init({
    dsn,
    tunnel: "/api/error-report",
    release,
    dataCollection: PRIVACY_DATA_COLLECTION,
    tracesSampleRate: 0,
    beforeSend(event) {
      delete event.user;
      if (event.request) {
        delete event.request.cookies;
        delete event.request.data;
        if (event.request.url) {
          event.request.url = scrubUrl(event.request.url);
        }
      }
      if (event.breadcrumbs) {
        event.breadcrumbs = event.breadcrumbs.map((b) => {
          if (!b.data || typeof b.data !== "object") return b;
          const next = { ...b.data };
          if (typeof next.url === "string") next.url = scrubUrl(next.url);
          if (typeof next.from === "string") next.from = scrubUrl(next.from);
          if (typeof next.to === "string") next.to = scrubUrl(next.to);
          return { ...b, data: next };
        });
      }
      return event;
    },
  });
  initialized = true;
}

export function captureBrowserError(err: unknown) {
  if (!initialized) return;
  Sentry.captureException(err);
}
