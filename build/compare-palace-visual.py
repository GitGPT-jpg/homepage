"""Compare native screenshots and post-first-PNG reference crops, after closure.

This comparator retains the original temple color/brightness/detail thresholds.
It never edits a photograph, changes a mask/ROI after seeing results, or turns
finite seek screenshots into a claim about continuous playback or real-GPU FPS.
"""

import hashlib
import json
import math
from pathlib import Path
import sys

from PIL import Image, ImageChops


EXPECTED_THRESHOLDS = {
    "meanRgbDeltaExclusive": 18,
    "luminanceRatioMinExclusive": .86,
    "luminanceRatioMaxExclusive": 1.15,
    "edgeRetentionMinExclusive": .70,
    "sourceEdgeToleranceCss": .5,
    "aspectErrorExclusive": .003,
    "subjectMinimumNativePixels": 180,
    "photoMinimumViewportWidth": .97,
    "captionGapMaximumViewportHeight": .09,
    "colophonGapMaximumViewportHeight": .04,
    "transitionSourceContributionMinExclusive": .5,
}
EXPECTED_STATES = [(17.5, "transition-earth"), (17.8, "transition-photo"), (18.08, "transition-photo"),
                   (19.5, "tableau"), (20.3, "tableau"), (20.8, "tableau"),
                   (21.86, "transition-photo"), (22.1, "transition-photo"),
                   (22.42, "transition-earth"), (22.96, "transition-earth")]
EXPECTED_DEVICES = [{"name": "desktop", "width": 1440, "height": 900, "dpr": 2, "key": "wide"},
                    {"name": "mobile", "width": 390, "height": 844, "dpr": 3, "key": "axis"},
                    {"name": "desktop-compact", "width": 1280, "height": 720, "dpr": 1, "key": "wide", "fillPolicy": "height-budget-v1"},
                    {"name": "mobile-landscape", "width": 844, "height": 390, "dpr": 3, "key": "wide", "fillPolicy": "height-budget-v1"}]
EXPECTED_POLICY_VERSION = "palace58-native-visual-v2-height-budget"
EXPECTED_HEIGHT_LIMITED_FILL = {
    "version": "palace58-complete-source-height-budget-v1", "deviceNames": ["desktop-compact", "mobile-landscape"],
    "maximumSourceWidthFraction": .99, "maximumSourceHeightFraction": .69, "verticalFreeSpaceBias": .57, "marginCss": 12, "pointerFraction": .004, "revealTravelCss": 16,
    "titleViewBoxSize": [1917.333, 1073.238], "titleLineHeight": 1.1,
    "titleDesktop": {"min": 48, "width": .07, "height": .09, "max": 88}, "titleMobile": {"min": 38, "width": .15, "height": .074, "max": 74},
    "englishDesktop": {"min": 18, "width": .0165, "max": 28, "lineHeight": 1.38, "letterSpacing": .19},
    "englishMobile": {"min": 13, "width": .039, "max": 18, "lineHeight": 1.45, "letterSpacing": .115},
    "englishAdvanceUpperBoundEm": 1, "englishWords": ["BEIJING", "·", "FORBIDDEN", "CITY"], "captionWidthFraction": .9,
    "ruleHeightCss": 1, "ruleMarginBottomCss": 8, "stackEnglishPaddingCss": 8, "columnGap": {"min": 16, "width": .02, "max": 24},
    "rowMaximumHeight": 500, "rowMinimumAspect": 1, "captionGap": {"min": 14, "height": .018, "max": 20}, "noteGapCss": 14,
    "noteDesktop": {"min": 13, "width": .0115, "max": 19}, "noteMobile": {"min": 12, "height": .0185, "max": 17},
    "noteLineHeight": 1.65, "secondaryNoteScale": .84,
    "opticalPush": {"startScale": .965, "scaleDelta": .035, "earlyFraction": .86, "earlyStart": 17.52, "earlyEnd": 18.08, "lateStart": 18.08, "lateEnd": 21.86},
    "computedStyleToleranceCss": .01,
    "meaning": "Additional short viewports must fill the independently calculated safe complete-source box at the original optical progress, with actual original-size text and exact pointer/reveal reserves. The original two devices retain the unchanged97% viewport-width requirement.",
}
EXPECTED_REGIONS = {
    "wide": {"core": [.25, .32, .72, .67], "left-palace-group": [.02, .32, .23, .56],
             "right-palace-group": [.76, .32, .98, .56], "courtyard": [.42, .63, .58, .80]},
    "axis": {"core": [.17, .17, .92, .60], "upper-axis": [.31, .07, .70, .28],
             "courtyard": [.23, .60, .80, .76], "foreground-gate": [.18, .79, .90, .97]},
}


