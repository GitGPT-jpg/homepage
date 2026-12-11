#!/usr/bin/env python3
"""Plan isolated Palace58 EOX crops; network/image work requires explicit execution.

Default/--write-plan only use the Python standard library and small numeric
grids. --execute-plan additionally requires its exact SHA256 and delegates to
the frozen original baker, keeping all output under a new logs preparation dir.
"""
import argparse
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
LOGS = ROOT.parent / 'logs'
DEFAULT_PLAN_DIR = LOGS / 'palace58-region-preparation-01'
BAKER = ROOT / 'tools' / 'bake-region-hd.py'
BAKER_SHA256 = '9282f01127739f4fdec19e4019a228f86052fc76e482a6f9d969d04f5e0f40a2'
CENTRE = (39.915888888889, 116.39066666667)  # WGS84; do not use unverified 116.3972 datum.
SIZES = {17: 1700, 88: 4096, 460: 4096, 2400: 4096}
EXECUTION_ORDER = (2400, 460, 88, 17)  # Original baker order, one span at a time.
RADIUS_KM = 6371.0
MERCATOR_HALF_WIDTH = math.pi * 6378137.0
BLOCK, MESH, HALO = 1280, 32, 3
ENDPOINT = 'https://tiles.maps.eox.at/wms'
LAYER = 's2cloudless_3857'


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def preparation_dir(path):
    path = reject_symlink_path(path)
    reject_symlink_path(LOGS)
    if path.parent != LOGS.resolve() or not path.name.startswith('palace58-region-preparation-'):
        raise ValueError('Output must be a new palace58-region-preparation-* directory directly inside workspace logs')
    return path


def reject_symlink_path(path):
    raw = Path(path)
    if '..' in raw.parts:
        raise ValueError('Parent traversal is not allowed in preparation paths')
    raw = raw.absolute()
    for part in (raw, *raw.parents):
        if part.is_symlink():
            raise ValueError(f'Symlink in preparation path or parent: {part}')
    return raw.resolve()


def unused_execution_paths(root):
    root = preparation_dir(root)
    # These paths are exclusively new, including the cache. The original baker
    # trusts existing cached PNGs; this wrapper never inherits another run's
    # cache, even if it is empty or happens to use the same filenames.
    names = ['images', 'eox-2016-source-blocks', 'started.json', 'manifest.json', 'result.json', 'failure.json']
    for name in names:
        target = root / name
        if target.is_symlink() or target.exists():
            raise ValueError(f'Execution path already exists; preserve it without reuse or overwrite: {target}')
    return root / 'images', root / 'eox-2016-source-blocks'


def project_edge(centre, span, size, zoom, x, y):
    """Original orthographic pixel-edge -> native Mercator pixel-edge formula."""
    lat0, lon0 = map(math.radians, centre)
    east = (x / size - .5) * span / RADIUS_KM
    north = (.5 - y / size) * span / RADIUS_KM
    radicand = 1 - east * east - north * north
    if radicand <= 0:
        raise ValueError('Projection extends beyond the original orthographic hemisphere')
    forward = math.sqrt(radicand)
    lat = math.asin(north * math.cos(lat0) + forward * math.sin(lat0))
    lon = lon0 + math.atan2(east, forward * math.cos(lat0) - north * math.sin(lat0))
    if abs(math.degrees(lat)) >= 85.0511287798066 or not -math.pi <= lon <= math.pi:
        raise ValueError('Projection would cross the native Mercator or longitude domain')
    scale = 256 * 2 ** zoom
    return ((lon / (2 * math.pi) + .5) * scale,
            (.5 - math.asinh(math.tan(lat)) / (2 * math.pi)) * scale,
            math.degrees(lat), math.degrees(lon))


def wms_bbox(zoom, x, y, width, height):
    world = 256 * 2 ** zoom
    mx = lambda i: (2 * i / world - 1) * MERCATOR_HALF_WIDTH
    my = lambda j: (1 - 2 * j / world) * MERCATOR_HALF_WIDTH
    return ','.join(f'{v:.7f}' for v in (mx(x), my(y + height), mx(x + width), my(y)))


