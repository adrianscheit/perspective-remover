import { serve } from "bun";

const server = serve({
  port: 4173,
  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname === "/" ? "/index.html" : url.pathname;
    const file = Bun.file(`dist${path}`);
    if (!(await file.exists())) return new Response("Not found", { status: 404 });

    const extension = path.split(".").pop()?.toLowerCase();
    const contentTypes: Record<string, string> = {
      html: "text/html; charset=utf-8",
      js: "text/javascript; charset=utf-8",
      css: "text/css; charset=utf-8",
      map: "application/json",
    };
    return new Response(file, {
      headers: { "content-type": extension ? (contentTypes[extension] ?? "application/octet-stream") : "application/octet-stream" },
    });
  },
});

console.log(`Serving dist/: http://localhost:${server.port}`);
