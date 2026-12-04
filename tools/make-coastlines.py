#!/usr/bin/env python3
"""Create projection-independent coastline polylines from Natural Earth 1:10m.

Run: python tools/make-coastlines.py --input /tmp/ne/coastline.geojson
Input: input/coastline.geojson. Output: assets/coastlines.js.
No third-party runtime or Python dependencies are required.
"""
from pathlib import Path
import argparse
import json
import math

ROOT = Path(__file__).resolve().parent.parent
SCALE = 100
WORLD = (-180, -60, 180, 84)
CHILE = (-76.8, -56.7, -66.0, -17.0)


def split_seam(points):
    run = [points[0]]
    for a, b in zip(points, points[1:]):
        dx = b[0] - a[0]
        if abs(dx) > 180:
            end = 180 if a[0] > 0 else -180
            wrapped = b[0] + (360 if dx < 0 else -360)
            u = (end - a[0]) / (wrapped - a[0])
            lat = a[1] + u * (b[1] - a[1])
            run.append([end, lat])
            if len(run) > 1:
                yield run
            run = [[-end, lat], b]
        else:
            run.append(b)
    if len(run) > 1:
        yield run


def clip_segment(a, b, box):
    xmin, ymin, xmax, ymax = box
    dx, dy = b[0] - a[0], b[1] - a[1]
    lo, hi = 0.0, 1.0
    for p, q in ((-dx, a[0]-xmin), (dx, xmax-a[0]), (-dy, a[1]-ymin), (dy, ymax-a[1])):
        if p == 0:
            if q < 0:
                return None
        elif p < 0:
            lo = max(lo, q/p)
        else:
            hi = min(hi, q/p)
        if lo > hi:
            return None
    return [[a[0]+lo*dx, a[1]+lo*dy], [a[0]+hi*dx, a[1]+hi*dy]]


def clipped(points, box):
    run = []
    for a, b in zip(points, points[1:]):
        segment = clip_segment(a, b, box)
        if segment is None:
            if len(run) > 1:
                yield run
            run = []
            continue
        start, end = segment
        if run and math.hypot(run[-1][0]-start[0], run[-1][1]-start[1]) > 1e-8:
            if len(run) > 1:
                yield run
            run = []
        if not run:
            run.append(start)
        run.append(end)
    if len(run) > 1:
        yield run


def simplify(points, tolerance):
    # Iterative Douglas–Peucker, measured in geographic degrees. Keeping the
    # endpoints makes neighbouring clipped sections meet after quantization.
    keep = {0, len(points)-1}
    pending = [(0, len(points)-1)]
    squared = tolerance*tolerance
    while pending:
        first, last = pending.pop()
        ax, ay = points[first]
        bx, by = points[last]
        dx, dy = bx-ax, by-ay
        length = dx*dx + dy*dy
        best, index = squared, None
        for i in range(first+1, last):
            x, y = points[i]
            u = min(1, max(0, ((x-ax)*dx+(y-ay)*dy)/length)) if length else 0
            dist = (x-ax-u*dx)**2 + (y-ay-u*dy)**2
            if dist > best:
                best, index = dist, i
        if index is not None:
            keep.add(index)
            pending.append((first, index))
            pending.append((index, last))
    flat = []
    for i in sorted(keep):
        point = [round(points[i][0]*SCALE), round(points[i][1]*SCALE)]
        if not flat or point != flat[-2:]:
            flat.extend(point)
    if len(flat) < 4 or (flat[:2] == flat[-2:] and len(flat) < 8):
        return None
    return flat


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input',type=Path,required=True)
    parser.add_argument('--out',type=Path,default=ROOT/'assets/coastlines.js')
    args=parser.parse_args()
    document = json.loads(args.input.read_text())
    strokes = []
    for feature in document['features']:
        geometry = feature['geometry']
        pieces = [geometry['coordinates']] if geometry['type'] == 'LineString' else geometry['coordinates']
        for points in pieces:
            strokes.extend(split_seam(points))
    result = {'scale': SCALE}
    for key, box, tolerance in [('world', WORLD, .08), ('chile', CHILE, .02)]:
        result[key] = []
        for stroke in strokes:
            for segment in clipped(stroke, box):
                polyline = simplify(segment, tolerance)
                if polyline:
                    result[key].append(polyline)
    output = args.out
    prefix = '/* Natural Earth v5.1.2 1:10m coastlines, public domain. Rebuild with tools/make-coastlines.py. */\n'
    output.write_text(prefix+'(function(G){G.ZT_COAST='+json.dumps(result,separators=(',',':'))+';})(typeof globalThis!=="undefined"?globalThis:this);\n')
    print(output, output.stat().st_size, 'bytes')
    for key in ['world','chile']:
        print(key, len(result[key]), 'strokes,', sum(len(p)//2 for p in result[key]), 'points')
        for p in result[key]:
            assert len(p)%2 == 0 and len(p) >= 4
            assert all(abs(p[i+2]-p[i]) <= 180*SCALE for i in range(0,len(p)-2,2))


if __name__ == '__main__':
    main()
