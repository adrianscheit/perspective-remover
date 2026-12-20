import { $ } from "bun";

await $`rm -rf dist`;
await $`mkdir -p dist`;

const result = await Bun.build({
  entrypoints: ["src/index.ts"],
  outdir: "dist",
  naming: "app.js",
  target: "browser",
  minify: true,
  sourcemap: "linked",
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

await Bun.write("dist/index.html", Bun.file("index.html"));
await Bun.write("dist/styles.css", Bun.file("styles.css"));
await Bun.write("dist/favicon.svg", Bun.file("favicon.svg"));
console.log("Built dist/index.html");
