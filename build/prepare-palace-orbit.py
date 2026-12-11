#!/usr/bin/env python3
"""Plan an isolated Palace endpoint and original-size 64-frame HD orbit atlas.

Default/--write-plan is a standard-library geometry/source-freeze operation: it
reads and hashes source bytes, but does not import Pillow/NumPy, decode images,
make network requests or generate pixels. --execute-plan requires an exact plan
SHA and a later root-owned, exclusive CPU window with an external 1800 s deadline.

The old baker and all old assets remain unchanged. The current original live
16K day texture is a different source from the old NASA21K bake. This is new
fallback content for the new route, never a same-pixel performance comparison.
"""
import argparse
import base64
import hashlib
import importlib.metadata
import importlib.util
import json
import math
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import time


ROOT = Path(__file__).resolve().parents[1]
LOGS = ROOT.parent / 'logs'
DEFAULT_PLAN_DIR = LOGS / 'palace58-orbit-preparation-02'
BAKER = ROOT / 'tools' / 'bake-flight-orbit.py'
BAKER_SHA256 = '6c7304e62d23656787ce4d738e830aa2ac78dd2828dcb4e99c244019ec476639'
JOURNEY = ROOT / 'assets' / 'atmosphere' / 'journey-path.js'
START = (-33.417, -70.607)
PALACE = (39.915888888889, 116.39066666667)
COUNT, CELL, GRID, PROJECTION_SIZE, ENDPOINT_SIZE, STRIPE = 64, 768, 8, 1024, 4096, 96
DAY_LIMIT, FIELD_LIMIT = 5400, 4096
SOURCES = (
    ('day', 'assets/atmosphere/hd/earth-day-16384.jpg', (16384, 8192), 'JPEG'),
    ('cloud', 'assets/atmosphere/hd/earth-clouds-8192.webp', (8192, 4096), 'WEBP'),
    ('light', 'assets/atmosphere/hd/earth-lights-8192.webp', (8192, 4096), 'WEBP'),
    ('west', 'assets/atmosphere/hd/earth-west-4k.webp', (4096, 4096), 'WEBP'),
)
ENDPOINT_NAME = 'earth-palace-4k.webp'
ATLAS_NAME = 'earth-palace-turn-hd.webp'
# This exact warning was captured without changing the environment in the
# authorized stage01 diagnostic. It is retained in full, not suppressed.
# Unknown/extra stderr is still a failure. The PID belongs to the receipt,
# never the deterministic plan or its equality comparison during execution.
UNDICI_WARNING_PATTERN = (r'\(node:[1-9][0-9]*\) \[UNDICI-EHPA\] Warning: EnvHttpProxyAgent is experimental, '
                          r'expect them to change at any time\.\n'
                          r'\(Use `node --trace-warnings \.\.\.` to show where the warning was created\)\n')
NODE_WARNING_POLICY = {
    'version': 'node-geometry-stderr-policy-v1',
    'allowedClassifications': ['empty-stderr', 'exact-reviewed-UNDICI-EHPA-warning'],
    'knownWarningPattern': UNDICI_WARNING_PATTERN,
    'observedOriginalStderrSha256': 'e0cb71fe601c6aa0bc77d1c72b7de24eb689cec9d73775860edf39dc4fa5755c',
    'knownWarningMeaning': 'Runtime EnvHttpProxyAgent experimental notice; not source geometry failure',
    'unknownOrAdditionalStderr': 'fail-closed',
    'nonzeroExitOrChangedSource': 'fail-closed regardless of warning',
    'rawOutputPolicy': 'Full original stdout/stderr bytes and source hashes retained in separate per-invocation preflight receipt',
    'environmentChangedOrWarningsSuppressed': False,
}
NODE_ROUTE_PROGRAM = r"""
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(readFileSync(process.argv[1],'utf8'),{window},{timeout:1000});
const j=window.ZTPalaceJourney;
if(!j||typeof j.route?.at!=='function'||typeof j.route?.vector!=='function')throw Error('Original Palace journey API unavailable');
const samples=Array.from({length:64},(_,index)=>{
  const progress=index/63;
  return {index,progress,centre:Array.from(j.route.at(progress)),vector:Array.from(j.route.vector(progress))};
});
process.stdout.write(JSON.stringify({nodeVersion:process.version,from:j.route.from,to:j.route.to,angle:j.route.angle,samples}));
"""


