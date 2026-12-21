export interface SecurityHeaderOptions {
  readonly https?: boolean;
  readonly allowDataImages?: boolean;
}

const DISABLED_PERMISSIONS_POLICY_FEATURES = [
  "accelerometer",
  "ambient-light-sensor",
  "autoplay",
  "battery",
  "bluetooth",
  "browsing-topics",
  "camera",
  "clipboard-read",
  "clipboard-write",
  "display-capture",
  "document-domain",
  "encrypted-media",
  "fullscreen",
  "gamepad",
  "geolocation",
  "gyroscope",
  "hid",
  "idle-detection",
  "interest-cohort",
  "local-fonts",
  "magnetometer",
  "microphone",
  "midi",
  "payment",
  "picture-in-picture",
  "publickey-credentials-get",
  "screen-wake-lock",
  "serial",
  "speaker-selection",
  "storage-access",
  "usb",
  "window-management",
  "xr-spatial-tracking",
] as const;

export const PERMISSIONS_POLICY = DISABLED_PERMISSIONS_POLICY_FEATURES.map((feature) => `${feature}=()`).join(", ");

function imageSourceList(options: SecurityHeaderOptions): string {
  return options.allowDataImages === true ? "'self' blob: data:" : "'self' blob:";
}

function baseDirectives(options: SecurityHeaderOptions): string[] {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    `img-src ${imageSourceList(options)}`,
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
  ];
}

/**
 * Policy used by the <meta> tag in index.html. `frame-ancestors` only works as a
 * response header, so it is omitted here to keep the meta policy identical to
 * the header policy minus that directive.
 */
export function metaContentSecurityPolicy(options: SecurityHeaderOptions = {}): string {
  return baseDirectives(options).join("; ");
}

export function contentSecurityPolicy(options: SecurityHeaderOptions = {}): string {
  return [...baseDirectives(options), "frame-ancestors 'none'"].join("; ");
}

export function securityHeaders(options: SecurityHeaderOptions = {}): Record<string, string> {
  const headers: Record<string, string> = {
    "content-security-policy": contentSecurityPolicy(options),
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "permissions-policy": PERMISSIONS_POLICY,
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-embedder-policy": "require-corp",
    "cross-origin-resource-policy": "same-origin",
    "x-permitted-cross-domain-policies": "none",
    "x-dns-prefetch-control": "off",
    "x-xss-protection": "0",
  };
  if (options.https) {
    headers["strict-transport-security"] = "max-age=63072000; includeSubDomains; preload";
  }
  return headers;
}

export function requestUsesHttps(request: Request): boolean {
  return new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
}

export function securityResponseHeaders(request: Request): Record<string, string> {
  return securityHeaders({ https: requestUsesHttps(request) });
}
