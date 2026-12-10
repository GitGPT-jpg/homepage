"""Pure numeric and filesystem-boundary contracts; no network or image work."""
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('palace58_prepare_under_test', ROOT / 'build' / 'prepare-palace-regions.py')
PREP = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(PREP)
FIXTURE_PATH = ROOT / 'tests' / 'fixtures' / 'palace58-region-original-geometry.json'
FIXTURE = json.loads(FIXTURE_PATH.read_text())


class PalaceRegionPreparation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.plan = PREP.make_plan()
        PREP.LOGS.mkdir(parents=True, exist_ok=True)

    def test_original_baker_fixture_identity_and_original_source_unchanged(self):
        self.assertEqual(hashlib.sha256(FIXTURE_PATH.read_bytes()).hexdigest(), '7f57c265397fa397583e3a64895aee8285f99a357981e9b301bc63170295faaa')
        self.assertEqual(FIXTURE['source']['sha256'], PREP.BAKER_SHA256)
        self.assertEqual(PREP.digest(PREP.BAKER), PREP.BAKER_SHA256)
        self.assertEqual(PREP.BAKER.stat().st_size, 6600)

    def test_actual_wgs84_destination_and_four_original_native_output_sizes(self):
        self.assertEqual(self.plan['centreLatLon'], [39.915888888889, 116.39066666667])
        self.assertNotEqual(self.plan['centreLatLon'], [39.8837, 116.4066])
        self.assertNotEqual(self.plan['centreLatLon'][1], 116.3972)
        self.assertEqual([(row['spanKm'], row['width'], row['height']) for row in self.plan['spans']],
                         [(17, 1700, 1700), (88, 4096, 4096), (460, 4096, 4096), (2400, 4096, 4096)])
        self.assertIsNone(self.plan['coordinateProvenance']['precision'])
        self.assertEqual(self.plan['coordinateProvenance']['claimReferences'], 0)

    def test_original_numpy_geometry_and_all_integer_windows_match_independent_fixture(self):
        for actual, original in zip(self.plan['spans'], FIXTURE['rows']):
            for key, expected in [('width', original['width']), ('height', original['height']),
                                  ('wmtsEquivalentZoom', original['zoom']), ('nativeBounds', original['nativeBounds']),
                                  ('meshGridPointsPerAxis', original['gridPointsPerAxis']), ('meshQuads', original['meshQuads']),
                                  ('uncachedRequestCount', original['requests'])]:
                self.assertEqual(actual[key], expected, (actual['spanKm'], key))
            blocks = actual['sourceBlocks']
            for index, expected in [(0, original['firstBlock']), (-1, original['lastBlock'])]:
                self.assertEqual([blocks[index][key] for key in ['x', 'y', 'width', 'height']], expected)

    def test_scalar_projection_agrees_with_original_numpy_samples_without_claiming_pixel_acceptance(self):
        for original in FIXTURE['rows']:
            for index, (x, y) in enumerate(original['diagonalSamples']['xyOutputEdges']):
                px, py, _, _ = PREP.project_edge(PREP.CENTRE, original['spanKm'], original['width'], original['zoom'], x, y)
                self.assertLessEqual(abs(px - original['diagonalSamples']['nativeX'][index]), 2e-9)
                self.assertLessEqual(abs(py - original['diagonalSamples']['nativeY'][index]), 2e-9)

    def test_centre_north_up_and_pixel_edge_registration(self):
        for row in self.plan['spans']:
            n, z, span = row['width'], row['wmtsEquivalentZoom'], row['spanKm']
            cx, cy, lat, lon = PREP.project_edge(PREP.CENTRE, span, n, z, n / 2, n / 2)
            self.assertAlmostEqual(lat, PREP.CENTRE[0], places=12)
            self.assertAlmostEqual(lon, PREP.CENTRE[1], places=12)
            expected_x = (PREP.CENTRE[1] / 360 + .5) * 256 * 2 ** z
            self.assertAlmostEqual(cx, expected_x, places=8)
            self.assertLess(PREP.project_edge(PREP.CENTRE, span, n, z, n / 2, 0)[1], cy)
            self.assertGreater(PREP.project_edge(PREP.CENTRE, span, n, z, n, n / 2)[0], cx)

    def test_blocks_exactly_partition_native_rectangle_with_no_duplicate_cache_keys(self):
        keys = set()
        for row in self.plan['spans']:
            left, top, right, bottom = row['nativeBounds']
            blocks = row['sourceBlocks']
            self.assertEqual(sum(block['width'] * block['height'] for block in blocks), (right - left) * (bottom - top))
            self.assertEqual(len({(block['x'], block['y']) for block in blocks}), len(blocks))
            for block in blocks:
                self.assertTrue(left <= block['x'] < right and top <= block['y'] < bottom)
                self.assertTrue(0 < block['width'] <= 1280 and 0 < block['height'] <= 1280)
                self.assertLessEqual(block['x'] + block['width'], right)
                self.assertLessEqual(block['y'] + block['height'], bottom)
                self.assertNotIn(block['cacheFile'], keys)
                keys.add(block['cacheFile'])
        self.assertEqual(len(keys), 103)

    def test_wms_bbox_axis_order_and_adjacent_edges_keep_original_precision(self):
        row = self.plan['spans'][2]
        first, next_block = row['sourceBlocks'][:2]
        a, b = ([float(value) for value in block['bboxEPSG3857'].split(',')] for block in [first, next_block])
        self.assertLess(a[0], a[2]);self.assertLess(a[1], a[3])
        self.assertEqual(a[2], b[0]);self.assertEqual(a[1], b[1]);self.assertEqual(a[3], b[3])
        self.assertTrue(all(len(value.split('.')[1]) == 7 for value in first['bboxEPSG3857'].split(',')))

    def test_native_matrix_domain_source_halo_and_partial_last_mesh_cell(self):
        for row in self.plan['spans']:
            size, zoom, span = row['width'], row['wmtsEquivalentZoom'], row['spanKm']
            grid = [*range(0, size, 32), size]
            points = [PREP.project_edge(PREP.CENTRE, span, size, zoom, x, y) for y in grid for x in grid]
            left, top, right, bottom = row['nativeBounds']
            self.assertEqual(left, math.floor(min(p[0] for p in points)) - 3)
            self.assertEqual(top, math.floor(min(p[1] for p in points)) - 3)
            self.assertEqual(right, math.ceil(max(p[0] for p in points)) + 3)
            self.assertEqual(bottom, math.ceil(max(p[1] for p in points)) + 3)
            self.assertGreaterEqual(left, 0);self.assertGreaterEqual(top, 0)
            self.assertLessEqual(right, 256 * 2 ** zoom);self.assertLessEqual(bottom, 256 * 2 ** zoom)
        self.assertEqual([*range(0, 1700, 32), 1700][-2:], [1696, 1700])

    def test_request_pixel_and_memory_budgets_are_explicit_planning_not_measured_results(self):
        budget = self.plan['budget']
        self.assertEqual(budget['uncachedHttpRequests'], 103)
        self.assertEqual(budget['maximumHttpAttemptsUnderOriginalPerBlockRetryPolicy'], 412)
        self.assertEqual(budget['serialNominalTimeoutArithmeticSeconds'], 37801)
        self.assertIsNone(budget['networkHardWallDeadlineFromUrlopenSeconds'])
        self.assertFalse(self.plan['source']['originalRequestPolicy']['timeoutIsWholeResponseDeadline'])
        self.assertEqual(self.plan['executionControl']['plannedExternalProcessDeadlineSeconds'], 1800)
        self.assertEqual(budget['nativePixels'], 139489232)
        self.assertEqual(budget['outputPixels'], 53221648)
        self.assertEqual(budget['meshQuads'], 52068)
        self.assertEqual(budget['sourceCacheRgbaUncompressedBasisBytes'], 557956928)
        self.assertEqual(budget['peakRasterPlanningSubtotalBytes'], 594388576)
        self.assertEqual(self.plan['httpRequestsPerformed'], 0);self.assertEqual(self.plan['imagesGenerated'], 0)
        for field in ['cpuSeconds', 'actualRssBytes', 'downloadBytes', 'encodedOutputBytes']:
            self.assertIsNone(budget[field])
        self.assertFalse(self.plan['source']['currentEndpointDatasetIdentityVerified'])

    def test_worker_policy_changes_only_budget_not_source_coordinates_or_images(self):
        one = PREP.span_plan(460, 1)
        six = PREP.span_plan(460, 6)
        self.assertEqual(one['nativeBounds'], six['nativeBounds']);self.assertEqual(one['sourceBlocks'], six['sourceBlocks'])
        self.assertEqual(one['width'], six['width']);self.assertEqual(one['height'], six['height'])
        self.assertGreater(six['memoryModel']['subtotalBeforeEncoderAndPythonBytes'], one['memoryModel']['subtotalBeforeEncoderAndPythonBytes'])
        for workers in [0, 7, 1.5, True, '1']:
            with self.assertRaises(ValueError):PREP.span_plan(460, workers)

    def test_outputs_can_only_use_new_isolated_logs_names_and_never_old_assets_or_manifest(self):
        self.assertEqual(PREP.preparation_dir(PREP.DEFAULT_PLAN_DIR), PREP.DEFAULT_PLAN_DIR.resolve())
        for bad in [ROOT / 'assets' / 'journey' / 'hd', ROOT / 'manifest.json', PREP.LOGS, PREP.LOGS / 'existing', PREP.LOGS / 'palace58-region-preparation-01' / 'nested']:
            with self.assertRaises(ValueError):PREP.preparation_dir(bad)
        self.assertTrue(all(row['file'].startswith('palace-') for row in self.plan['spans']))
        self.assertNotIn('beijing-', json.dumps(self.plan['paths']))
        self.assertEqual(self.plan['paths']['newManifest'], str(PREP.DEFAULT_PLAN_DIR.resolve() / 'manifest.json'))

    def test_changed_original_source_and_invalid_projection_cannot_be_planned(self):
        with mock.patch.object(PREP, 'BAKER_SHA256', '0' * 64):
            with self.assertRaisesRegex(ValueError, 'source identity changed'):PREP.make_plan()
        for span in [0, 18, 17.0, True]:
            with self.assertRaises(ValueError):PREP.span_plan(span)
        with self.assertRaises(ValueError):PREP.project_edge((0, 0), 20000, 1000, 8, 0, 0)
        with self.assertRaises(ValueError):PREP.project_edge((89, 0), 17, 1700, 14, 850, 850)

    def test_existing_empty_or_populated_outputs_and_cache_are_rejected_without_reuse(self):
        with tempfile.TemporaryDirectory(prefix='palace58-region-preparation-test-', dir=PREP.LOGS) as directory:
            root = Path(directory)
            images, cache = PREP.unused_execution_paths(root)
            self.assertEqual(images, root / 'images');self.assertEqual(cache, root / 'eox-2016-source-blocks')
            self.assertEqual(list(root.iterdir()), [])
            for name in ['images', 'eox-2016-source-blocks', 'started.json', 'manifest.json', 'result.json', 'failure.json']:
                path = root / name
                if '.' in name:path.write_text('owned test sentinel')
                else:path.mkdir()
                with self.assertRaises(ValueError):PREP.unused_execution_paths(root)
                self.assertTrue(path.exists())
                if path.is_dir():path.rmdir()
                else:path.unlink()

    def test_symlink_root_parents_plan_and_dangling_children_are_rejected(self):
        with tempfile.TemporaryDirectory(prefix='palace58-region-preparation-test-', dir=PREP.LOGS) as directory:
            root = Path(directory)
            child = root / 'images';child.symlink_to(root / 'nonexistent-image-target', target_is_directory=True)
            with self.assertRaises(ValueError):PREP.unused_execution_paths(root)
            self.assertTrue(child.is_symlink());child.unlink()
            plan_link = root / 'plan.json';plan_link.symlink_to(root / 'nonexistent-plan-target')
            with self.assertRaises(ValueError):PREP.reject_symlink_path(plan_link)
            alias = root / 'logs-alias';alias.symlink_to(root, target_is_directory=True)
            with self.assertRaises(ValueError):PREP.reject_symlink_path(alias / 'palace58-region-preparation-future')
            with mock.patch.object(PREP, 'LOGS', alias):
                with self.assertRaises(ValueError):PREP.preparation_dir(alias / 'palace58-region-preparation-future')
            with self.assertRaises(ValueError):PREP.preparation_dir(root / '..' / root.name)


if __name__ == '__main__':
    unittest.main(verbosity=2)