def span_plan(span, workers=1):
    if type(span) is not int or span not in SIZES or type(workers) is not int or not 1 <= workers <= 6:
        raise ValueError('Only original four spans and 1..6 source workers are supported')
    size = SIZES[span]
    zoom = min(14, math.ceil(math.log2(2 * math.pi * RADIUS_KM * math.cos(math.radians(CENTRE[0])) * size / (256 * span))))
    grid = [*range(0, size, MESH), size]
    points = [project_edge(CENTRE, span, size, zoom, x, y) for y in grid for x in grid]
    left = math.floor(min(p[0] for p in points)) - HALO
    top = math.floor(min(p[1] for p in points)) - HALO
    right = math.ceil(max(p[0] for p in points)) + HALO
    bottom = math.ceil(max(p[1] for p in points)) + HALO
    if left < 0 or top < 0 or right > 256 * 2 ** zoom or bottom > 256 * 2 ** zoom:
        raise ValueError('Native source window is outside the original Mercator matrix')
    blocks = []
    for y in range(top, bottom, BLOCK):
        for x in range(left, right, BLOCK):
            w, h = min(BLOCK, right - x), min(BLOCK, bottom - y)
            blocks.append({'x': x, 'y': y, 'width': w, 'height': h,
                           'cacheFile': f'{zoom}-{x}-{y}-{w}-{h}.png', 'bboxEPSG3857': wms_bbox(zoom, x, y, w, h)})
    width, height = right - left, bottom - top
    native_pixels, output_pixels = width * height, size * size
    # The original jobs list retains every decoded block result through bake().
    # Count that retained set as well as the atlas and output; this is a planning
    # model, not an observed RSS limit or a claimed Pillow allocation guarantee.
    raster_model = native_pixels * 8 + output_pixels * 4
    active_decode_allowance = workers * BLOCK * BLOCK * 8
    filename = f'palace-{"region" if span == 2400 else span}-hd.webp'
    return {'spanKm': span, 'width': size, 'height': size, 'wmtsEquivalentZoom': zoom,
            'nativeBounds': [left, top, right, bottom], 'nativeWebMercatorWindow': [width, height],
            'sampledLatLonEnvelope': {'latitude': [min(p[2] for p in points), max(p[2] for p in points)],
                                     'longitude': [min(p[3] for p in points), max(p[3] for p in points)]},
            'meshGridPointsPerAxis': len(grid), 'meshQuads': (len(grid) - 1) ** 2,
            'sourceHaloPixels': HALO, 'sourceBlocks': blocks, 'uncachedRequestCount': len(blocks),
            'originalMaximumHttpAttempts': len(blocks) * 4,
            'outputGroundSampleMetresAtCentre': span * 1000 / size,
            'mercatorSampleMetresAtCentre': 2 * math.pi * RADIUS_KM * 1000 * math.cos(math.radians(CENTRE[0])) / (256 * 2 ** zoom),
            'file': filename, 'nativePixels': native_pixels, 'outputPixels': output_pixels,
            'memoryModel': {'atlasAndRetainedBlocksAndOutputAt4BytesPerPixel': raster_model,
                            'activeDecodeAllowanceBytes': active_decode_allowance,
                            'subtotalBeforeEncoderAndPythonBytes': raster_model + active_decode_allowance,
                            'notMeasuredRss': True}}


