import { serveStatic } from "@hono/node-server/serve-static";
import type { Hono } from "hono";

export function serveWebApp(app: Hono, root: string) {
  app.use("/assets/*", serveStatic({ root, onFound: (_path, c) => c.header("Cache-Control", "public, max-age=31536000, immutable") }));
  // The browser checks sw.js for updates itself, so it must never be served from an old cache.
  for (const path of ["/sw.js", "/manifest.webmanifest", "/icons/*"]) {
    app.use(path, serveStatic({ root, onFound: (_path, c) => c.header("Cache-Control", "no-cache") }));
  }
  app.get("*", async (c, next) => {
    if (/^\/(api|auth|webhooks|assets)\//.test(c.req.path)) return next();
    c.header("Cache-Control", "no-cache");
    return serveStatic({ root, path: "index.html" })(c, next);
  });
}
