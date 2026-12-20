import { serve } from "bun";
import { resolve, sep } from "node:path";
import { securityResponseHeaders } from "./security-headers";

const HOSTNAME = Bun.env.HOST ?? "localhost";
const PORT = Number(Bun.env.PORT ?? 4173);
const DIST_ROOT = resolve("dist");

const CONTENT_TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  map: "application/json",
  svg: "image/svg+xml",
};

const server = serve({
  hostname: HOSTNAME,
  port: PORT,
  async fetch(request) {
    const headers = securityResponseHeaders(request);
    const url = new URL(request.url);
    const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
    const filePath = resolve(DIST_ROOT, `.${pathname}`);
    if (!filePath.startsWith(`${DIST_ROOT}${sep}`)) {
      return new Response("Not found", { status: 404, headers });
    }
    const extension = filePath.split(".").pop()?.toLowerCase() ?? "";
    const contentType = CONTENT_TYPES[extension];
    if (!contentType) return new Response("Not found", { status: 404, headers });
    const file = Bun.file(filePath);
    if (!(await file.exists())) return new Response("Not found", { status: 404, headers });
    return new Response(file, { headers: { ...headers, "content-type": contentType } });
  },
});

console.log(`Serving dist/: http://localhost:${server.port}`);
