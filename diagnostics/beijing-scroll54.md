# Beijing scroll54: mobile caption and existing matte only

Base: `a03573a985d4c7b0e95070584db0e2f0eebfb5e8` (reconcile53).
This is an independent, **default-off** visual experiment: `?templeScroll=1`.
It applies only while the original Daniel Case panorama is active, the CSS
viewport is at most 600 px wide, and its aspect ratio is below `.84` (the
existing tall-phone scene choice). `?templePanorama=0` retains the old hero
without this experiment. No deployment or visual acceptance is implied.

## Evidence and intent

Reconcile53's original 390×844 DPR3 19.5 s and 20.8 s PNGs retain the complete
5887×3790 photograph, readable title, full terrace and courtyard. They also
retain the obvious photo-frame edges, cool-blue upper matte, beige lower
matte, and a large gap between title and image. The measured photo is
386.1001×248.5679 CSS px, the protected temple is 101.5443×100.4214 CSS px,
and the caption-to-photo gap is 46.2181 CSS px. These frames remain an
artistic HOLD despite the original quantitative visual gates passing.

This implements only the previously proposed conservative first option:
bring the bilingual title nearer to the existing whole photograph and make
the existing matte colors less distinct from its pale sky and warm court.
The colors are a provisional art choice based on viewed original images,
not a measured per-edge color match or a claim that the photograph has no
visible boundary. The current source still contains visitors.

## Exact scope

- The caption uses its **natural CSS content height**. Its bottom is anchored
  to the already-computed `--temple-panorama-top`, with a gap of
  `clamp(16px,2vh,20px)`. No guessed title height, `getBoundingClientRect`,
  ResizeObserver, font replacement, or per-frame layout read is added.
- The existing absolutely positioned colophon uses `100%` of that caption
  height plus the original photo height and original photo-bottom spacing.
  Its final position is unchanged. Typography, Yu Wei SVGs, English size,
  reveal transform, opacity curve and title clock are unchanged.
- Only the **existing** photo-group background changes to pale sky
  `#f4f7f8` and warm court `#d2c0af`. The static split is at 39.2% viewport
  height, which the original tall-phone panorama geometry keeps inside the
  photograph for the full camera/pointer range. No dynamic gradient stops,
  mask, filter, blur, new compositing group, canvas or texture are added.
  The unchanged narrow side margins can still reveal a small matte edge;
  native visual acceptance must judge it.
- The same palette is used by the pre-existing Canvas fallback. Source
  image selection, `drawImage` geometry and the number of backgrounds are
  unchanged. This is not a new rendering backend.
- Above the original `.84` tall-phone boundary, the full photo can become
  height-limited and leave wide side margins. This experiment retains the
  original styling there instead of exposing a broad two-color matte step.
- A query-owned dataset selects the CSS. Scene exit and resize disable it;
  disposal restores the previous value, or leaves a later external owner's
  value alone. Without the exact opt-in, this dataset is never written.

The original camera progress, precise pointer gain, source coordinates,
32.6-second clock, nine scenes, native DPR, all 24579 geography points,
snow, poetic light, actual-weather labels and startup/cleanup limits stay
unchanged. No original acceptance threshold or workflow is edited.

## Geometry limit and expected result

For the same complete source, a 390 px-wide viewport gives an upper bound
of `390 × (.598 − .335) = 102.57 CSS px` for the protected temple width.
The existing 99% source fit gives 101.54 CSS px. This patch does not enlarge
the temple or remove the large unused vertical area; it only reduces the
caption-to-photo gap and changes the matte's color relationship.

At the existing 390×844 layout, the proposed settled caption gap is
16.88 CSS px instead of 46.2181 CSS px. That predicts a 29.3381 px downward
caption move while leaving the source and colophon in place. This is a
CSS geometry prediction; it is **not** an actual browser screenshot result.

## Validation and remaining gate

The new unit fixture exercises the actual renderer with original-sized
mock image records. It covers exact opt-in parsing, original-path absence
of dataset writes, identical photo/weather/camera draw inputs, resize,
scene exit, old-hero opt-out, disposal/external ownership, and the existing
Canvas fallback's palette-only difference. These are lifecycle and draw
contract tests, not a DOM/CSS renderer or a visual test.

Root must run the frozen candidate's independent native-DPR visual
acceptance with the opt-in query, inspect actual desktop and mobile PNGs,
and retain all original source-edge, subject, title, courtyard,
brightness/detail, snow and Andes gates. The ordinary default-off CI alone
cannot exercise this experiment. Full natural playback and the original
performance comparison remain required before any default change. No FPS
benefit, extra-layer reduction, artistic pass or release is claimed.

## Separate Andes observation

The reconcile53 desktop10.7 original PNG is 5,167,325 bytes, SHA-256
`4d14d5683de0d84bbc7d3c17ee0f6c6c50acc5ebbd0383557ef9135528bf9cdf`.
It exactly matches the panorama49 original-frame SHA/size in the verified
49 evidence bundle's `audit-evidence-index.json`. The inspected native
left half shows small broken edge fragments along the near mountain ridge;
the byte identity establishes that the same image was already recorded
for49. Both Andes manifests, the full/base imagery, all four original HD
planes and mist have identical Git blobs between49 and53. The relevant
camera/plane/transition code is unchanged;53 adds photo-group identification
and full-resolution/lifecycle diagnostics elsewhere. This is not evidence
of a new53 regression or of a specific alpha/compositor root cause. No
Andes asset, mask, camera or blending behavior is changed here.
