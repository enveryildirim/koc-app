import { describe, expect, it } from "vitest";
import { isNextNavigationError, parseDsn, rewriteEnvelopeDsn, scrubUrl, toClientDsn } from "./error-tracking";

describe("error-tracking helpers", () => {
  it("parseDsn parses standard, port, and prefixed DSNs", () => {
    expect(parseDsn(undefined)).toBeNull();
    expect(parseDsn("")).toBeNull();
    expect(parseDsn("not-a-url")).toBeNull();
    expect(parseDsn("https://example.com/1")).toBeNull();
    expect(parseDsn("ftp://key@example.com/1")).toBeNull();

    expect(parseDsn("http://abc123@derstakip-bugsink:8000/1")).toEqual({
      dsn: "http://abc123@derstakip-bugsink:8000/1",
      publicKey: "abc123",
      projectId: "1",
      envelopeUrl: "http://derstakip-bugsink:8000/api/1/envelope/",
    });

    expect(parseDsn("https://pub@errors.example.com/sentry/42")).toEqual({
      dsn: "https://pub@errors.example.com/sentry/42",
      publicKey: "pub",
      projectId: "42",
      envelopeUrl: "https://errors.example.com/sentry/api/42/envelope/",
    });
  });

  it("toClientDsn masks internal hostnames", () => {
    expect(toClientDsn("")).toBeNull();
    expect(toClientDsn("http://abc123@derstakip-bugsink:8000/1")).toBe("https://abc123@bugsink.local/1");
  });

  it("scrubUrl strips query/hash and redacts token segments", () => {
    expect(scrubUrl("https://app.example.com/veli/secret-token-123?tab=1#top")).toBe(
      "https://app.example.com/veli/[redacted]",
    );
    expect(scrubUrl("/o/my-staff-token")).toBe("/o/[redacted]");
    expect(scrubUrl("/cozum/abc?x=1")).toBe("/cozum/[redacted]");
    expect(scrubUrl("/davet/xyz")).toBe("/davet/[redacted]");
    expect(scrubUrl("/sifre/rst")).toBe("/sifre/[redacted]");
    expect(scrubUrl("/kurum/ogrenciler?q=ali")).toBe("/kurum/ogrenciler");
  });

  it("isNextNavigationError detects Next.js control flow errors", () => {
    expect(isNextNavigationError({ digest: "NEXT_REDIRECT;replace;/giris;307;" })).toBe(true);
    expect(isNextNavigationError({ digest: "NEXT_NOT_FOUND" })).toBe(true);
    expect(isNextNavigationError({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" })).toBe(true);
    expect(isNextNavigationError(new Error("boom"))).toBe(false);
    expect(isNextNavigationError(null)).toBe(false);
  });

  it("rewriteEnvelopeDsn rewrites only header dsn and preserves body", () => {
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    const raw = enc.encode('{"event_id":"1","dsn":"https://pub@bugsink.local/1"}\n{"type":"event"}\n{"message":"hi"}');
    const out = rewriteEnvelopeDsn(raw, "http://pub@bugsink:8000/1");
    expect(out).not.toBeNull();
    const text = dec.decode(out ?? new Uint8Array());
    const [headerLine, ...rest] = text.split("\n");
    expect(JSON.parse(headerLine)).toEqual({ event_id: "1", dsn: "http://pub@bugsink:8000/1" });
    expect(rest.join("\n")).toBe('{"type":"event"}\n{"message":"hi"}');
    expect(rewriteEnvelopeDsn(enc.encode("not-json\n{}"), "http://pub@bugsink:8000/1")).toBeNull();
    expect(rewriteEnvelopeDsn(enc.encode("[]\n{}"), "http://pub@bugsink:8000/1")).toBeNull();
  });
});