def finite(value):
    return isinstance(value, (float, int)) and not isinstance(value, bool) and math.isfinite(value)


def height_limited_budget(info, device, t):
    """Independent frozen-policy check on actual post-PNG DOM/type metadata.

    Keep the conservative 1em+letter-spacing budget; actual text ink widths
    must never enlarge the expected photo box. This does not decode an image.
    """
    if device.get("fillPolicy") != "height-budget-v1":
        return {"applicable": False, "issues": []}
    rule, issues = EXPECTED_HEIGHT_LIMITED_FILL, []

    def need(condition, label):
        if not condition:
            issues.append(label)

    def close(a, b, tolerance=rule["computedStyleToleranceCss"]):
        return finite(a) and finite(b) and abs(a - b) <= tolerance

    def cap(value, limits):
        return max(limits["min"], min(limits["max"], value))

    def rect(value):
        return isinstance(value, dict) and all(finite(value.get(k)) for k in ("left", "top", "right", "bottom", "width", "height")) and value["width"] > 0 and value["height"] > 0

    type_data = info.get("typography")
    need(device.get("name") in rule["deviceNames"], "height-fill-policy-unknown")
    if not isinstance(type_data, dict):
        return {"applicable": True, "issues": issues + ["height-fill-actual-typography-missing"]}
    w, h = device["width"], device["height"]
    mobile, row = w <= 600, h <= rule["rowMaximumHeight"] and w / h >= rule["rowMinimumAspect"]
    title_rule, english_rule, note_rule = [rule[k + ("Mobile" if mobile else "Desktop")] for k in ("title", "english", "note")]
    title_size = cap(min(w * title_rule["width"], h * title_rule["height"]), title_rule)
    english_size = cap(w * english_rule["width"], english_rule)
    note_size = cap(h * note_rule["height"] if mobile else w * note_rule["width"], note_rule)
    expected_type = {"titleSize": title_size, "titleLineHeight": title_size * rule["titleLineHeight"], "englishSize": english_size,
                     "englishLineHeight": english_size * english_rule["lineHeight"], "englishLetterSpacing": english_size * english_rule["letterSpacing"],
                     "englishPaddingTop": 0 if row else rule["stackEnglishPaddingCss"], "ruleHeight": rule["ruleHeightCss"], "ruleMarginBottom": rule["ruleMarginBottomCss"],
                     "noteSize": note_size, "noteLineHeight": note_size * rule["noteLineHeight"], "secondaryNoteSize": note_size * rule["secondaryNoteScale"],
                     "secondaryNoteLineHeight": note_size * rule["secondaryNoteScale"] * rule["noteLineHeight"]}
    for key, expected in expected_type.items():
        need(close(type_data.get(key), expected), "height-fill-original-typography:" + key)
    need(close(info.get("englishSize"), type_data.get("englishSize")) and finite(type_data.get("englishSize")) and type_data["englishSize"] >= (13 if mobile else 18), "height-fill-english-size-missing-or-reduced")
    need(type_data.get("captionDisplay") == ("grid" if row else "block"), "height-fill-caption-layout-mode")
    column_gap = cap(w * rule["columnGap"]["width"], rule["columnGap"])
    if row:
        need(close(type_data.get("columnGap"), column_gap) and close((info.get("caption") or {}).get("width"), w * rule["captionWidthFraction"], .5), "height-fill-actual-columns")
    need(finite(type_data.get("revealOffset")) and type_data["revealOffset"] == 0, "height-fill-tableau-reveal-not-settled")
    if any(not finite(type_data.get(k)) or type_data[k] < 0 for k in expected_type):
        return {"applicable": True, "issues": issues + ["height-fill-actual-typography-nonfinite"]}
    title_height = type_data["titleSize"] * rule["titleLineHeight"]
    title_width = title_height * rule["titleViewBoxSize"][0] / rule["titleViewBoxSize"][1]
    caption_width = w * rule["captionWidthFraction"]
    english_width = caption_width - title_width - column_gap if row else caption_width
    advance = type_data["englishSize"] * rule["englishAdvanceUpperBoundEm"] + type_data["englishLetterSpacing"]
    if not english_width > 0 or not advance > 0:
        return {"applicable": True, "issues": issues + ["height-fill-english-column-invalid"]}
    line_width, english_lines = 0, 1
    for word in rule["englishWords"]:
        width, gap = len(word) * advance, advance if line_width else 0
        if line_width and line_width + gap + width > english_width:
            english_lines, line_width = english_lines + 1, 0
        if width > english_width:
            lines = math.ceil(width / english_width)
            english_lines += lines - 1
            line_width = width - (lines - 1) * english_width
        else:
            line_width += (advance if line_width else 0) + width
    english_height = english_lines * type_data["englishLineHeight"]
    caption_height = type_data["ruleHeight"] + type_data["ruleMarginBottom"] + (max(title_height, english_height) if row else title_height + type_data["englishPaddingTop"] + english_height)
    note_height = type_data["noteLineHeight"] + type_data["secondaryNoteLineHeight"]
    caption_gap, look_travel = cap(h * rule["captionGap"]["height"], rule["captionGap"]), h * rule["pointerFraction"]
    top = rule["marginCss"] + caption_height + caption_gap
    bottom = rule["marginCss"] + rule["noteGapCss"] + note_height + rule["revealTravelCss"]
    available_height = h - top - bottom - 2 * look_travel
    iw, ih = 7273, 2937  # Both additional cases use the frozen original wide JPEG.
    push = rule["opticalPush"]

    def smooth(start, end, value):
        u = max(0, min(1, (value - start) / (end - start)))
        return u * u * (3 - 2 * u)

    progress = push["earlyFraction"] * smooth(push["earlyStart"], push["earlyEnd"], t) + (1 - push["earlyFraction"]) * smooth(push["lateStart"], push["lateEnd"], t)
    scale = min(w * rule["maximumSourceWidthFraction"] / iw, h * rule["maximumSourceHeightFraction"] / ih, available_height / ih) * (push["startScale"] + push["scaleDelta"] * progress)
    expected_width, expected_height = iw * scale, ih * scale
    center_y = max(top + look_travel, min(h - expected_height - bottom - look_travel, (h - expected_height) * rule["verticalFreeSpaceBias"]))
    p, caption, note, art = info.get("photoRect") or {}, info.get("caption"), info.get("note"), (info.get("art") or {}).get("rect") or {}
    need(available_height > 0 and expected_width > 0 and expected_height > 0, "height-fill-no-complete-source-space")
    need(close(p.get("width"), expected_width, .5) and close(p.get("height"), expected_height, .5), "photo-does-not-fill-frozen-height-budget")
    need(finite(p.get("top")) and center_y - look_travel - .5 <= p["top"] <= center_y + look_travel + .5, "height-fill-pointer-safe-position")
    need(rect(caption) and caption["height"] <= caption_height + .5 and caption["top"] >= rule["marginCss"] - .5, "height-fill-caption-budget")
    need(rect(note) and note["height"] <= note_height + .5 and note["bottom"] + rule["revealTravelCss"] <= h - rule["marginCss"] + .5, "height-fill-colophon-reveal-budget")
    need(close(art.get("height"), title_height, .5) and close(art.get("width"), title_width, .5), "height-fill-actual-yuwei-size")
    for label, value in [("caption", caption), ("title-art", art), ("english", info.get("englishRect"))]:
        need(rect(value) and rect(p) and max(0, min(value["right"], p["right"]) - max(value["left"], p["left"])) * max(0, min(value["bottom"], p["bottom"]) - max(value["top"], p["top"])) == 0, "height-fill-complete-photo-overlap:" + label)
    return {"applicable": True, "issues": issues, "row": row, "englishLines": english_lines, "captionHeight": caption_height,
            "noteHeight": note_height, "availableHeight": available_height, "expectedWidth": expected_width, "expectedHeight": expected_height,
            "centerY": center_y, "lookTravel": look_travel, "top": top, "bottom": bottom}