def make_plan(workers=1, plan_dir=DEFAULT_PLAN_DIR):
    plan_dir = preparation_dir(plan_dir)
    actual_source = digest(BAKER)
    if actual_source != BAKER_SHA256:
        raise ValueError('Original EOX baker source identity changed; review before planning')
    spans = [span_plan(span, workers) for span in SIZES]
    native_pixels = sum(row['nativePixels'] for row in spans)
    output_pixels = sum(row['outputPixels'] for row in spans)
    return {'version': 'palace58-eox-region-plan-v1', 'status': 'planned-not-executed',
            'httpRequestsPerformed': 0, 'imagesGenerated': 0, 'city': 'palace',
            'centreLatLon': list(CENTRE), 'coordinateCRS': 'WGS84 latitude/longitude',
            'coordinateProvenance': {'source': 'https://www.wikidata.org/wiki/Q3393365',
                                     'sourceEntityRevision': 2547538378,
                                     'rawP625JsonSha256': '6ed61b7f40a40d079be575ce3a7501b182066345a1d9c9db679e2eafbbdf4f79',
                                     'globe': 'http://www.wikidata.org/entity/Q2', 'precision': None, 'claimReferences': 0,
                                     'datumEvidence': 'https://www.wikidata.org/wiki/Help:Data_type/en#Globe_coordinate',
                                     'sourceReview': 'logs/palace57-source-review/coordinates/destination-wgs84.json',
                                     'limitations': 'Source precision is null and the P625 claim has no references. Decimal identity is reproducibility, not survey accuracy; actual imagery registration is still required.'},
            'projection': 'Original orthographic sphere R=6371 km, north up',
            'source': {'baker': str(BAKER), 'bakerSha256': actual_source, 'bakerBytes': BAKER.stat().st_size,
                       'endpoint': ENDPOINT, 'layer': LAYER, 'wmsVersion': '1.1.1', 'serverCRS': 'EPSG:3857',
                       'attribution': 'EOxCloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0',
                       'attributionSource': 'Existing frozen tools/bake-region-hd.py metadata; HTTP response not yet checked',
                       'currentEndpointDatasetIdentityVerified': False,
                       'originalRequestPolicy': {'timeoutSeconds': 90, 'attemptsPerBlock': 4, 'retryBackoffSeconds': [1, 2, 4],
                                                 'timeoutIsWholeResponseDeadline': False}},
            'preparationScriptSha256': digest(__file__), 'workers': workers,
            'blockPixels': BLOCK, 'meshStep': MESH, 'sourceHaloPixels': HALO,
            'outputEncoding': {'format': 'WEBP', 'quality': 89, 'method': 4, 'unchangedFromOriginal': True},
            'executionOrder': list(EXECUTION_ORDER),
            'executionControl': {'plannedExternalProcessDeadlineSeconds': 1800, 'deadlineEnforcedBy': 'root external owned process supervisor, not urlopen or this planner',
                                 'timeoutOutcome': 'preserve partial files plus external exit receipt; incomplete/HOLD, no automatic restart'},
            'paths': {'root': str(plan_dir), 'images': str(plan_dir / 'images'),
                      'sourceCache': str(plan_dir / 'eox-2016-source-blocks'), 'newManifest': str(plan_dir / 'manifest.json')},
            'spans': spans,
            'budget': {'uncachedHttpRequests': sum(row['uncachedRequestCount'] for row in spans),
                       'maximumHttpAttemptsUnderOriginalPerBlockRetryPolicy': sum(row['originalMaximumHttpAttempts'] for row in spans),
                       'serialNominalTimeoutArithmeticSeconds': sum(row['uncachedRequestCount'] for row in spans) * (4 * 90 + 1 + 2 + 4),
                       'networkHardWallDeadlineFromUrlopenSeconds': None,
                       'nativePixels': native_pixels, 'outputPixels': output_pixels,
                       'meshQuads': sum(row['meshQuads'] for row in spans),
                       'sourceCacheRgbaUncompressedBasisBytes': native_pixels * 4,
                       'sourceCacheRgbUncompressedBasisBytes': native_pixels * 3,
                       'outputRgbUncompressedBasisBytes': output_pixels * 3,
                       'peakRasterPlanningSubtotalBytes': max(row['memoryModel']['subtotalBeforeEncoderAndPythonBytes'] for row in spans),
                       'cpuSeconds': None, 'actualRssBytes': None, 'downloadBytes': None, 'encodedOutputBytes': None,
                       'planningReserveBytes': 1024 ** 3,
                       'limitations': ['Disk PNG and final WebP sizes depend on actual returned imagery and compression; raw bases are not transfer-size claims.',
                                       'Original bake retains completed Future image results, so worker count alone does not bound decoded block memory.',
                                       'Raster subtotal excludes WebP encoder, Python/Pillow/NumPy overhead and allocator high-water retention; 1 GiB is an unmeasured scheduling reserve.',
                                       'All four spans run sequentially; no browser/GPU benchmark should share the CPU window.',
                                       'The 37801-second sum is nominal timeout/backoff arithmetic only: urlopen timeout does not bound total response.read streaming wall time.',
                                       'Original workers submit all span blocks up front and retain pending jobs; a block failure need not immediately stop other queued requests. Root must choose an outer job deadline and preserve partial output.',
                                       'No latency, CPU duration, native image quality or geographic visual acceptance has been measured.']}}