def digest(path):
    value = hashlib.sha256()
    with Path(path).open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            value.update(block)
    return value.hexdigest()


def reject_symlink_path(path):
    raw = Path(path)
    if '..' in raw.parts:
        raise ValueError('Parent traversal is not allowed in preparation paths')
    raw = raw.absolute()
    for part in (raw, *raw.parents):
        if part.is_symlink():
            raise ValueError(f'Symlink in preparation path or parent: {part}')
    return raw.resolve()


def preparation_dir(path):
    path = reject_symlink_path(path)
    reject_symlink_path(LOGS)
    if path.parent != LOGS.resolve() or not path.name.startswith('palace58-orbit-preparation-'):
        raise ValueError('Output must be a new palace58-orbit-preparation-* directory directly inside workspace logs')
    return path


def unused_execution_paths(root):
    root = preparation_dir(root)
    for name in ('images', 'execute-preflight.json', 'started.json', 'progress.jsonl', 'manifest.json', 'result.json', 'failure.json'):
        target = root / name
        if target.is_symlink() or target.exists():
            raise ValueError(f'Execution path already exists; no reuse or overwrite: {target}')
    return root / 'images'


def finite_number(value):
    return type(value) in (int, float) and math.isfinite(value)


def unit(centre):
    if not isinstance(centre, (list, tuple)) or len(centre) != 2 or not all(finite_number(v) for v in centre):
        raise ValueError('Finite two-coordinate WGS84 centre required')
    lat, lon = centre
    if abs(lat) > 90 or abs(lon) > 180:
        raise ValueError('WGS84 coordinate outside its domain')
    latitude, longitude = map(math.radians, centre)
    cosine = math.cos(latitude)
    return [cosine * math.cos(longitude), math.sin(latitude), cosine * math.sin(longitude)]


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def norm(v):
    return math.sqrt(dot(v, v))


def angular_distance(a, b):
    return math.atan2(norm(cross(a, b)), dot(a, b))


def reference_route(progress, start=START, end=PALACE):
    """Independent small numeric oracle; production JS samples remain authoritative."""
    if not finite_number(progress):
        raise ValueError('Finite progress required')
    p = min(1.0, max(0.0, progress))
    a, b = unit(start), unit(end)
    cosine = max(-1.0, min(1.0, dot(a, b)))
    angle, sine = math.acos(cosine), math.sqrt(max(0.0, 1 - cosine * cosine))
    if angle < 1e-8 or abs(sine) < 1e-8:
        raise ValueError('Distinct, non-antipodal route endpoints required')
    if p == 0:
        return list(start)
    if p == 1:
        return list(end)
    tangent = [(y - cosine * x) / sine for x, y in zip(a, b)]
    theta = angle * p
    vector = [x * math.cos(theta) + y * math.sin(theta) for x, y in zip(a, tangent)]
    return [math.degrees(math.asin(max(-1.0, min(1.0, vector[1])))),
            math.degrees(math.atan2(vector[2], vector[0]))]


