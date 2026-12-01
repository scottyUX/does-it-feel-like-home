"""Compute exploratory first-screen screenshot similarity; not Goree et al.'s methods.

Run from the repository root: python3 research/analysis/site_similarity.py
"""
import collections
import itertools
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
TABLES = ROOT / 'research/results/tables'


def features(image):
    image = image.convert('RGB').resize((320, 200), Image.Resampling.LANCZOS)
    pixels = np.asarray(image, dtype=np.float32) / 255.0
    bins = np.minimum((pixels * 4).astype(np.int32), 3)
    index = bins[:, :, 0] * 16 + bins[:, :, 1] * 4 + bins[:, :, 2]
    color = np.bincount(index.ravel(), minlength=64).astype(np.float64)
    color /= color.sum()
    gray = pixels @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    dx = np.abs(np.diff(gray, axis=1, prepend=gray[:, :1]))
    dy = np.abs(np.diff(gray, axis=0, prepend=gray[:1, :]))
    edge = (dx + dy).reshape(10, 20, 16, 20).mean(axis=(1, 3)).ravel().astype(np.float64)
    return color, edge


def similarities(first, second):
    c1, e1 = first
    c2, e2 = second
    color = float(np.clip(1 - np.abs(c1 - c2).sum() / 2, 0, 1))
    denominator = np.linalg.norm(e1) * np.linalg.norm(e2)
    layout = float(np.clip(np.dot(e1, e2) / denominator, 0, 1)) if denominator > 1e-12 else None
    return layout, color


def summary(values):
    values = [v for v in values if v is not None]
    if not values:
        return None
    return {'count': len(values), 'mean': float(np.mean(values)), 'median': float(np.median(values)),
            'q25': float(np.percentile(values, 25)), 'q75': float(np.percentile(values, 75))}


def main():
    ours = json.loads((ROOT / 'research/results/new-labs/country-signals.json').read_text())
    arena = json.loads((TABLES / 'arena-country-signals.json').read_text())
    cache = {}
    missing = []
    blank = set()

    def read(page, dataset):
        if dataset == 'ours':
            name = page['site'] + '_desktop.png'
            paths = [ROOT / 'research/results/study/shots' / name, ROOT / 'research/results/new-labs/shots' / name]
        else:
            battle, side = page['site'].rsplit('-', 1)
            paths = [ROOT / 'arena-data/experiment-render' / ('render-' + page['prompt']) / battle / side / 'screenshot.png']
        path = next((p for p in paths if p.is_file()), None)
        if not path:
            missing.append({'dataset': dataset, 'site': page['site']})
            return None
        if path not in cache:
            with Image.open(path) as image:
                cache[path] = features(image)
        if np.linalg.norm(cache[path][1]) <= 1e-12:
            blank.add((dataset, page['site']))
            return None
        return cache[path]

    results = []
    for language in ('zh', 'en'):
        groups = collections.defaultdict(list)
        for page in ours:
            if page['prompt'] == language:
                groups[page['type']].append(page)
        pairs = []
        for pages in groups.values():
            pairs += [(a, b) for a, b in itertools.combinations(pages, 2) if a['model'] != b['model']]
        for dataset, candidates in [('ours', pairs), ('arena', [])]:
            if dataset == 'arena':
                battles = collections.defaultdict(list)
                for page in arena:
                    if page['prompt'] == language:
                        battles[page['site'].rsplit('-', 1)[0]].append(page)
                candidates = [tuple(p) for p in battles.values() if len(p) == 2]
            layout, color, valid = [], [], set()
            for a, b in candidates:
                fa, fb = read(a, dataset), read(b, dataset)
                if fa is None or fb is None:
                    continue
                l, c = similarities(fa, fb)
                layout.append(l); color.append(c); valid.update((a['site'], b['site']))
            results.append({'dataset': dataset, 'language': language, 'candidate_pairs': len(candidates), 'sites': len(valid),
                            'layout': summary(layout), 'color': summary(color)})
    result = {'method_version': 'spatial-edges-rgb-hist-v1', 'results': results,
              'missing_screenshot_count': len({(x['dataset'], x['site']) for x in missing}),
              'missing_screenshots': list({(x['dataset'], x['site']) for x in missing}),
              'blank_screenshot_count': len(blank), 'blank_screenshots': sorted(blank)}
    output = TABLES / 'site-similarity.json'
    output.write_text(json.dumps(result, indent=2), encoding='utf-8')
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
