"""Tiny synthetic CPU tests only; no production image decoding or browser."""
import importlib.util
import json
import copy
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest import mock

from PIL import Image

spec = importlib.util.spec_from_file_location("palace_compare", Path(__file__).resolve().parents[1] / "build/compare-palace-visual.py")
comparison = importlib.util.module_from_spec(spec)
spec.loader.exec_module(comparison)


def rectangle(left, top, width, height):
    return {"left": left, "top": top, "right": left + width, "bottom": top + height, "width": width, "height": height}


def height_fixture(device):
    # Frozen19.5 geometry preceding this acceptance implementation. No call to
    # the budget being tested is used to generate a passing photo size.
    row = device["name"] == "mobile-landscape"
    p = rectangle(153.46103317779915, 90.08792312476177, 537.0779336444017, 216.88407687523824) if row else rectangle(42.57757994717565, 146.3056, 1194.8448401056487, 482.5050591764458)
    title_size, english_size, note_size = (48, 18, 13) if row else (64.8, 21.12, 14.72)
    title_height = title_size * 1.1
    title_width = title_height * 1917.333 / 1073.238
    english_line = english_size * 1.38
    caption_height = 61.8 if row else 117.4256
    caption = rectangle(device["width"] * .05, p["top"] - 14 - caption_height, device["width"] * .9 if row else 400, caption_height)
    return {"photoRect": p, "caption": caption, "englishSize": english_size,
            "englishRect": rectangle(caption["left"] + title_width + 16.88 if row else caption["left"], caption["top"] + 9 + (title_height - english_line) / 2 if row else caption["bottom"] - english_line, caption["width"] - title_width - 16.88 if row else 400, english_line),
            "art": {"rect": rectangle(caption["left"], caption["top"] + 9, title_width, title_height)},
            "note": rectangle(device["width"] * .05, p["bottom"] + 14, 280, note_size * 1.65 * (1 + .84)),
            "typography": {"titleSize": title_size, "titleLineHeight": title_height, "englishSize": english_size, "englishLineHeight": english_line,
                           "englishLetterSpacing": english_size * .19, "englishPaddingTop": 0 if row else 8, "ruleHeight": 1, "ruleMarginBottom": 8,
                           "noteSize": note_size, "noteLineHeight": note_size * 1.65, "secondaryNoteSize": note_size * .84, "secondaryNoteLineHeight": note_size * .84 * 1.65,
                           "captionDisplay": "grid" if row else "block", "columnGap": 16.88 if row else None, "revealOffset": 0}}


def plan_policy():
    return {"version": comparison.EXPECTED_POLICY_VERSION, "thresholds": comparison.EXPECTED_THRESHOLDS,
            "devices": comparison.EXPECTED_DEVICES, "heightLimitedFill": comparison.EXPECTED_HEIGHT_LIMITED_FILL,
            "states": [{"t": t, "kind": kind} for t, kind in comparison.EXPECTED_STATES]}