def validate_route_table(route):
    if route.get('from') != {'lat': START[0], 'lon': START[1], 'zone': 'America/Santiago'}:
        raise ValueError('Source journey start or timezone changed')
    if route.get('to') != {'lat': PALACE[0], 'lon': PALACE[1], 'zone': 'Asia/Shanghai'}:
        raise ValueError('Source journey Palace anchor or timezone changed')
    samples = route.get('samples')
    if not isinstance(samples, list) or len(samples) != COUNT:
        raise ValueError('Exactly the original 64 route samples are required')
    start, end = unit(START), unit(PALACE)
    normal = cross(start, end)
    total_angle = angular_distance(start, end)
    if not finite_number(route.get('angle')) or abs(route['angle'] - total_angle) > 2e-12:
        raise ValueError('Journey angle differs from its WGS84 endpoint arc')
    previous, seam_count = -1.0, 0
    max_unit_error = max_plane_error = max_reference_error = max_step_error = 0.0
    previous_lon = None
    for index, sample in enumerate(samples):
        if sample.get('index') != index or sample.get('progress') != index / (COUNT - 1):
            raise ValueError('Route sample indices/progress must be exact i/63 with no added easing')
        centre, vector = sample.get('centre'), sample.get('vector')
        actual = unit(centre)
        if not isinstance(vector, list) or len(vector) != 3 or not all(finite_number(v) for v in vector):
            raise ValueError('Missing actual production route vector')
        unit_error, plane_error = abs(norm(vector) - 1), abs(dot(normal, vector))
        reference_error = angular_distance(actual, unit(reference_route(sample['progress'])))
        vector_error = max(abs(a - b) for a, b in zip(actual, vector))
        distance = angular_distance(start, actual)
        step_error = abs(distance - total_angle * sample['progress'])
        if max(unit_error, plane_error, reference_error, vector_error, step_error) > 2e-12:
            raise ValueError('Source journey samples do not match the exact shortest spherical arc')
        if distance < previous - 2e-12:
            raise ValueError('Route reverses angular travel')
        if previous_lon is not None and abs(centre[1] - previous_lon) > 180:
            seam_count += 1
        previous, previous_lon = distance, centre[1]
        max_unit_error, max_plane_error = max(max_unit_error, unit_error), max(max_plane_error, plane_error)
        max_reference_error, max_step_error = max(max_reference_error, reference_error), max(max_step_error, step_error)
    if samples[0]['centre'] != list(START) or samples[-1]['centre'] != list(PALACE) or seam_count != 1:
        raise ValueError('Exact endpoints and the actual Pacific longitude seam are required')
    return {'count': COUNT, 'seamCrossings': seam_count, 'angleRadians': total_angle,
            'maxUnitError': max_unit_error, 'maxGreatCirclePlaneError': max_plane_error,
            'maxReferenceAngularErrorRadians': max_reference_error, 'maxAngularProgressErrorRadians': max_step_error,
            'toleranceMeaning': 'Floating-point spherical geometry consistency only; not a pixel or performance threshold'}


def node_executable(node=None):
    found = node or shutil.which('node')
    if not found:
        raise ValueError('An explicit existing Node executable is required to evaluate the actual journey source')
    path = Path(found).resolve()
    if not path.is_file():
        raise ValueError('Node executable is not a file')
    return str(path)


class RouteEvaluationError(ValueError):
    def __init__(self, message, receipt):
        self.receipt = receipt
        super().__init__(message + '\n' + json.dumps(receipt, ensure_ascii=False, sort_keys=True))


def assess_route_response(returncode, stdout, stderr, before, after):
    """Validate complete raw child output; preserve all bytes even on failure."""
    if not isinstance(stdout, bytes) or not isinstance(stderr, bytes):
        raise TypeError('Raw subprocess stdout/stderr bytes required')
    receipt = {'returncode': returncode,
               'stdoutBytes': len(stdout), 'stdoutSha256': hashlib.sha256(stdout).hexdigest(),
               'stdoutBase64': base64.b64encode(stdout).decode('ascii'),
               'stderrBytes': len(stderr), 'stderrSha256': hashlib.sha256(stderr).hexdigest(),
               'stderrBase64': base64.b64encode(stderr).decode('ascii'),
               'journeySha256Before': before, 'journeySha256After': after,
               'environmentChanged': False, 'warningsSuppressedOrFiltered': False,
               'status': 'unqualified', 'warningClassification': 'unclassified'}
    try:
        receipt['stdoutUtf8'] = stdout.decode('utf-8')
        receipt['stderrUtf8'] = stderr.decode('utf-8')
        if returncode != 0:
            raise ValueError('Geometry subprocess did not return zero')
        if not before or before != after:
            raise ValueError('Journey source changed while the actual geometry was evaluated')
        if not stderr:
            receipt['warningClassification'] = 'empty-stderr'
        elif re.fullmatch(UNDICI_WARNING_PATTERN, receipt['stderrUtf8']):
            receipt['warningClassification'] = 'exact-reviewed-UNDICI-EHPA-warning'
        else:
            receipt['warningClassification'] = 'unknown-or-additional-stderr'
            raise ValueError('Unreviewed geometry subprocess stderr retained; fail closed')
        route = json.loads(receipt['stdoutUtf8'])
        geometry = validate_route_table(route)
        receipt['status'] = 'qualified-geometry-with-complete-raw-output'
        receipt['geometry'] = geometry
        return route, geometry, receipt
    except (ValueError, TypeError, KeyError, AttributeError, UnicodeError) as error:
        receipt['failure'] = {'type': type(error).__name__, 'message': str(error)}
        raise RouteEvaluationError('Actual journey evaluation failed', receipt) from error