def write_plan(plan):
    root = preparation_dir(plan['paths']['root'])
    root.mkdir(parents=True, exist_ok=True)
    path = root / 'plan.json'
    reject_symlink_path(path)
    with path.open('x', encoding='utf-8') as stream:
        stream.write(json.dumps(plan, ensure_ascii=False, indent=2) + '\n')
    return {'plan': str(path), 'bytes': path.stat().st_size, 'sha256': digest(path), 'networkExecuted': False}


def execute_plan(path, expected_sha256):
    """Explicit later root-queued operation; never called by planning or tests."""
    path = reject_symlink_path(path)
    root = preparation_dir(path.parent)
    if path.name != 'plan.json' or digest(path) != expected_sha256:
        raise ValueError('Exact saved plan SHA256 is required')
    plan = json.loads(path.read_text())
    if plan != make_plan(plan['workers'], root):
        raise ValueError('Plan/source/script identity changed; do not execute a stale plan')
    images, cache = unused_execution_paths(root)
    spec = importlib.util.spec_from_file_location('palace58_original_baker', BAKER)
    baker = importlib.util.module_from_spec(spec)
    # Loading defines the original functions. Network and full-image work start
    # only at the original bake calls below, after numeric registration checks.
    previous_bytecode = sys.dont_write_bytecode
    try:
        sys.dont_write_bytecode = True
        spec.loader.exec_module(baker)
    finally:
        sys.dont_write_bytecode = previous_bytecode
    baker.CITIES = {'palace': CENTRE}  # Memory-only; never rewrite the old script.
    for row in plan['spans']:
        size, zoom, grid, _, _, bounds = baker.stat_for('palace', row['spanKm'])
        if [size, zoom, len(grid), list(bounds)] != [row['width'], row['wmtsEquivalentZoom'], row['meshGridPointsPerAxis'], row['nativeBounds']]:
            raise ValueError('Original NumPy baker geometry differs from the saved pure-math plan')
    started = time.monotonic()
    with (root / 'started.json').open('x') as stream:
        stream.write(json.dumps({'planSha256': expected_sha256, 'sourceSha256': BAKER_SHA256, 'status': 'started'}, indent=2) + '\n')
    try:
        # Atomic, exclusive creation after the exclusive started receipt. No
        # exist_ok, cache adoption or best-effort overwrite is permitted.
        images.mkdir(exist_ok=False);cache.mkdir(exist_ok=False)
        for span in plan['executionOrder']:
            baker.bake('palace', span, images, cache, plan['workers'])
        outputs = [{'file': str(file.relative_to(root)), 'bytes': file.stat().st_size, 'sha256': digest(file)}
                   for file in sorted(images.iterdir()) if file.is_file()]
        blocks = [{'file': str(file.relative_to(root)), 'bytes': file.stat().st_size, 'sha256': digest(file)}
                  for file in sorted(cache.glob('*.png'))]
        if digest(BAKER) != BAKER_SHA256:
            raise ValueError('Original baker source changed during generation')
        result = {'status': 'generated-pending-registration-and-visual-review', 'planSha256': expected_sha256,
                  'wallSeconds': time.monotonic() - started, 'outputs': outputs, 'sourceBlocks': blocks,
                  'sourceUnchanged': True, 'productionManifestTouched': False, 'visualAccepted': False}
        (root / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
        return result
    except Exception as error:
        (root / 'failure.json').write_text(json.dumps({'status': 'failed-hold', 'error': repr(error),
            'wallSeconds': time.monotonic() - started, 'partialOutputsPreserved': True}, indent=2) + '\n')
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--write-plan', action='store_true')
    mode.add_argument('--execute-plan', type=Path)
    parser.add_argument('--expected-plan-sha256')
    parser.add_argument('--plan-dir', type=Path, default=DEFAULT_PLAN_DIR)
    parser.add_argument('--workers', type=int, default=1)
    args = parser.parse_args()
    if args.execute_plan:
        if not args.expected_plan_sha256:
            parser.error('--execute-plan requires --expected-plan-sha256')
        result = execute_plan(args.execute_plan, args.expected_plan_sha256)
    else:
        if args.expected_plan_sha256:
            parser.error('--expected-plan-sha256 is only for explicit execution')
        plan = make_plan(args.workers, args.plan_dir)
        result = write_plan(plan) if args.write_plan else plan
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
