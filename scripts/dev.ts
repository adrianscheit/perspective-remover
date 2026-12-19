import { serve } from "bun";
import { securityResponseHeaders } from "./security-headers";

const server = serve({
  port: Number(Bun.env.PORT ?? 4173),
  async fetch(request) {
    const headers = securityResponseHeaders(request);
    const url = new URL(request.url);
    let path = url.pathname;
    if (path === "/") path = "/index.html";

    if (path === "/app.js") {
      const result = await Bun.build({
        entrypoints: ["src/index.ts"],
        target: "browser",
        sourcemap: "inline",
      });
      const output = result.outputs[0];
      if (output) return new Response(output, { headers: { ...headers, "content-type": "text/javascript" } });
      return new Response("Build failed", { status: 500, headers });
    }

    const file = Bun.file(`.${path}`);
    if (await file.exists()) {
      return new Response(file, { headers: { ...headers, "content-type": file.type || "application/octet-stream" } });
    }
    return new Response("Not found", { status: 404, headers });
  },
});

console.log(`Perspective Remover: http://localhost:${server.port}`);
