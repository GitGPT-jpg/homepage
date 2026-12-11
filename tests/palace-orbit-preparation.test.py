#!/usr/bin/env python3
"""Small geometry/path contracts only: no image/network/generation execution."""
import base64
import importlib.util
import json
import math
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'build' / 'prepare-palace-orbit.py'
modules_before = set(sys.modules)
spec = importlib.util.spec_from_file_location('palace_orbit_plan_test', SCRIPT)
planner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(planner)
modules_added = set(sys.modules) - modules_before


def reference_table():
    start, end = planner.unit(planner.START), planner.unit(planner.PALACE)
    return {'nodeVersion': 'v22.23.5', 'from': {'lat': planner.START[0], 'lon': planner.START[1], 'zone': 'America/Santiago'},
            'to': {'lat': planner.PALACE[0], 'lon': planner.PALACE[1], 'zone': 'Asia/Shanghai'},
            'angle': planner.angular_distance(start, end),
            'samples': [{'index': i, 'progress': i / 63,
                         'centre': planner.reference_route(i / 63),
                         'vector': planner.unit(planner.reference_route(i / 63))} for i in range(64)]}


class OrbitPreparationTests(unittest.TestCase):
    def test_import_has_no_image_or_numeric_decoder_dependency(self):
        self.assertFalse(any(n == 'numpy' or n.startswith('numpy.') or n == 'PIL' or n.startswith('PIL.') for n in modules_added))

    def test_original_baker_identity_is_exact_and_not_a_copied_shader(self):
        self.assertEqual(planner.digest(ROOT / 'tools' / 'bake-flight-orbit.py'),
                         '6c7304e62d23656787ce4d738e830aa2ac78dd2828dcb4e99c244019ec476639')

    def test_actual_javascript_route_provides_all_64_unmodified_cameras(self):
        node = planner.node_executable(os.environ.get('NODE_BINARY'))
        route, geometry, sha = planner.read_actual_route(node)
        self.assertEqual(len(route['samples']), 64)
        self.assertEqual(sha, planner.digest(ROOT / 'assets' / 'atmosphere' / 'journey-path.js'))
        self.assertEqual(route['samples'][0]['centre'], [-33.417, -70.607])
        self.assertEqual(route['samples'][-1]['centre'], [39.915888888889, 116.39066666667])
        self.assertEqual(geometry['seamCrossings'], 1)
        self.assertLessEqual(geometry['maxAngularProgressErrorRadians'], 2e-12)

    def test_exact_original_output_dimensions_and_existing_prefilter_bound(self):
        self.assertEqual((planner.COUNT, planner.CELL, planner.GRID), (64, 768, 8))
        self.assertEqual((planner.GRID * planner.CELL, planner.ENDPOINT_SIZE, planner.PROJECTION_SIZE, planner.STRIPE),
                         (6144, 4096, 1024, 96))
        self.assertEqual((planner.DAY_LIMIT, planner.FIELD_LIMIT), (5400, 4096))
        self.assertEqual((planner.ENDPOINT_NAME, planner.ATLAS_NAME), ('earth-palace-4k.webp', 'earth-palace-turn-hd.webp'))

    def test_reference_geometry_is_same_plane_monotone_and_crosses_seam_once(self):
        row = planner.validate_route_table(reference_table())
        self.assertEqual(row['count'], 64)
        self.assertEqual(row['seamCrossings'], 1)
        self.assertLess(row['maxGreatCirclePlaneError'], 2e-12)
        self.assertLess(row['maxUnitError'], 2e-12)

    def test_old_temple_destination_cannot_be_presented_as_palace(self):
        route = reference_table()
        route['to']['lat'], route['to']['lon'] = 39.8837, 116.4066
        with self.assertRaisesRegex(ValueError, 'Palace anchor'):
            planner.validate_route_table(route)

    def test_old_atlantic_camera_and_extra_easing_are_rejected(self):
        route = reference_table()
        i = 25
        p = i / 63
        u = p * p * (3 - 2 * p)
        route['samples'][i]['centre'] = [planner.START[0] + (planner.PALACE[0] - planner.START[0]) * u + 37 * math.sin(math.pi * u) ** 2,
                                         planner.START[1] + (planner.PALACE[1] - planner.START[1]) * u]
        route['samples'][i]['vector'] = planner.unit(route['samples'][i]['centre'])
        with self.assertRaisesRegex(ValueError, 'spherical arc'):
            planner.validate_route_table(route)
        eased = reference_table()
        eased['samples'][i]['progress'] = u
        with self.assertRaisesRegex(ValueError, 'no added easing'):
            planner.validate_route_table(eased)

    def test_missing_reordered_or_nonfinite_frames_fail_geometry(self):
        for change in ('missing', 'reordered', 'nan'):
            with self.subTest(change=change):
                route = reference_table()
                if change == 'missing':
                    route['samples'].pop()
                elif change == 'reordered':
                    route['samples'][4], route['samples'][5] = route['samples'][5], route['samples'][4]
                else:
                    route['samples'][4]['centre'][0] = float('nan')
                with self.assertRaises(ValueError):
                    planner.validate_route_table(route)

    def test_progress_clamps_at_exact_endpoints_and_invalid_arcs_fail(self):
        self.assertEqual(planner.reference_route(-1), list(planner.START))
        self.assertEqual(planner.reference_route(2), list(planner.PALACE))
        for value in (float('nan'), float('inf'), True, '0.5'):
            with self.assertRaises(ValueError):
                planner.reference_route(value)
        for start, end in [((0, 0), (0, 0)), ((0, 0), (0, 180)), ((91, 0), (0, 1))]:
            with self.assertRaises(ValueError):
                planner.reference_route(.5, start, end)

    def test_budget_accounts_native_full_sources_and_original_rgba_output(self):
        budget = planner.memory_budget()
        self.assertEqual(budget['fullDecodedTextureArraysBytes'], 469762048)
        self.assertEqual(budget['endpointRgbaBytes'], 67108864)
        self.assertEqual(budget['atlasRgbaBytes'], 150994944)
        self.assertEqual(budget['atlasPrefilteredTextureArraysBytes'], 60517216)
        self.assertEqual(budget['outputRgbaUncompressedBasisBytes'], 218103808)
        self.assertIsNone(budget['actualPeakRssBytes'])
        self.assertIsNone(budget['cpuSeconds'])

    def test_only_new_logs_output_and_absent_execution_children_are_accepted(self):
        with tempfile.TemporaryDirectory() as temporary:
            logs = Path(temporary) / 'logs'
            logs.mkdir()
            with patch.object(planner, 'LOGS', logs):
                root = logs / 'palace58-orbit-preparation-unit'
                root.mkdir()
                self.assertEqual(planner.unused_execution_paths(root), root / 'images')
                for name in ('images', 'execute-preflight.json', 'started.json', 'progress.jsonl', 'manifest.json', 'result.json', 'failure.json'):
                    with self.subTest(name=name):
                        target = root / name
                        target.mkdir() if name == 'images' else target.write_text('retained evidence')
                        with self.assertRaisesRegex(ValueError, 'no reuse or overwrite'):
                            planner.unused_execution_paths(root)
                        target.rmdir() if target.is_dir() else target.unlink()
                for bad in (logs / 'other', Path(temporary) / 'palace58-orbit-preparation-unit'):
                    with self.assertRaises(ValueError):
                        planner.preparation_dir(bad)

    def test_symlink_and_parent_traversal_paths_are_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            base = Path(temporary)
            real = base / 'real'
            real.mkdir()
            linked = base / 'linked'
            linked.symlink_to(real, target_is_directory=True)
            with self.assertRaisesRegex(ValueError, 'Symlink'):
                planner.reject_symlink_path(linked / 'child')
            with self.assertRaisesRegex(ValueError, 'Parent traversal'):
                planner.reject_symlink_path(real / '..' / 'other')

    def test_plan_and_output_receipts_never_overwrite_existing_bytes(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / 'record.json'
            planner.write_json_exclusive(path, {'status': 'planned-not-executed'})
            before = path.read_bytes()
            with self.assertRaises(FileExistsError):
                planner.write_json_exclusive(path, {'status': 'forged'})
            self.assertEqual(path.read_bytes(), before)

    def test_source_freeze_reads_bytes_and_rejects_alias_without_decoding(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / 'not-an-image.dat'
            source.write_bytes(b'exact source bytes; never decoded by source freeze')
            policy = (('test', 'not-an-image.dat', (1, 1), 'TEST'),)
            with patch.object(planner, 'SOURCES', policy):
                rows = planner.source_inputs(root)
            self.assertEqual(rows[0]['sha256'], planner.digest(source))
            self.assertFalse(rows[0]['dimensionsVerifiedByThisPlan'])
            alias = root / 'alias.dat'
            alias.symlink_to(source)
            with patch.object(planner, 'SOURCES', (('test', 'alias.dat', (1, 1), 'TEST'),)):
                with self.assertRaisesRegex(ValueError, 'Symlink'):
                    planner.source_inputs(root)

    def test_recorded_undici_warning_is_preserved_exactly_with_successful_geometry(self):
        warning = (b'(node:6) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.\n'
                   b'(Use `node --trace-warnings ...` to show where the warning was created)\n')
        self.assertEqual(planner.hashlib.sha256(warning).hexdigest(),
                         'e0cb71fe601c6aa0bc77d1c72b7de24eb689cec9d73775860edf39dc4fa5755c')
        stdout = json.dumps(reference_table()).encode()
        route, geometry, receipt = planner.assess_route_response(0, stdout, warning, 'source-sha', 'source-sha')
        self.assertEqual(route['samples'][63]['centre'], list(planner.PALACE))
        self.assertEqual(geometry['count'], 64)
        self.assertEqual(receipt['warningClassification'], 'exact-reviewed-UNDICI-EHPA-warning')
        self.assertEqual(base64.b64decode(receipt['stderrBase64']), warning)
        self.assertEqual(base64.b64decode(receipt['stdoutBase64']), stdout)
        self.assertFalse(receipt['warningsSuppressedOrFiltered'])

    def test_unknown_extra_or_repeated_stderr_is_not_hidden_by_known_warning(self):
        known = (b'(node:123) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.\n'
                 b'(Use `node --trace-warnings ...` to show where the warning was created)\n')
        for stderr in [b'security notice\n', known + b'extra notice\n', known + known, known.replace(b'UNDICI-EHPA', b'OTHER')]:
            with self.subTest(stderr=stderr):
                with self.assertRaises(planner.RouteEvaluationError) as caught:
                    planner.assess_route_response(0, json.dumps(reference_table()).encode(), stderr, 'sha', 'sha')
                receipt = caught.exception.receipt
                self.assertEqual(receipt['warningClassification'], 'unknown-or-additional-stderr')
                self.assertEqual(base64.b64decode(receipt['stderrBase64']), stderr)

    def test_nonzero_exit_and_source_change_fail_with_complete_raw_receipt(self):
        stdout = json.dumps(reference_table()).encode()
        for returncode, before, after in [(1, 'same', 'same'), (0, 'old', 'new'), (None, 'same', 'same'), (0, 'old', None)]:
            with self.subTest(returncode=returncode, after=after):
                with self.assertRaises(planner.RouteEvaluationError) as caught:
                    planner.assess_route_response(returncode, stdout, b'', before, after)
                receipt = caught.exception.receipt
                self.assertEqual(receipt['returncode'], returncode)
                self.assertEqual(receipt['journeySha256Before'], before)
                self.assertEqual(receipt['journeySha256After'], after)
                self.assertEqual(base64.b64decode(receipt['stdoutBase64']), stdout)

    def test_invalid_json_or_utf8_cannot_become_geometry_success(self):
        for stdout, stderr in [(b'{}', b''), (b'{', b''), (b'\xff', b''), (json.dumps(reference_table()).encode(), b'\xff')]:
            with self.subTest(stdout=stdout[:5], stderr=stderr):
                with self.assertRaises(planner.RouteEvaluationError) as caught:
                    planner.assess_route_response(0, stdout, stderr, 'same', 'same')
                self.assertEqual(base64.b64decode(caught.exception.receipt['stdoutBase64']), stdout)
                self.assertEqual(base64.b64decode(caught.exception.receipt['stderrBase64']), stderr)

    def test_dynamic_warning_pid_is_receipt_only_and_cannot_change_the_plan(self):
        route = reference_table()
        geometry = planner.validate_route_table(route)
        receipts = []
        def fake_route(node, journey=planner.JOURNEY, evaluation_receipts=None):
            index = len(receipts) + 1
            warning = (f'(node:{index}) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.\n'
                       '(Use `node --trace-warnings ...` to show where the warning was created)\n').encode()
            _, _, record = planner.assess_route_response(0, json.dumps(route).encode(), warning, 'journey-sha', 'journey-sha')
            receipts.append(record)
            evaluation_receipts.append(record)
            return route, geometry, 'journey-sha'
        with patch.object(planner, 'read_actual_route', side_effect=fake_route), patch.object(planner, 'source_inputs', return_value=[]):
            a, b = [], []
            first = planner.make_plan(evaluation_receipts=a)
            second = planner.make_plan(evaluation_receipts=b)
        self.assertEqual(first, second)
        self.assertNotEqual(a[0]['stderrUtf8'], b[0]['stderrUtf8'])
        self.assertNotIn('stderrUtf8', json.dumps(first))
        self.assertNotIn('node:1', json.dumps(first))

    def test_preflight_receipt_is_exclusive_and_retains_failed_child_before_raise(self):
        with tempfile.TemporaryDirectory() as temporary:
            logs = Path(temporary) / 'logs'
            logs.mkdir()
            root = logs / 'palace58-orbit-preparation-test'
            def failed_plan(plan_dir, node, evaluation_receipts=None):
                try:
                    planner.assess_route_response(1, b'partial original stdout', b'actual error', 'old-sha', 'new-sha')
                except planner.RouteEvaluationError as error:
                    evaluation_receipts.append(error.receipt)
                    raise
            with patch.object(planner, 'LOGS', logs), patch.object(planner, 'make_plan', side_effect=failed_plan) as make:
                with self.assertRaises(planner.RouteEvaluationError):
                    planner.plan_with_preflight_receipt(root, 'unused-node', 'planner')
                receipt = json.loads((root / 'planner-preflight.json').read_text())
                self.assertEqual(receipt['status'], 'failed-HOLD')
                self.assertEqual(base64.b64decode(receipt['nodeEvaluations'][0]['stdoutBase64']), b'partial original stdout')
                with self.assertRaises(FileExistsError):
                    planner.plan_with_preflight_receipt(root, 'unused-node', 'planner')
                self.assertEqual(make.call_count, 1, 'an existing receipt must prevent a second evaluation')


if __name__ == '__main__':
    unittest.main(verbosity=2)
