# Reconcile the deployed branch with the required rendering and visual source

## Identity and status

- First parent / deployed comparison: `99be7266d6e8b814b43f40b27afd53c8a4e8e985`.
- Merge parent / direct visual comparison: `882345e24d5762ff4d5ac8c63aa3e15fc85c97f2` (panorama49).
- Verified common ancestor after completing shallow history: `58890a77b73981774d6b1fa702c12cd717c9764e`.
- This candidate is a descendant merge on `cinematic-reconcile53`. Successful functional CI alone cannot qualify it for publication.
- The final complete unit suite passed 145/145 on its first run after the independent review corrections; the earlier integration phase passed 133/133. Canonical/native contracts and the later close/error guards each passed their first 16/16 targeted checks. This candidate has no browser, performance, or physical-GPU result yet. The original strict 60 FPS gate and three-trial requirement are unchanged.

## Conflict resolution

The eight conflicts were `CREDITS.md`, `beijing-weather.js`, `orbit.js`, `photos.js`, `render.js`, `site.css`, `flight-e2e.mjs`, and `index.html`. Rendering, geometry, photographs, weather, light, snow, captions, transitions and the existing visual assertions use the exact panorama49 implementation, with the limited changes below.

- Restore the native Earth path and the original texture selection. The deployed three-million-pixel Earth mode and default disabling of the original 16K selection are removed.
- Restore the Daniel Case 5887×3790 full photograph, panorama49 camera and protected building, source-edge/courtyard/title/brightness/detail visual checks. No further camera change is included.
- Restore the Santiago photograph, the two independent fixed-coordinate/timezone weather states, seasonal artistic effects, tower light transition, and the Andes pixel gate.
- Keep the full 32.6-second film, original clocks and deadlines, pointer motion, and original cleanup behavior.
- Retain the deployed Zcm11 panorama asset and its preparation script. Its credit explicitly marks it as a historical asset; it is not a current default or fallback.
- Keep the deployed caption writer's exact-value check before setting CSS custom properties, and preserve the photo-group `data-key` attribute alongside panorama49's `data-scene`. Panorama49 already avoids redundant root active-state writes.
- Do not transfer the deployed `skippedTempleClears` optimization: panorama49's light and particles write to the effects canvas. Do not transfer regional source locking or the obsolete low-resolution budget tests.

## Native rendering audit

The deployed CI checked the main 2D canvas but missed a smaller Earth canvas. Earth and point canvases now receive fixed role attributes when their actual renderer mounts them. These attributes do not change drawing, source selection, CSS, or the film clock.

The seek runner first takes the original browser screenshot, then reads actual canvas width/height, actual CSS rectangle, viewport and devicePixelRatio at Earth t=0.6 and t=15, and point t=30.3. It does not acquire a GL context or force readback. Desktop and phone reports are both retained before their combined native-surface/point-count assertion. A correct stage size cannot conceal a reduced Earth surface. The final profile records the actual point count; any count other than 24,579 fails.

The canonical39 geographic source and borrowed linear handoff are restored from the exact frozen canonical48 source snapshot. The original 24,579-point set is now the default on every viewport; the explicit `canonicalPoints=0` diagnostic path cannot qualify a candidate. No orbitHold, dayrect, point-init scheduling, photo compositor or temple-compositor experiment is included.

The reference is the original 196,632-byte Float32 wx-then-wy capture, SHA-256 `513413e071477ad4f36a1826f22fd367ae9468926032c1271fe61b18348d081a`, FNV identity `6f5b9188`. It was recovered unchanged, not regenerated from this candidate. New tests compare viewport, resize and zoom behavior with those original bytes, verify all GPU points and retained shader strings, and exercise the borrowed incoming canvas, generation invalidation and owner/borrower cleanup. The unavailable old canonical39 test sources are not represented as recovered; their historical 137-test result is separate evidence.

Each candidate playback, including every repeated trial, must retain that source identity, actual GPU buffer count, canonical point style, direct GPU work and a completed borrowed-linear handoff without fallback or an additional explicit canvas. The real source SHA is collected after full-playback sampling; native seek identity is collected after the original 31.8-second screenshot. These are correctness observations, not timed-frame speed measurements or a physical-GPU certificate. Restoring full native backing and the complete mobile point set may increase work and must still pass actual browser and performance acceptance.

The pre-disposal profile now also records the actual stage, Earth canvas, point canvas and both existing GL drawing buffers. Every full candidate trial must match the external viewport/DPR expectation at this terminal snapshot. The GPU canvases may correctly be hidden after the completed map handoff; the separate native seeks still check their visible CSS geometry. This does not prove a per-frame history or physical display presentation. The snapshot adds no context, draw or pixel readback; its reporting cost remains in the original finish/cleanup path and is not deducted from any budget.

An observed CPU point fallback disqualifies the candidate even if the final backend recovers to GPU. Full playback, native seeks and independent temple checks also retain their page-error listeners through browser/server close, save a separate final record and fail on late JS errors or closure failures. Original raw and failure records remain intact. The original 850 ms cleanup and 5 s stop behavior are unchanged.

The renderer also removes its older DPR=3 and 8/16-megapixel caps: every finite positive requested DPR is used unchanged, including values below 1; only invalid input falls back to 1. Mathematical backing tests cover DPR 0.8, 1.25, 2, 3, and 4 and a large viewport. This restores the rendering contract; it is not a speed optimization or a claim that every device can allocate such a surface. Allocation/fallback failures must remain observable and cannot qualify as native rendering.

## CI references

The full film workflow fixes the deployed reference to main99be and the direct visual reference to panorama49, and triggers on `cinematic-reconcile53`. The panorama workflow runs both the panorama and original opt-out visual gates for the candidate branch. The existing main-pull-request temple workflow remains in place; no duplicate panorama PR trigger is added. All original visual thresholds remain unchanged.

The prior deployed-content CI [48225540221](https://github.com/GitGPT-jpg/homepage/actions/runs/48225540221) compared against the older `cd7f0e7e83d703bdae2a2e6cc04da80aeea4dec6`, not main23/panorama49. Its one SwiftShader candidate completed the film but had `accepted=false`: strict FPS 13.5506, P95 250 ms, P99 516.6 ms, max 1233.3 ms and departure P95 816.6 ms. Its green functional result is not a release qualification for this merge.
