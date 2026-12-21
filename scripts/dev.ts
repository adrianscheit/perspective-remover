import { serve } from "bun";
import { securityResponseHeaders } from "./security-headers";

const HOSTNAME = Bun.env.HOST ?? "localhost";
const PORT = Number(Bun.env.PORT ?? 4173);

interface StaticFileEntry {
  readonly path: string;
  readonly contentType: string;
}

const STATIC_FILES: Record<string, StaticFileEntry> = {
  "/": { path: "index.html", contentType: "text/html; charset=utf-8" },
  "/index.html": { path: "index.html", contentType: "text/html; charset=utf-8" },
  "/styles.css": { path: "styles.css", contentType: "text/css; charset=utf-8" },
  "/favicon.svg": { path: "favicon.svg", contentType: "image/svg+xml" },
};

async function serveAppScript(headers: Record<string, string>): Promise<Response> {
  const result = await Bun.build({
    entrypoints: ["src/index.ts"],
    target: "browser",
    sourcemap: "inline",
  });
  const output = result.outputs[0];
  if (!output) return new Response("Build failed", { status: 500, headers });
  return new Response(output, { headers: { ...headers, "content-type": "text/javascript; charset=utf-8" } });
}

const server = serve({
  hostname: HOSTNAME,
  port: PORT,
  async fetch(request) {
    const headers = securityResponseHeaders(request);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405, headers });
    }
    const url = new URL(request.url);
    if (url.pathname === "/app.js") return serveAppScript(headers);
    const fileInfo = STATIC_FILES[url.pathname];
    if (fileInfo) {
      const file = Bun.file(fileInfo.path);
      if (await file.exists()) {
        return new Response(file, { headers: { ...headers, "content-type": fileInfo.contentType } });
      }
    }
    return new Response("Not found", { status: 404, headers });
  },
});

console.log(`Perspective Remover: http://localhost:${server.port}`);
