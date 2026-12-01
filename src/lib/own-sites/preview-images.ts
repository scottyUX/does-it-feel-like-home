import { readFile } from "node:fs/promises";
import path from "node:path";

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#f1f1f1"/><path d="M265 145h110v70H265z" fill="none" stroke="#b7b7b7" stroke-width="4"/><circle cx="300" cy="166" r="7" fill="#b7b7b7"/><path d="m270 205 25-25 17 16 18-19 40 28" fill="none" stroke="#b7b7b7" stroke-width="4"/><text x="320" y="250" text-anchor="middle" font-family="Arial,sans-serif" font-size="17" fill="#777">Image unavailable in preview</text></svg>';
export const placeholderBytes = Buffer.from(svg);
const placeholder = `data:image/svg+xml;base64,${placeholderBytes.toString("base64")}`;
const imageHosts = new Set(["images.unsplash.com", "picsum.photos", "randomuser.me", "via.placeholder.com"]);
type Entry = { url: string; file: string; type: string };

async function cachedImages(): Promise<Map<string, string>> {
  const root = path.join(process.cwd(), "arena-data/own-preview-assets");
  const entries = await readFile(path.join(root, "manifest.json"), "utf8").then((data) => JSON.parse(data) as Entry[]).catch(() => [] as Entry[]);
  const pairs = await Promise.all(entries.filter((entry) => /^[a-f0-9]{64}$/.test(entry.file) && ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(entry.type)).map(async (entry) => {
    const body = await readFile(path.join(root, entry.file)).catch(() => null);
    return body ? [entry.url, `data:${entry.type};base64,${body.toString("base64")}`] as const : null;
  }));
  const result = new Map<string, string>();
  for (const pair of pairs) if (pair) result.set(pair[0], pair[1]);
  return result;
}

export async function preparePreviewText(content: string, isHtml: boolean): Promise<string> {
  const cached = await cachedImages();
  const replaceUrl = (raw: string) => {
    const normalized = raw.replaceAll("&amp;", "&");
    try {
      const url = new URL(normalized);
      if (imageHosts.has(url.hostname) || (url.hostname === "example.com" && /\.(?:png|jpe?g|gif|webp|svg)(?:[?#]|$)/i.test(url.pathname + url.search))) return cached.get(normalized) ?? placeholder;
    } catch { return raw; }
    return raw;
  };
  let output = content.replace(/https?:\/\/[^\s"'<>\)]+/g, replaceUrl);
  if (isHtml) {
    const script = `<script>document.addEventListener('error',function(e){var i=e.target;if(i&&i.tagName==='IMG'&&!i.dataset.previewMissing){i.dataset.previewMissing='true';i.removeAttribute('srcset');i.src=${JSON.stringify(placeholder)};}},true);</script>`;
    output = /<head\b[^>]*>/i.test(output) ? output.replace(/<head\b[^>]*>/i, (match) => match + script) : script + output;
  }
  return output;
}
