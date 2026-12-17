// Serves the built site (`out`) on this computer the way Vercel does: /learn is learn.html, and unknown addresses get the
// 404 page. For trying a build and for the E2E tests: `npm run build`, then `npm start` (`PORT=3001 npm start`).
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createGzip } from "node:zlib";

const root = fileURLToPath(new URL("../out", import.meta.url));
const port = Number(process.env.PORT ?? 3000);

const TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
};

const isFile = async (path) => (await stat(path).catch(() => null))?.isFile() ?? false;

async function find(pathname) {
  const path = join(root, normalize(pathname)); // `normalize` resolves any "..", so nothing outside `out` is served
  const options = pathname.endsWith("/") ? [join(path, "index.html")] : [path, `${path}.html`];
  for (const option of options) if (await isFile(option)) return option;
  return null;
}

createServer(async (request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }
  const found = await find(pathname);
  const file = found ?? join(root, "404.html");
  const type = pathname.startsWith("/.well-known/") ? TYPES[".json"] : (TYPES[extname(file)] ?? "application/octet-stream");
  const zips = /text|json|xml/.test(type) && /\bgzip\b/.test(request.headers["accept-encoding"] ?? "");
  response.writeHead(found ? 200 : 404, {
    "Content-Type": type,
    ...(zips && { "Content-Encoding": "gzip" }),
    "Cache-Control": pathname.startsWith("/_next/static/") ? "public, max-age=31536000, immutable" : "no-cache",
  });
  if (request.method === "HEAD") return response.end();
  const content = createReadStream(file).on("error", () => response.destroy());
  (zips ? content.pipe(createGzip()) : content).pipe(response);
})
  .on("error", (error) => {
    console.error(error.message);
    process.exit(1);
  })
  .listen(port, () => console.log(`The built site is at http://localhost:${port}`));
