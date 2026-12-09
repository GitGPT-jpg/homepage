# Andes raster-hint experiment56

Parent: `f6036800d7db87f649fc7bcedfebfe82d4d1dbac` (55). This experiment is
default-off; only an exact `andesRasterHints=auto` query token selects it.
It is independent of55's style-priority correction and scroll layout.

## One production variable

The existing cloned images for the original HD Andes p0 and p1 may receive
`will-change:auto`. No source pixel, intrinsic image/CSS dimension, camera
transform, DPR, original draw timing, prewarm call, scene group, mask, clip,
opacity, filter, mist or other plane is changed. No image, canvas, texture,
DOM group or RAF is added. The original55 style writer is unchanged.

The opt-in checks the existing source object, Andes group and non-mist mode,
exact same-origin resolved original URL, loaded source currentSrc and native
dimensions, and the matching existing clone. Unknown sources, responsive
source declarations or mismatched source/clone metadata retain the original
hint. The exact originals are p0 4096x2305 and p1 4096x1691. Runtime metadata
is an identity guard, not a byte-hash proof; execution manifests must also
verify the actual trusted original files before any acceptance.

Only an empty inline declaration may be owned. Existing inline values and
priorities are preserved. The hint is applied before the original node's
insertion, then kept through hidden/resident reuse. The existing update path
checks identity without computed-style or layout reads. Loss of identity
removes only an unchanged, still-owned `auto` declaration. An external value,
priority-only change or removal relinquishes ownership for that node; later
updates and disposal cannot overwrite that external owner. Disposal restores
only still-owned declarations and then runs the original group/root removal.
The original twelve-node resident limit remains unchanged. Nodes discarded
by that original limit release their owned hint immediately; the hint's
ownership bookkeeping does not retain discarded images until film end.

The default-off path performs no new identity/style guard reads or DOM writes.
It still uses the original source clones, update order and geometry. Local
CPU contracts compare its writes, lifecycle, state and geometry against the
frozen actual55 implementation, including original recorded54 draw inputs.
These models do not implement browser rasterization or prove native pixels.

## Diagnostics

Only opt-in `photo.diagnostics()` adds an `andesRasterHints` object containing
`mode`, `guardCalls`, `sourceDeclines`, `externalDeclines`, `hintWrites`,
`restoreWrites`, `ownedNodes`, `guardErrors` and `unresolvedRestores`.
These are guard/declaration statistics, not compositor layers, actual raster
scale, GPU work, saved bytes or improved frames. A normal eligible test must
have no guard errors or unresolved restoration. Refused/failed guard cost
must remain included in any later full-cost performance comparison.

## Acceptance remains strict

No browser or performance acceptance is provided by this implementation.
The independently coordinated first experiment must preserve its frozen
single DPR1 A/B plan, original image bytes and source-coordinate mapping.
It requires **all native output RGBA pixels identical, maximum channel and
alpha differences zero, and source-coordinate error zero**. Any pixel change
stops expansion. Do not change a mask/ROI, adjust colors or thresholds, force
a raster scale, reduce native DPR or reinterpret browser downsampling as
compliant visual equivalence. The ordinary first PNG precedes new metadata.

`translate3d` and existing containment stay present. Chrome may retain the
same layers, change internal rasterization, or do extra repeated raster work.
There is no claim that a surface is removed or that GPU/frame cost improves.
Actual internal choices and all startup/first-use/repeated/cleanup costs need
their own qualified measurements after the pixel gate. Original startup12s,
texture6500ms, photo2000ms,32.6s narrative,850ms release and5s stop gates remain
unchanged. Native DPR2/3, whole-film transitions, original visual acceptance,
latest deployed and direct previous candidate comparisons, and three physical
GPU60FPS rounds remain separate mandatory requirements.

The source fixture in `tests/fixtures/photo-compositor55-reference.json`
includes exact55 source identity and original asset hashes. Its three geometry
records are54's actual first six-plane Andes draw and the subsequent five-plane
Andes/independent ridge draws, not invented replacement camera inputs. The
browser harness is owned separately and is not implemented by this patch.
