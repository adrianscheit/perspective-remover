import { serve } from "bun";

const server = serve({
  port: Number(Bun.env.PORT ?? 4173),
  async fetch(request) {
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
      if (output) return new Response(output, { headers: { "content-type": "text/javascript" } });
      return new Response("Build failed", { status: 500 });
    }

    const file = Bun.file(`.${path}`);
    if (await file.exists()) return new Response(file);
    return new Response("Not found", { status: 404 });
  },
});

console.log(`Perspective Remover: http://localhost:${server.port}`);
