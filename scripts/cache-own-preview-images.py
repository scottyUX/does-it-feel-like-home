"""Cache existing public image URLs for isolated previews without changing study files."""
import concurrent.futures
import hashlib
import html
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'arena-data/own-preview-assets'
HOSTS = {'images.unsplash.com', 'picsum.photos', 'randomuser.me'}
MAX_BYTES = 2_000_000


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        url = urllib.parse.urlparse(newurl)
        if url.scheme != 'https' or url.hostname not in HOSTS or url.username or url.password or url.port not in (None, 443):
            raise urllib.error.HTTPError(newurl, code, 'Disallowed redirect', headers, fp)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def cache(url):
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != 'https' or parsed.hostname not in HOSTS or parsed.username or parsed.password or parsed.port not in (None, 443):
        return None
    try:
        opener = urllib.request.build_opener(SafeRedirect())
        request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Accept': 'image/*'})
        with opener.open(request, timeout=12) as response:
            content_type = response.headers.get_content_type().lower()
            if content_type not in {'image/jpeg', 'image/png', 'image/webp', 'image/gif'}:
                return None
            body = response.read(MAX_BYTES + 1)
            if not body or len(body) > MAX_BYTES:
                return None
        digest = hashlib.sha256(url.encode()).hexdigest()
        (OUT / digest).write_bytes(body)
        return {'url': url, 'file': digest, 'type': content_type}
    except (OSError, ValueError, urllib.error.URLError):
        return None


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    records = json.loads((ROOT / 'data/own-sites-index.json').read_text())
    urls = set()
    for row in records:
        for file in (ROOT / row['path']).rglob('*'):
            if file.suffix.lower() not in {'.html', '.css', '.js'} or not file.is_file():
                continue
            text = file.read_text(encoding='utf8', errors='replace')
            for raw in re.findall(r'https?://[^\s\"\'<>\)]+', text):
                url = html.unescape(raw)
                try:
                    if urllib.parse.urlparse(url).hostname in HOSTS:
                        urls.add(url)
                except ValueError:
                    continue
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        results = list(pool.map(cache, sorted(urls)))
    entries = [x for x in results if x]
    (OUT / 'manifest.json').write_text(json.dumps(entries, indent=2), encoding='utf8')
    print(f'Cached {len(entries)} of {len(urls)} public image URLs; unavailable images use placeholders.')


if __name__ == '__main__':
    main()
