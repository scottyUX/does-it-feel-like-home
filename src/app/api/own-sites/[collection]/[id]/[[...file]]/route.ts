import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { placeholderBytes, preparePreviewText } from "@/lib/own-sites/preview-images";

const types: Record<string, string> = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2", ".ico": "image/x-icon" };

export async function GET(request: Request, context: { params: Promise<{ collection: string; id: string; file?: string[] }> }) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const { collection, id, file = [] } = await context.params;
  if (!["study", "new-labs-round1", "new-labs-round2"].includes(collection) || !/^[a-zA-Z0-9._-]+$/.test(id) || id.startsWith(".") || file.some((part) => !/^[a-zA-Z0-9._-]+$/.test(part) || part.startsWith("."))) return new Response(null, { status: 404 });
  try {
    const index = JSON.parse(await readFile(path.join(process.cwd(), "data/own-sites-index.json"), "utf8")) as { collection: string; path: string }[];
    if (!index.some((entry) => entry.collection === collection && entry.path === `all-sites/${collection}/${id}`)) return new Response(null, { status: 404 });
    const root = await realpath(path.join(process.cwd(), "all-sites", collection, id));
    const requested = path.resolve(root, ...(file.length ? file : ["index.html"]));
    if (!requested.startsWith(root + path.sep)) return new Response(null, { status: 404 });
    let target: string;
    try { target = await realpath(requested); } catch {
      if (/\.(?:png|jpe?g|webp|gif|svg|ico)$/i.test(requested)) return new Response(new Uint8Array(placeholderBytes), { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
      return new Response(null, { status: 404 });
    }
    if (!target.startsWith(root + path.sep)) return new Response(null, { status: 404 });
    if ((await stat(target)).isDirectory()) target = await realpath(path.join(target, "index.html"));
    if (!target.startsWith(root + path.sep)) return new Response(null, { status: 404 });
    const type = types[path.extname(target).toLowerCase()];
    if (!type) return new Response(null, { status: 404 });
    const base = `${new URL(request.url).origin}/api/own-sites/${encodeURIComponent(collection)}/${encodeURIComponent(id)}/`;
    const content = await readFile(target);
    const extension = path.extname(target).toLowerCase();
    const payload = [".html", ".css", ".js"].includes(extension) ? await preparePreviewText(content.toString("utf8"), extension === ".html") : new Uint8Array(content);
    return new Response(payload, { headers: { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": `sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' ${base}; style-src 'unsafe-inline' ${base}; img-src data: blob: ${base}; font-src data: ${base}; media-src data: blob: ${base}; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'` } });
  } catch { return new Response(null, { status: 404 }); }
}