class PalaceVisualContractTests(unittest.TestCase):
    def test_original_color_brightness_and_detail_thresholds_are_strict(self):
        valid = {"referenceMinimumAlpha": 255, "actualMinimumAlpha": 255, "meanRgbDelta": 0, "luminanceRatio": 1, "edgeRetention": 1}
        self.assertEqual(comparison.photographic_issues(valid, core=True), [])
        for key, value, issue in [("meanRgbDelta", 18, "source-color-difference"), ("luminanceRatio", .86, "source-brightness-not-preserved"),
                                  ("luminanceRatio", 1.15, "source-brightness-not-preserved"), ("edgeRetention", .70, "architectural-detail-not-preserved"),
                                  ("meanRgbDelta", float("nan"), "source-color-difference"), ("actualMinimumAlpha", 254, "opaque-source-or-screenshot-patch-incomplete")]:
            with self.subTest(key=key, value=value):
                record = {**valid, key: value}
                self.assertIn(issue, comparison.photographic_issues(record, core=True))

    def test_actual_pixel_delta_uses_all_unmasked_rgb_samples(self):
        reference = Image.new("RGBA", (2, 2), (200, 200, 200, 255))
        actual = Image.new("RGBA", (2, 2), (218, 218, 218, 255))
        metrics = comparison.image_metrics(reference, actual)
        self.assertEqual(metrics["samples"], 4)
        self.assertEqual(metrics["meanRgbDelta"], 18)
        self.assertIn("source-color-difference", comparison.photographic_issues(metrics))

    def test_stage_evidence_records_far_snow_and_detects_warm_invasion(self):
        stage = Image.new("RGBA", (4, 4), (0, 0, 0, 0))
        stage.putpixel((0, 0), (255, 196, 106, 100))
        stage.putpixel((1, 1), (255, 196, 106, 100))
        stage.putpixel((2, 2), (237, 246, 255, 80))
        result = comparison.stage_evidence(stage, {"left": 1, "top": 1, "right": 3, "bottom": 3}, {"dpr": 1})
        self.assertEqual(result["warmPixelsInsideProtection"], 1)
        self.assertEqual(result["warmPixelsOutsideProtection"], 1)
        self.assertEqual(result["snowPixelsInsideProtection"], 1)
        self.assertIn("does not identify particle depth", result["snowLimit"])

    def test_unclosed_trials_prevent_any_image_decode(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            policy = plan_policy()
            (root / "plan.json").write_text(json.dumps({"policy": policy}))
            (root / "trials.json").write_text(json.dumps([]))
            with mock.patch.object(comparison.Image, "open", side_effect=AssertionError("No decode before closure")) as image_open:
                with self.assertRaisesRegex(ValueError, "must close"):
                    comparison.compare(root)
                image_open.assert_not_called()

    def test_javascript_and_python_frozen_four_device_policies_agree(self):
        module = (Path(__file__).resolve().parents[1] / "build/palace-visual.mjs").as_uri()
        command = [os.environ.get("PALACE_CONTRACT_NODE", "node"), "--input-type=module", "-e",
                   "import {PALACE_VISUAL_POLICY} from " + json.dumps(module) + ";process.stdout.write(JSON.stringify(PALACE_VISUAL_POLICY));"]
        process = subprocess.run(command, capture_output=True, text=True, timeout=20, check=True)
        policy = json.loads(process.stdout)
        for key, expected in plan_policy().items():
            self.assertEqual(policy[key], expected, key)
        self.assertEqual(comparison.EXPECTED_DEVICES[:2], [{"name": "desktop", "width": 1440, "height": 900, "dpr": 2, "key": "wide"},
                                                        {"name": "mobile", "width": 390, "height": 844, "dpr": 3, "key": "axis"}])
        self.assertEqual(comparison.EXPECTED_THRESHOLDS["photoMinimumViewportWidth"], .97)

    def test_added_cases_use_frozen_conservative_height_budget_and_reject_underfill(self):
        for device in comparison.EXPECTED_DEVICES[2:]:
            info = height_fixture(device)
            result = comparison.height_limited_budget(info, device, 19.5)
            self.assertEqual(result["issues"], [])
            self.assertLess(info["photoRect"]["width"], device["width"] * .97)
            for delta in (-2, 2):
                changed = copy.deepcopy(info)
                changed["photoRect"]["width"] += delta
                self.assertIn("photo-does-not-fill-frozen-height-budget", comparison.height_limited_budget(changed, device, 19.5)["issues"])
            narrower_ink = copy.deepcopy(info)
            narrower_ink["englishRect"]["width"] = 20
            narrower_ink["englishRect"]["right"] = narrower_ink["englishRect"]["left"] + 20
            self.assertEqual(comparison.height_limited_budget(narrower_ink, device, 19.5)["expectedWidth"], result["expectedWidth"], "actual ink width cannot replace the1em+spacing line budget")

    def test_added_cases_fail_missing_actual_type_reduced_text_and_complete_photo_overlap(self):
        for device in comparison.EXPECTED_DEVICES[2:]:
            info = height_fixture(device)
            missing = copy.deepcopy(info)
            del missing["typography"]
            self.assertIn("height-fill-actual-typography-missing", comparison.height_limited_budget(missing, device, 19.5)["issues"])
            for key in ("titleSize", "englishSize", "englishLineHeight", "englishLetterSpacing", "noteSize", "secondaryNoteLineHeight"):
                changed = copy.deepcopy(info)
                changed["typography"][key] *= .8
                self.assertIn("height-fill-original-typography:" + key, comparison.height_limited_budget(changed, device, 19.5)["issues"])
            overlap = copy.deepcopy(info)
            overlap["englishRect"] = rectangle(info["photoRect"]["left"], info["photoRect"]["top"] - .1, 80, .2)
            self.assertIn("height-fill-complete-photo-overlap:english", comparison.height_limited_budget(overlap, device, 19.5)["issues"])

    def test_original_two_closed_trials_do_not_allow_decoding_before_both_new_trials_close(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "plan.json").write_text(json.dumps({"policy": plan_policy()}))
            closure = {"passed": True, "serverErrors": [], "closure": {"browser": {"closed": True}, "server": {"closed": True}}}
            (root / "trials.json").write_text(json.dumps([{"device": d, "closure": closure} for d in comparison.EXPECTED_DEVICES[:2]]))
            with mock.patch.object(comparison.Image, "open", side_effect=AssertionError("No decode before all four close")) as image_open:
                with self.assertRaisesRegex(ValueError, "must close"):
                    comparison.compare(root)
                image_open.assert_not_called()

    def test_altered_height_budget_is_rejected_before_any_decoding(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            policy = copy.deepcopy(plan_policy())
            policy["heightLimitedFill"]["englishAdvanceUpperBoundEm"] = .5
            (root / "plan.json").write_text(json.dumps({"policy": policy}))
            with mock.patch.object(comparison.Image, "open", side_effect=AssertionError("No decode for a changed policy")) as image_open:
                with self.assertRaisesRegex(ValueError, "height-budget policy changed"):
                    comparison.compare(root)
                image_open.assert_not_called()


if __name__ == "__main__":
    unittest.main(verbosity=2)
