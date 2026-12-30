import "server-only";
import * as Sentry from "@sentry/node";
import pkg from "../../package.json";
import { isNextNavigationError, parseDsn, PRIVACY_DATA_COLLECTION, scrubUrl } from "./error-tracking";

let initialized = false;

export function initServerErrorTracking(): boolean {
  if (initialized) return true;
  const parsed = parseDsn(process.env.SENTRY_DSN);
  if (!parsed) return false;
  Sentry.init({
    dsn: parsed.dsn,
    release: pkg.version,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV,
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
        if (event.request.headers) {
          const clean: Record<string, string> = {};
          for (const [k, v] of Object.entries(event.request.headers)) {
            const lower = k.toLowerCase();
            if (lower === "authorization" || lower === "cookie" || lower === "set-cookie") continue;
            clean[k] = v;
          }
          event.request.headers = clean;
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
  return true;
}

export function captureServerError(
  err: unknown,
  request: { path: string; method: string },
  context: { routerKind: string; routePath: string; routeType: string },
) {
  if (isNextNavigationError(err)) return;
  if (!initServerErrorTracking()) return;
  Sentry.captureException(err, {
    tags: {
      routerKind: context.routerKind,
      routeType: context.routeType,
      routePath: context.routePath,
    },
    extra: {
      method: request.method,
      path: scrubUrl(request.path),
    },
  });
}