def image_metrics(reference, actual, mask=None):
    if reference.size != actual.size:
        raise ValueError("Reference and actual patch dimensions differ")
    if mask is not None and mask.size != reference.size:
        raise ValueError("Glyph mask dimensions differ")
    width, height = reference.size
    a, b = list(reference.convert("RGBA").getdata()), list(actual.convert("RGBA").getdata())
    eligible = [True] * len(a) if mask is None else [x >= 250 for x in mask.getchannel("A").getdata()]
    if len(eligible) != len(a):
        raise ValueError("Glyph mask dimensions differ")
    samples = delta = luminance_a = luminance_b = edge_a = edge_b = edge_pairs = 0
    for index, (pa, pb) in enumerate(zip(a, b)):
        if not eligible[index]:
            continue
        samples += 1
        delta += sum(abs(pa[c] - pb[c]) for c in range(3))
        la, lb = sum(pa[:3]) / 3, sum(pb[:3]) / 3
        luminance_a += la
        luminance_b += lb
        if index % width and eligible[index - 1]:
            edge_a += abs(la - sum(a[index - 1][:3]) / 3)
            edge_b += abs(lb - sum(b[index - 1][:3]) / 3)
            edge_pairs += 1
    return {"width": width, "height": height, "samples": samples, "coverage": samples / max(1, width * height),
            "meanRgbDelta": delta / max(1, samples * 3),
            "luminanceRatio": luminance_b / max(1, luminance_a),
            "edgeRetention": edge_b / max(1, edge_a), "edgePairs": edge_pairs,
            "referenceEdge": edge_a / max(1, edge_pairs),
            "referenceMinimumAlpha": min((p[3] for p in a), default=0),
            "actualMinimumAlpha": min((p[3] for p in b), default=0)}


