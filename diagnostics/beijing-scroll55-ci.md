# Scroll55: one candidate, three serial Beijing visual groups

Prepared branch name: `visual-beijing-scroll55`. Parent remains reconcile53
`a03573a985d4c7b0e95070584db0e2f0eebfb5e8`. The scroll54 production change is
still default-off and described in `beijing-scroll54.md`.

## Full regression

The existing full regression keeps all playback, source, point identity,
native buffer, startup/cleanup, visual and strict frame-budget checks.
Its checked-out comparison refs are:

- deployed main99: `99be7266d6e8b814b43f40b27afd53c8a4e8e985`;
- direct previous candidate53: `a03573a985d4c7b0e95070584db0e2f0eebfb5e8`.

The old previous49 ref was specific to53 and is not reused for55. Root must
recheck actual refs and in-flight runs before any later expected-SHA push.
No browser or candidate CI has been run as part of this preparation.

The full run retains its ordinary1280×720DPR1 default-off workload and the
original native seek checks. It does **not** prove scroll-opt-in phone
full-film performance; that would require a separate frozen workload plan.

## Independent visual job

One job executes these groups in order; each uses the original desktop
1440×900DPR2 then mobile390×844DPR3 sequence, with19.5s and20.8s captures:

| Group | Additional environment | Page query | Artifact directory |
|---|---|---|---|
| Default panorama | `FLIGHT_TEMPLE_VISUAL=1` | original `?flightProfile=1` | `flight-artifacts` |
| Scroll opt-in | `FLIGHT_TEMPLE_SCROLL=1` | append `&templeScroll=1` | `flight-scroll-artifacts` |
| Legacy control | `FLIGHT_TEMPLE_LEGACY=1` | append original `&templePanorama=0` | `flight-legacy-artifacts` |

Only the exact string`1` selects an environment flag. Legacy takes
precedence if both flags are present, retaining its original URL. All
original assertions, deadlines, source-pixel sampling, ordinary first PNG,
failed-state capture, `closeFlightTrial` and late-page-error handling are
unchanged. The existing device control flow is retained: an earlier device
failure can prevent a later device in that group; a missing PNG is missing
evidence, never a pass. Later groups and artifact upload use`always()` to
retain independent failure evidence. There is no retry or parallel browser.

## Extra scroll evidence

The new scroll metadata read occurs **after the original native PNG** and
before the existing source-pixel evaluation. Default and legacy groups do
not perform it. Each frame JSON starts with the already collected original
bounds, then records the new metadata and original pixel metrics as they
become available. If a new metadata read fails, the partial JSON retains
the error; original failure capture and trial closure remain in force.

The scroll record contains actual caption/photo/note rectangles and gaps,
the selected dataset flag, existing element classes, viewport/DPR,
width/aspect/media conditions, and computed background/caption styles.
Additional wiring checks require the correct active phone flag, an actual
16–20CSSpx caption gap, the original colophon offset, and the expected
existing matte palette. Desktop opt-in is an inactive control and does not
receive the mobile spacing rule. The original source-edge, architecture,
title separation, courtyard, snow-state, brightness/detail and native-DPR
gates remain mandatory with exactly their original thresholds.

The metadata cannot prove an attractive matte, invisible seams, actual
glyph appearance, or a larger temple. The per-frame output explicitly
requires human inspection of the original native PNG. All groups must be
reviewed together; a green result alone is not artistic acceptance, stable
60FPS, or permission to release a candidate with credible performance
regression.


## Final integration

Root integrates this previously isolated scroll change into `cinematic-batch55`, a child of diagnostic `c1d08ea9bf2a089f3e02ba7a13ace774e832b880`. It also carries the independently tested priority-restoration fix. The direct prior production candidate remains exact53 `a03573a985d4c7b0e95070584db0e2f0eebfb5e8`. Both standard full and independent visual workflows select this actual branch. The fixed66 writer gate executes first in the full job; all original visual and performance thresholds remain unchanged.
