# Candidate55 original66-case CSSOM gate

This is a new gate for the actual candidate `assets/atmosphere/photos.js`. It
does not alter or rerun writer54's historical plan, cases, source snapshots,
comparison page, result reducer, positive controls or failure evidence.

## One changed input

A is the current candidate's real exported `createStyleWriter`. B is the exact
35 `set` function. All66 cases and their order are the original54 bytes, with
the same comparison of serialized value, IDL value, priority and computed
style. The two deliberate positive controls remain required.

The original fixture references `/inputs/photos49.js`. This runner retains
that URL solely as an immutable fixture-compatible alias: it serves the
actual candidate file, records that source role explicitly, and freezes the
whole candidate file and its exported factory separately. It does not claim
that A still contains the old49 source. Actual browser factory identity is
checked before and after all66 cases against the candidate plan. All13
historical54 files and its source-lock adapter are independently verified
against their original SHA256 values and remain unchanged.

## CI layout and execution

```text
node diagnostics/photo-writer55-semantics/run.mjs prepare OUTPUT REPOSITORY HEADLESS_SHELL
node diagnostics/photo-writer55-semantics/run.mjs run OUTPUT
```

The repository root is explicit; no `workspace/homepage` directory name is
required. Node22.23.5, Playwright1.55.0 and Chromium headless shell140.0.7339.16
revision1187 are fixed. The actual checked-out HEAD must equal `GITHUB_SHA`;
the frozen plan must belong to the current GitHub run and attempt1. There is
no browser-version probe, local launch, flag workaround or retry. A new
output directory and exclusive `started.json` prevent repeated execution.

Run this gate in the original full-regression job after browser/asset
preparation and before its three natural movie trials. This uses a separate
fresh browser, not concurrent browser work. The workflow fragment is a
suggestion for root integration, not an installed workflow. It intentionally
requires the source files inherited from the diagnostic54 parent commit.

Every case is saved, including failures, and semantic differences do not
discard later cases. Browser close and server close have fixed15s/10s
limits; server close still runs if browser close fails. The final result
includes late page errors and verifies source identity again after closure.
The workflow also limits the owned diagnostic process to180s plus a10s kill
grace. Missing evidence, a partial case sequence, failed controls, source
change, any recorded error or unsuccessful resource closure prevents the
full movie from starting. `run` must return exit0 as well as recording an
explicit semantic pass and `fullPlaybackCanStart=true`.

This is a declaration-semantics correctness gate. It loads no photography,
font, canvas/WebGL or movie, does not sample FPS, and does not qualify release
or physical GPU performance. New priority reads in the production fix may
have cost; the later unchanged full regression must retain those costs.

## Verification scope

The accompanying six CPU contract tests cover candidate identity and route
selection, current-run fences, closure failure/timeout and late-error gates.
They do not replace the real66-case browser execution. Production tests use
recorded54 declaration transitions and the original35 oracle; they also do
not claim browser computed-style acceptance.