def read_actual_route(node, journey=JOURNEY, evaluation_receipts=None):
    journey = reject_symlink_path(journey)
    before = digest(journey)
    process_failure = None
    try:
        response = subprocess.run([node, '--input-type=module', '-e', NODE_ROUTE_PROGRAM, str(journey)],
                                  capture_output=True, timeout=10, check=False)
        returncode, stdout, stderr = response.returncode, response.stdout, response.stderr
    except (subprocess.TimeoutExpired, OSError) as error:
        returncode, stdout, stderr = None, getattr(error, 'stdout', None) or b'', getattr(error, 'stderr', None) or b''
        process_failure = {'type': type(error).__name__, 'message': str(error)}
    source_after_error = None
    try:
        after = digest(journey)
    except OSError as error:
        after = None
        source_after_error = {'type': type(error).__name__, 'message': str(error)}
    try:
        route, geometry, receipt = assess_route_response(returncode, stdout, stderr, before, after)
    except RouteEvaluationError as failed:
        if process_failure:
            failed.receipt['processFailure'] = process_failure
        if source_after_error:
            failed.receipt['sourceAfterReadError'] = source_after_error
        if evaluation_receipts is not None:
            evaluation_receipts.append(failed.receipt)
        raise RouteEvaluationError('Actual journey subprocess/source qualification failed', failed.receipt) from failed
    if evaluation_receipts is not None:
        evaluation_receipts.append(receipt)
    return route, geometry, before


def distribution_version(name):
    try:
        return importlib.metadata.version(name)
    except importlib.metadata.PackageNotFoundError:
        return None


def source_inputs(root=ROOT):
    inputs = []
    for role, relative, dimensions, file_format in SOURCES:
        path = reject_symlink_path(root / relative)
        if not path.is_file():
            raise ValueError(f'Required original input missing: {path}')
        inputs.append({'role': role, 'relativePath': relative, 'path': str(path), 'bytes': path.stat().st_size,
                       'sha256': digest(path), 'expectedNativeDimensions': list(dimensions), 'expectedFormat': file_format,
                       'dimensionsVerifiedByThisPlan': False})
    return inputs