def photographic_issues(metrics, core=False):
    issues = []
    if metrics.get("referenceMinimumAlpha") != 255 or metrics.get("actualMinimumAlpha") != 255:
        issues.append("opaque-source-or-screenshot-patch-incomplete")
    if not finite(metrics.get("meanRgbDelta")) or not metrics["meanRgbDelta"] < 18:
        issues.append("source-color-difference")
    ratio = metrics.get("luminanceRatio")
    if not finite(ratio) or not .86 < ratio < 1.15:
        issues.append("source-brightness-not-preserved")
    if core:
        edge = metrics.get("edgeRetention")
        if not finite(edge) or not edge > .70:
            issues.append("architectural-detail-not-preserved")
    return issues


def checked_image(directory, record):
    path = directory / record["file"]
    if path.parent.resolve() != directory.resolve():
        raise ValueError("Evidence image must remain in its frame directory")
    raw = path.read_bytes()
    if len(raw) != record["bytes"] or hashlib.sha256(raw).hexdigest() != record["sha256"]:
        raise ValueError("Evidence PNG bytes changed: " + str(path))
    with Image.open(path) as image:
        if image.format != "PNG":
            raise ValueError("Expected an original PNG evidence file")
        return image.convert("RGBA")


def mask_count(mask):
    return mask.histogram()[255]


def stage_evidence(stage, protected, device):
    red, green, blue, alpha = stage.split()
    visible = alpha.point(lambda x: 255 if x >= 2 else 0)
    warm = ImageChops.multiply(visible, ImageChops.multiply(
        ImageChops.subtract(red, blue).point(lambda x: 255 if x >= 16 else 0),
        ImageChops.subtract(red, green).point(lambda x: 255 if x >= 4 else 0)))
    snow = ImageChops.multiply(visible, ImageChops.multiply(
        ImageChops.subtract(blue, red).point(lambda x: 255 if x >= 3 else 0),
        ImageChops.subtract(blue, green).point(lambda x: 255 if x >= 2 else 0)))
    dpr = device["dpr"]
    box = (max(0, math.floor(protected["left"] * dpr)), max(0, math.floor(protected["top"] * dpr)),
           min(stage.width, math.ceil(protected["right"] * dpr)), min(stage.height, math.ceil(protected["bottom"] * dpr)))
    warm_total, snow_total = mask_count(warm), mask_count(snow)
    warm_inside, snow_inside = mask_count(warm.crop(box)), mask_count(snow.crop(box))
    return {"warmPixels": warm_total, "warmPixelsInsideProtection": warm_inside, "warmPixelsOutsideProtection": warm_total - warm_inside,
            "snowPixels": snow_total, "snowPixelsInsideProtection": snow_inside, "snowPixelsOutsideProtection": snow_total - snow_inside,
            "protectedNativeBox": list(box),
            "classification": {"minimumAlpha": 2, "warmRMinusB": 16, "warmRMinusG": 4, "snowBMinusR": 3, "snowBMinusG": 2},
            "snowLimit": "Actual blue stage-pixel evidence; distant small snow may cross protection. Color classification does not identify particle depth or replace manual review of medium/near snow."}


