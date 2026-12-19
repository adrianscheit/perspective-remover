import { describe, expect, test } from "bun:test";
import {
  contentSecurityPolicy,
  PERMISSIONS_POLICY,
  requestUsesHttps,
  securityHeaders,
  securityResponseHeaders,
} from "../scripts/security-headers";

describe("contentSecurityPolicy", () => {
  test("denies everything by default", () => {
    expect(contentSecurityPolicy()).toStartWith("default-src 'none'");
  });

  test("allows only same-origin scripts and styles", () => {
    const csp = contentSecurityPolicy();
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self'");
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).not.toContain("unsafe-eval");
  });

  test("allows blob and data images by default", () => {
    expect(contentSecurityPolicy()).toContain("img-src 'self' blob: data:");
  });

  test("drops data images when disabled", () => {
    const csp = contentSecurityPolicy({ allowDataImages: false });
    expect(csp).toContain("img-src 'self' blob:");
    expect(csp).not.toContain("data:");
  });

  test("blocks network, media, frames, workers and forms", () => {
    const csp = contentSecurityPolicy();
    for (const directive of [
      "connect-src 'none'",
      "media-src 'none'",
      "font-src 'none'",
      "object-src 'none'",
      "frame-src 'none'",
      "worker-src 'none'",
      "child-src 'none'",
      "manifest-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
    ]) {
      expect(csp).toContain(directive);
    }
  });
});

describe("PERMISSIONS_POLICY", () => {
  test("disables media capture and playback features", () => {
    for (const feature of ["camera=()", "microphone=()", "autoplay=()", "encrypted-media=()", "speaker-selection=()"]) {
      expect(PERMISSIONS_POLICY).toContain(feature);
    }
  });

  test("disables sensors, location and other unused features", () => {
    for (const feature of [
      "geolocation=()",
      "accelerometer=()",
      "gyroscope=()",
      "magnetometer=()",
      "bluetooth=()",
      "usb=()",
      "payment=()",
      "fullscreen=()",
      "display-capture=()",
    ]) {
      expect(PERMISSIONS_POLICY).toContain(feature);
    }
  });
});

describe("securityHeaders", () => {
  test("includes all baseline hardening headers", () => {
    const headers = securityHeaders();
    expect(headers["content-security-policy"]).toBe(contentSecurityPolicy());
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["permissions-policy"]).toBe(PERMISSIONS_POLICY);
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(headers["cross-origin-embedder-policy"]).toBe("require-corp");
    expect(headers["cross-origin-resource-policy"]).toBe("same-origin");
    expect(headers["x-permitted-cross-domain-policies"]).toBe("none");
    expect(headers["x-dns-prefetch-control"]).toBe("off");
    expect(headers["x-xss-protection"]).toBe("0");
  });

  test("omits HSTS unless served over HTTPS", () => {
    expect(securityHeaders()["strict-transport-security"]).toBeUndefined();
    expect(securityHeaders({ https: false })["strict-transport-security"]).toBeUndefined();
  });

  test("adds HSTS when served over HTTPS", () => {
    expect(securityHeaders({ https: true })["strict-transport-security"]).toBe(
      "max-age=63072000; includeSubDomains; preload",
    );
  });
});

describe("requestUsesHttps", () => {
  test("detects HTTPS from the request URL", () => {
    expect(requestUsesHttps(new Request("https://example.com/"))).toBe(true);
    expect(requestUsesHttps(new Request("http://localhost:4173/"))).toBe(false);
  });

  test("detects HTTPS from the x-forwarded-proto header", () => {
    const request = new Request("http://localhost:4173/", { headers: { "x-forwarded-proto": "https" } });
    expect(requestUsesHttps(request)).toBe(true);
  });
});

describe("securityResponseHeaders", () => {
  test("does not send HSTS over plain HTTP", () => {
    const headers = securityResponseHeaders(new Request("http://localhost:4173/"));
    expect(headers["strict-transport-security"]).toBeUndefined();
    expect(headers["x-frame-options"]).toBe("DENY");
  });

  test("sends HSTS over HTTPS", () => {
    const headers = securityResponseHeaders(new Request("https://example.com/"));
    expect(headers["strict-transport-security"]).toContain("max-age=");
  });
});