def memory_budget():
    full_sources = 16384 * 8192 * 3 + 2 * 8192 * 4096
    filtered_sources = DAY_LIMIT * (DAY_LIMIT // 2) * 3 + 2 * FIELD_LIMIT * (FIELD_LIMIT // 2)
    endpoint, atlas = ENDPOINT_SIZE ** 2 * 4, (GRID * CELL) ** 2 * 4
    return {'httpRequests': 0, 'workers': 1, 'fullDecodedTextureArraysBytes': full_sources,
            'endpointRgbaBytes': endpoint, 'endpointSourceAndOutputSubtotalBytes': full_sources + endpoint,
            'atlasPrefilteredTextureArraysBytes': filtered_sources, 'atlasRgbaBytes': atlas,
            'atlasSourceAndOutputSubtotalBytes': filtered_sources + atlas,
            'outputRgbaUncompressedBasisBytes': endpoint + atlas,
            'projectedPixelGridBasis': ENDPOINT_SIZE ** 2 + (COUNT - 2) * PROJECTION_SIZE ** 2,
            'planningReserveBytes': 1536 * 1024 ** 2, 'actualPeakRssBytes': None, 'cpuSeconds': None,
            'encodedOutputBytes': None,
            'limitations': ['These are array/output bases, not a measured or guaranteed RSS bound.',
                            'Pillow decoding copies, NumPy shader arrays/temporaries, WebP encoder and allocator retention are additional.',
                            'Original 96-row endpoint bands are kept; large decoded texture arrays are released before atlas construction.',
                            'Original atlas 5400/4096 prefilter, 1024 projection and 768 cells are kept; no further resolution reduction.',
                            'Run alone in the root CPU asset window, not alongside a browser/GPU benchmark.',
                            'The external 1800-second deadline is a scheduling boundary, not a measured estimate or an internal script guarantee.']}


def make_plan(plan_dir=DEFAULT_PLAN_DIR, node=None, evaluation_receipts=None):
    plan_dir = preparation_dir(plan_dir)
    reject_symlink_path(BAKER)
    if digest(BAKER) != BAKER_SHA256:
        raise ValueError('Original Globe baker changed; review before using its algorithm')
    node = node_executable(node)
    route, geometry, journey_sha = read_actual_route(node, evaluation_receipts=evaluation_receipts)
    node_version = route.get('nodeVersion')
    if not isinstance(node_version, str) or not re.fullmatch(r'v[0-9]+\.[0-9]+\.[0-9]+', node_version):
        raise ValueError('Actual geometry subprocess did not identify its Node version')
    return {'version': 'palace58-orbit-preparation-v1', 'status': 'planned-not-executed',
            'networkRequestsPerformed': 0, 'imagesDecoded': 0, 'imagesGenerated': 0,
            'preparationScript': {'path': str(Path(__file__).resolve()), 'sha256': digest(__file__)},
            'environment': {'pythonExecutable': str(Path(sys.executable).resolve()), 'pythonVersion': platform.python_version(),
                            'nodeExecutable': node, 'nodeVersion': node_version,
                            'numpyVersion': distribution_version('numpy'), 'pillowVersion': distribution_version('Pillow')},
            'originalBaker': {'path': str(BAKER), 'sha256': BAKER_SHA256, 'bytes': BAKER.stat().st_size,
                              'reused': ['Globe.__init__', 'Globe.render', 'NativeTextures.sample', 'NativeTextures.lookup'],
                              'notCalled': ['bake_hd', 'main', 'NativeTextures.__init__', 'old route'],
                              'originalSourceFileUnchanged': True},
            'journey': {'path': str(JOURNEY), 'sha256': journey_sha, 'route': route, 'geometry': geometry,
                        'nodeStderrPolicy': NODE_WARNING_POLICY,
                        'sampling': 'Exact original JavaScript journey.route.at(i/63); no additional cubic easing or old Atlantic route'},
            'inputs': source_inputs(),
            'sourceSelection': {'oldBakeDay': 'NASA original 21600x10800; not available in this workspace',
                                'newEndpointDay': 'Original retained live 16384x8192 JPEG, unresized during endpoint projection',
                                'newCloudAndLight': 'Original retained live 8192x4096 WebP fields, unresized during endpoint projection',
                                'lightInterpretation': 'Already-processed light intensity; sample original red channel (or L), no second warm/excess extraction',
                                'originalAtlasPrefilter': {'dayWidth': DAY_LIMIT, 'cloudAndLightWidth': FIELD_LIMIT,
                                                          'filter': 'LANCZOS', 'jpegDraftPolicy': 'Original NativeTextures.read decoder hint, never output below the existing target'},
                                'firstAtlasCell': 'Exact existing original 4096 west plate, resampled to 768 using original LANCZOS',
                                'lastAtlasCell': 'New encoded Palace 4096 plate, reopened and resampled to 768 using original LANCZOS',
                                'samePixelComparisonWithOld21KBake': False, 'fpsEvidence': False,
                                'limitations': ['New source selection differs from the original NASA21K/raw-cloud/raw-night bake.',
                                                'Saved live cloud/light WebP fields were already processed/encoded; no identity with old raw inputs is claimed.',
                                                'Source arrays and baked images are not asserted pixel-identical to the live WebGL shader.',
                                                'Original HD textures and old fallback bytes remain retained and unchanged.',
                                                'Artifact pixels, native visual regression, geographic handoff and full playback still require actual acceptance.']},
            'outputs': [{'file': ENDPOINT_NAME, 'width': ENDPOINT_SIZE, 'height': ENDPOINT_SIZE, 'mode': 'RGBA',
                         'centre': list(PALACE), 'stripeRows': STRIPE, 'format': 'WEBP', 'quality': 94, 'method': 5},
                        {'file': ATLAS_NAME, 'width': GRID * CELL, 'height': GRID * CELL, 'mode': 'RGBA',
                         'count': COUNT, 'grid': [GRID, GRID], 'cell': [CELL, CELL], 'projectionSize': PROJECTION_SIZE,
                         'format': 'WEBP', 'quality': 86, 'method': 5}],
            'paths': {'root': str(plan_dir), 'images': str(plan_dir / 'images')},
            'executionControl': {'externalDeadlineSeconds': 1800, 'deadlineOwner': 'root external owned-process supervisor',
                                 'onTimeout': 'preserve all partial outputs and external termination receipt; incomplete/HOLD, no automatic restart',
                                 'noOverwrite': True, 'noSourceCache': True, 'noSmallFallback': True,
                                 'noRuntimeCpuProjection': True, 'productionFilesModified': False},
            'budget': memory_budget()}


def write_json_exclusive(path, value):
    reject_symlink_path(path)
    with Path(path).open('x', encoding='utf-8') as stream:
        stream.write(json.dumps(value, ensure_ascii=False, indent=2) + '\n')


def write_plan(plan):
    root = preparation_dir(plan['paths']['root'])
    root.mkdir(parents=True, exist_ok=True)
    path = root / 'plan.json'
    write_json_exclusive(path, plan)
    return {'path': str(path), 'bytes': path.stat().st_size, 'sha256': digest(path),
            'status': 'planned-not-executed', 'imagesDecoded': 0, 'imagesGenerated': 0}


def plan_with_preflight_receipt(plan_dir, node, phase, expected_plan=None):
    """Own one distinct receipt before evaluating; never adopt an older run."""
    if phase not in ('planner', 'execute'):
        raise ValueError('Known exclusive planning phase required')
    root = preparation_dir(plan_dir)
    root.mkdir(parents=True, exist_ok=True)
    receipt_path = root / (phase + '-preflight.json')
    reject_symlink_path(receipt_path)
    evaluations = []
    # Reserve exclusive ownership before the child call. If killed externally,
    # even an incomplete receipt remains evidence of an attempted operation.
    with receipt_path.open('x', encoding='utf-8') as stream:
        record = {'phase': phase, 'status': 'started', 'nodeEvaluations': evaluations,
                  'rawNodeOutputRetained': True, 'environmentChanged': False,
                  'warningsSuppressedOrFiltered': False, 'imagesDecoded': 0, 'imagesGenerated': 0}
        try:
            plan = make_plan(root, node, evaluation_receipts=evaluations)
            if expected_plan is not None and plan != expected_plan:
                raise ValueError('Plan, environment, script, route or input identity changed; do not execute a stale plan')
            record['status'] = 'qualified-plan-source-and-geometry'
            record['expectedPlanCompared'] = expected_plan is not None
            record['expectedPlanMatched'] = True if expected_plan is not None else None
            return plan
        except BaseException as error:
            record['status'] = 'failed-HOLD'
            record['error'] = {'type': type(error).__name__, 'message': str(error)}
            raise
        finally:
            stream.write(json.dumps(record, ensure_ascii=False, indent=2) + '\n')
            stream.flush()


def verify_inputs(plan):
    for row in plan['inputs']:
        path = reject_symlink_path(row['path'])
        if path.stat().st_size != row['bytes'] or digest(path) != row['sha256']:
            raise ValueError(f'Frozen original input changed: {row["relativePath"]}')
    if digest(BAKER) != plan['originalBaker']['sha256'] or digest(JOURNEY) != plan['journey']['sha256']:
        raise ValueError('Frozen original baker or actual journey source changed')
    if digest(__file__) != plan['preparationScript']['sha256']:
        raise ValueError('Preparation source changed')


def execute_plan(path, expected_sha256):
    """Later explicit root-queued operation only; not called by planning/tests."""
    path = reject_symlink_path(path)
    root = preparation_dir(path.parent)
    if path.name != 'plan.json' or digest(path) != expected_sha256:
        raise ValueError('Exact saved plan SHA256 is required')
    plan = json.loads(path.read_text())
    output = unused_execution_paths(root)
    plan_with_preflight_receipt(root, plan['environment']['nodeExecutable'], 'execute', expected_plan=plan)
    started = time.monotonic()
    write_json_exclusive(root / 'started.json', {'status': 'started', 'planSha256': expected_sha256,
                                               'externalDeadlineSeconds': 1800,
                                               'deadlineEnforcedHere': False})
    progress_stream = None
    completed_outputs = []
    try:
        output.mkdir(exist_ok=False)
        progress_stream = (root / 'progress.jsonl').open('x', encoding='utf-8')

        def progress(event, **fields):
            progress_stream.write(json.dumps({'event': event, 'elapsedSeconds': time.monotonic() - started, **fields}, ensure_ascii=False) + '\n')
            progress_stream.flush()

        # Imports and image work are deliberately below the explicit execution
        # boundary. Never call original bake_hd: it writes old assets and
        # extracts the already-processed live light field again.
        import numpy as np
        from PIL import Image
        Image.MAX_IMAGE_PIXELS = 250000000  # Same original known large-source allowance.
        spec = importlib.util.spec_from_file_location('palace58_original_orbit_baker', BAKER)
        baker = importlib.util.module_from_spec(spec)
        previous_bytecode = sys.dont_write_bytecode
        try:
            sys.dont_write_bytecode = True
            spec.loader.exec_module(baker)
        finally:
            sys.dont_write_bytecode = previous_bytecode
        if baker.COUNT != COUNT or baker.RADIUS != .45:
            raise ValueError('Original frame count or Globe radius changed')
        inputs = {row['role']: row for row in plan['inputs']}

        def read_field(role, limit=None):
            row = inputs[role]
            with Image.open(row['path']) as source:
                if list(source.size) != row['expectedNativeDimensions'] or source.format != row['expectedFormat']:
                    raise ValueError(f'Frozen source header differs: {role}')
                if source.getexif().get(274, 1) != 1:
                    raise ValueError(f'Unexpected orientation on an Earth source: {role}')
                if role == 'day' and source.mode != 'RGB':
                    raise ValueError('Original 16K day source must be RGB')
                if role in ('cloud', 'light') and source.mode not in ('L', 'RGB'):
                    raise ValueError(f'Unexpected scalar field mode: {role}/{source.mode}')
                native_mode, native_size = source.mode, list(source.size)
                if limit is not None and source.width > limit:
                    target = (limit, limit // 2)
                    # Same decoder hint + LANCZOS dimensions as original HD
                    # prefilter; this path is never used for the 4K endpoint.
                    source.draft('RGB' if role == 'day' else 'L', target)
                    source = source.resize(target, Image.Resampling.LANCZOS)
                if role in ('cloud', 'light') and source.mode == 'RGB':
                    source = source.getchannel('R')
                elif role == 'day' and source.mode != 'RGB':
                    source = source.convert('RGB')
                array = np.asarray(source)
                wanted = (limit, limit // 2) if limit and native_size[0] > limit else tuple(native_size)
                if array.dtype != np.uint8 or (array.shape[1], array.shape[0]) != wanted:
                    raise ValueError(f'Unexpected decoded/prefiltered source shape: {role}')
                progress('texture-read', role=role, nativeDimensions=native_size, nativeMode=native_mode,
                         sampledDimensions=[array.shape[1], array.shape[0]], channel='RGB' if role == 'day' else 'R-or-L',
                         prefilterLimit=limit, warmExtractionApplied=False)
                return array

        class LiveTextures(baker.NativeTextures):
            def __init__(self, limited=False):
                self.day = read_field('day', DAY_LIMIT if limited else None)
                self.cloud = read_field('cloud', FIELD_LIMIT if limited else None)
                self.night = read_field('light', FIELD_LIMIT if limited else None)

        def save_output(image, row):
            destination = output / row['file']
            with destination.open('xb') as stream:
                image.save(stream, format=row['format'], quality=row['quality'], method=row['method'])
            with Image.open(destination) as encoded:
                if list(encoded.size) != [row['width'], row['height']] or encoded.mode != row['mode'] or encoded.format != row['format']:
                    raise ValueError(f'Encoded output shape changed: {row["file"]}')
            receipt = {'file': row['file'], 'bytes': destination.stat().st_size, 'sha256': digest(destination),
                       'width': row['width'], 'height': row['height'], 'mode': row['mode'],
                       'format': row['format'], 'quality': row['quality'], 'method': row['method']}
            completed_outputs.append(receipt)
            progress('output-encoded', **receipt)

        textures = LiveTextures()
        frame = Image.new('RGBA', (ENDPOINT_SIZE, ENDPOINT_SIZE))
        for top in range(0, ENDPOINT_SIZE, STRIPE):
            bottom = min(top + STRIPE, ENDPOINT_SIZE)
            strip = baker.Globe(ENDPOINT_SIZE, top, bottom).render(textures, PALACE)
            frame.paste(strip, (0, top))
            strip.close()
            progress('endpoint-band', firstRow=top, lastRowExclusive=bottom)
        save_output(frame, plan['outputs'][0])
        frame.close()
        del textures, frame
        # Keep original memory separation: release full arrays before the
        # original 5400/4096 angular-bandwidth prefilter and 64-cell atlas.
        textures = LiveTextures(limited=True)
        atlas = Image.new('RGBA', (GRID * CELL, GRID * CELL))
        globe = baker.Globe(PROJECTION_SIZE)
        for sample in plan['journey']['route']['samples']:
            index = sample['index']
            if index in (0, COUNT - 1):
                source_path = Path(inputs['west']['path']) if index == 0 else output / ENDPOINT_NAME
                with Image.open(source_path) as endpoint:
                    if endpoint.size != (ENDPOINT_SIZE, ENDPOINT_SIZE) or endpoint.mode != 'RGBA' or endpoint.format != 'WEBP':
                        raise ValueError('Original endpoint interpolation requires exact 4096 RGBA WebP plates')
                    frame = endpoint.resize((CELL, CELL), Image.Resampling.LANCZOS)
            else:
                projected = globe.render(textures, sample['centre'])
                frame = projected.resize((CELL, CELL), Image.Resampling.LANCZOS)
                projected.close()
            atlas.paste(frame, ((index % GRID) * CELL, (index // GRID) * CELL))
            frame.close()
            progress('atlas-cell', index=index, progress=sample['progress'], centre=sample['centre'],
                     source='original-west-4k' if index == 0 else 'new-palace-4k' if index == COUNT - 1 else 'original-Globe/live-prefilter')
        save_output(atlas, plan['outputs'][1])
        atlas.close()
        del textures, atlas, globe
        verify_inputs(plan)
        manifest = {'version': 'palace58-orbit-output-v1', 'planSha256': expected_sha256,
                    'status': 'generated-awaiting-artifact-and-native-visual-acceptance',
                    'inputs': plan['inputs'], 'originalBaker': plan['originalBaker'], 'journey': plan['journey'],
                    'outputs': completed_outputs, 'sourceSelection': plan['sourceSelection'],
                    'elapsedSeconds': time.monotonic() - started, 'originalSourcesUnchanged': True,
                    'samePixelAB': False, 'visualAccepted': False, 'fullFilmAccepted': False, 'performanceAccepted': False,
                    'productionInstalled': False, 'networkRequests': 0}
        write_json_exclusive(root / 'manifest.json', manifest)
        write_json_exclusive(root / 'result.json', {'status': 'generated-not-accepted', 'planSha256': expected_sha256,
                                                   'manifestSha256': digest(root / 'manifest.json'),
                                                   'outputs': completed_outputs, 'elapsedSeconds': time.monotonic() - started})
        return {'status': 'generated-not-accepted', 'manifest': str(root / 'manifest.json'), 'outputs': completed_outputs}
    except BaseException as error:
        failure = {'status': 'incomplete-HOLD', 'planSha256': expected_sha256,
                   'errorType': type(error).__name__, 'error': str(error),
                   'elapsedSeconds': time.monotonic() - started, 'completedOutputs': completed_outputs,
                   'partialFilesPreserved': True, 'automaticRetry': False}
        try:
            write_json_exclusive(root / 'failure.json', failure)
        except BaseException as receipt_error:
            print(json.dumps({'failureReceiptUnavailable': str(receipt_error), 'failure': failure}), file=sys.stderr)
        raise
    finally:
        if progress_stream is not None:
            progress_stream.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--plan-dir', type=Path, default=DEFAULT_PLAN_DIR)
    parser.add_argument('--node', help='Exact Node executable for evaluating the actual journey source')
    parser.add_argument('--write-plan', action='store_true')
    parser.add_argument('--execute-plan', type=Path)
    parser.add_argument('--expected-sha256')
    args = parser.parse_args()
    if args.execute_plan:
        if not args.expected_sha256 or args.write_plan or args.plan_dir != DEFAULT_PLAN_DIR or args.node:
            parser.error('Execution requires only --execute-plan and --expected-sha256; it uses the frozen environment')
        result = execute_plan(args.execute_plan, args.expected_sha256)
    else:
        if args.expected_sha256:
            parser.error('--expected-sha256 is only valid with --execute-plan')
        if args.write_plan:
            plan_path = preparation_dir(args.plan_dir) / 'plan.json'
            if plan_path.exists() or plan_path.is_symlink():
                parser.error('Existing plan retained; do not repeat or overwrite planning in place')
            plan = plan_with_preflight_receipt(args.plan_dir, args.node, 'planner')
            result = write_plan(plan)
        else:
            evaluations = []
            plan = make_plan(args.plan_dir, args.node, evaluation_receipts=evaluations)
            result = {'plan': plan, 'preflight': {'nodeEvaluations': evaluations, 'rawOutputRetained': True}}
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