def compare(root):
    root = Path(root).resolve()
    report = {"version": "palace58-pixel-comparison-v2-height-budget", "devices": [], "issues": [],
              "artisticAcceptance": "HOLD for actual native PNG human review", "continuousPlaybackQualified": False, "physicalGPU60FPSQualified": False}
    plan = json.loads((root / "plan.json").read_text())
    policy = plan["policy"]
    if policy.get("version") != EXPECTED_POLICY_VERSION or policy.get("heightLimitedFill") != EXPECTED_HEIGHT_LIMITED_FILL:
        raise ValueError("Frozen additional height-budget policy changed")
    if policy["thresholds"] != EXPECTED_THRESHOLDS:
        raise ValueError("Frozen original visual thresholds changed")
    if policy["devices"] != EXPECTED_DEVICES or [(s["t"], s["kind"]) for s in policy["states"]] != EXPECTED_STATES:
        raise ValueError("Fixed device/state plan changed")
    trials = json.loads((root / "trials.json").read_text())
    for device in EXPECTED_DEVICES:
        trial = next((x for x in trials if x["device"] == device), None)
        closure = trial.get("closure") if trial else None
        if not closure or closure.get("passed") is not True or closure.get("serverErrors") != []:
            raise ValueError("All browser/server resources must close without late errors before image comparison")
        if closure.get("closure", {}).get("browser", {}).get("closed") is not True or closure.get("closure", {}).get("server", {}).get("closed") is not True:
            raise ValueError("Actual browser/server closure is required")
    for device in EXPECTED_DEVICES:
        device_report = {"device": device, "frames": [], "transitionChanges": [], "issues": []}
        report["devices"].append(device_report)
        previous = None
        for t, kind in EXPECTED_STATES:
            frame_dir = root / device["name"] / str(t).replace(".", "_")
            frame_report = {"t": t, "kind": kind, "issues": []}
            device_report["frames"].append(frame_report)
            try:
                frame = json.loads((frame_dir / "frame.json").read_text())
                if frame["events"] != ["first-native-png", "metadata", "source-pixel-evidence"]:
                    raise ValueError("First ordinary PNG did not precede all new metadata/source readback")
                frame_report["issues"].extend(frame["issues"])
                if kind == "tableau" and device.get("fillPolicy") == "height-budget-v1":
                    frame_report["heightLimitedFill"] = height_limited_budget(frame["info"], device, t)
                    frame_report["issues"].extend(frame_report["heightLimitedFill"]["issues"])
                shot = checked_image(frame_dir, frame["firstPNG"])
                expected_size = (device["width"] * device["dpr"], device["height"] * device["dpr"])
                if shot.size != expected_size:
                    raise ValueError("Screenshot is not the exact native target size")
                small = shot.resize((32, 32), Image.Resampling.BILINEAR)
                bright = sum(sum(pixel[:3]) > 100 for pixel in small.getdata())
                frame_report["brightSamples"] = bright
                if bright <= 5:
                    frame_report["issues"].append("blank-composited-frame")
                # The center viewport region excludes the progress controls.
                # Its actual differences are transition evidence, not proof of
                # smooth continuous motion between the fixed sampled states.
                scene_box = (round(shot.width * .2), round(shot.height * .2), round(shot.width * .8), round(shot.height * .8))
                current = shot.convert("RGB").crop(scene_box)
                if previous is not None:
                    difference = ImageChops.difference(previous[1], current)
                    channels = difference.split()
                    changed = ImageChops.lighter(channels[0], ImageChops.lighter(channels[1], channels[2])).point(lambda x: 255 if x else 0)
                    count = mask_count(changed)
                    device_report["transitionChanges"].append({"from": previous[0], "to": t, "changedCenterPixels": count, "nativeBox": scene_box})
                    if count == 0:
                        frame_report["issues"].append("consecutive-scene-pixels-identical")
                previous = (t, current)
                pixels = frame["pixels"]
                if (pixels["screenshot"]["width"], pixels["screenshot"]["height"]) != expected_size:
                    raise ValueError("Post-PNG browser decode changed screenshot dimensions")
                patches = pixels["patches"]
                frame_report["patches"] = []
                if kind != "transition-earth":
                    expected_regions = EXPECTED_REGIONS[device["key"]]
                    if len(patches) != 4 or {x["name"] for x in patches} != set(expected_regions):
                        raise ValueError("The fixed core and three original environment ROIs are all required")
                    for patch in patches:
                        if patch["bounds"] != expected_regions[patch["name"]]:
                            raise ValueError("Fixed source ROI changed: " + patch["name"])
                        ref, actual = checked_image(frame_dir, patch["reference"]), checked_image(frame_dir, patch["actual"])
                        expected_patch_size = (180, 140) if patch["name"] == "core" else (72, 52)
                        if ref.size != expected_patch_size or actual.size != expected_patch_size:
                            raise ValueError("Original sampling resolution changed")
                        metrics = image_metrics(ref, actual)
                        issues = photographic_issues(metrics, core=patch["name"] == "core")
                        if kind == "transition-photo":
                            contribution = patch.get("sourceContribution")
                            if not finite(contribution) or contribution <= .5:
                                issues.append("transition-reference-does-not-expose-enough-real-photo")
                            if patch.get("referenceKind") != "unmodified-original-plus-actual-stage-after-first-png":
                                issues.append("wrong-transition-reference")
                        elif patch.get("referenceKind") != "unmodified-original":
                            issues.append("tableau-did-not-compare-unmodified-original")
                        frame_report["patches"].append({"name": patch["name"], "bounds": patch["bounds"], "metrics": metrics,
                                                        "sourceContribution": patch["sourceContribution"], "issues": issues})
                        frame_report["issues"].extend(patch["name"] + ":" + issue for issue in issues)
                elif patches:
                    raise ValueError("Earth transition must not be mislabeled an opaque-photo comparison")
                stage = checked_image(frame_dir, pixels["stage"])
                if stage.size != expected_size:
                    raise ValueError("Actual stage readback is not native DPR")
                if kind == "tableau":
                    glyph = pixels["glyph"]
                    if not glyph:
                        raise ValueError("Actual YuWei screenshot glyph evidence is missing")
                    glyph_metrics = image_metrics(checked_image(frame_dir, glyph["reference"]), checked_image(frame_dir, glyph["actual"]), checked_image(frame_dir, glyph["mask"]))
                    frame_report["glyph"] = glyph_metrics
                    if glyph_metrics["samples"] < 16 or glyph_metrics["meanRgbDelta"] >= 18:
                        frame_report["issues"].append("actual-yuwei-glyph-ink-does-not-match-approved-art")
                    effects = stage_evidence(stage, frame["info"]["protectedRect"], device)
                    frame_report["effects"] = effects
                    if effects["warmPixelsInsideProtection"] != 0:
                        frame_report["issues"].append("warm-light-crosses-protected-architecture")
                    if effects["warmPixelsOutsideProtection"] <= 0 or effects["snowPixelsOutsideProtection"] <= 0:
                        frame_report["issues"].append("actual-warm-light-or-snow-pixels-missing")
            except Exception as error:
                frame_report["issues"].append(type(error).__name__ + ": " + str(error))
            device_report["issues"].extend(str(t) + ":" + issue for issue in frame_report["issues"])
        report["issues"].extend(device["name"] + ":" + issue for issue in device_report["issues"])
    report["numericalVisualPassed"] = not report["issues"]
    return report


def main():
    root = Path(sys.argv[1]).resolve()
    try:
        result = compare(root)
    except Exception as error:
        result = {"numericalVisualPassed": False, "fatal": {"type": type(error).__name__, "message": str(error)},
                  "artisticAcceptance": "HOLD", "continuousPlaybackQualified": False, "physicalGPU60FPSQualified": False}
    (root / "comparison.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(result, ensure_ascii=False))
    return 0 if result["numericalVisualPassed"] else 1


if __name__ == "__main__":
    sys.exit(main())
