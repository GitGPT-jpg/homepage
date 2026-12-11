# One natural full-film trace of candidate53

This is an independent diagnostic based on exact production commit `a03573a985d4c7b0e95070584db0e2f0eebfb5e8`. It changes no production file and enables no experimental renderer. It is not a release candidate or a speed comparison.

## Purpose and frozen scope

The candidate53 full CI recorded its largest interval in the glass transition: 1,366.7 ms at the preceding submitted film time approximately 8.0163 s. This single diagnostic records the whole natural 32.6-second movie and original cleanup. It can expose main-thread tasks, style/layout/paint work, raster threads, compositor work and GPU-process activity that overlap an observed interval. The same stall is not guaranteed to repeat. If it does not recur, retain that outcome and do not rerun for a preferred sample.

The environment follows the already successful53 CI: Ubuntu24.04, Node22.23.5, Playwright1.55.0, Chromium headless shell140.0.7339.16/build1187, 1280×720 at native DPR1, and the original four SwiftShader launch arguments. CI uses its normal supported browser path. The local ProcessSingleton EPERM failure is preserved separately; this plan does not change local OS restrictions or retry that launch. A fresh browser does not imply a cold operating-system cache. The earlier writer66 test uses a separate browser and must report that both owned resources closed before this trace starts.

Only one browser, context, page and natural trial are allowed. The prepared plan records exact source hashes, checked-out commit, production base, Node executable, Playwright package/registry, Chromium path/stat, runtime version, actual command line, fixed categories and previous writer closure. `started.json` is created with exclusive create. GitHub run attempts other than1 are refused. Preparation and running are separate commands; neither implementation nor a prepared plan claims execution.

## Original gates and workload

The source remains exact53: original three8192×4096 Earth textures, full native DPR, all24,579 original geographic points, Daniel Case5887×3790 full panorama, Santiago3898×2041, original Andes planes, all32.6 seconds/nine scenes, pointer path, snow/light/weather code and original caption artwork. The static source fence protects production bytes. Startup12000 ms, texture6500 ms, photo2000 ms, cleanup850 ms and stop5000 ms are unchanged. The exact original `assertCandidateRendering` body is reused. Actual terminal Earth/point buffers and canonical binary identity use the original53 helpers.

The weather responses deliberately match the53 CI fixtures, including city-specific temperatures and timestamps. They do not test current Open-Meteo availability or claim the fixture weather is live. Source observer48 retains its complete falsy/throw accounting: only original strictfalse with an actual empty Array is an empty no-op. Missing, unknown, truncated, nonemptyfalse or exceptional draws cannot qualify. All three Earth upload slots and the original full native cache configuration are checked by the recovered pure helper. Positive source submissions remain different evidence from visible pixels; the53 native PNG visual acceptance is independent.

Four current, already selected natural captions are inspected around5.5/10.7/19.5/27.4 s. Each read has its own UserTiming begin/end markers. The checks cover actual connected/decoded YuWeiSVG, positive geometry and enlarged English, not merely `document.fonts.loaded`. These DOM reads may force layout and their cost remains in the trace. There is no screenshot, seek, future-caption preparation, additional rAF, GL synchronization, readPixels, extra canvas/context/draw, browser warmup or injected movie pause. The trace is not a new pixel/artistic acceptance.

## End and cleanup timing

The film-end anchor is page `performance.now()` immediately after the original `renderer.render(32.6)` returns. The source observer runs inside/around the call and its costs are not subtracted. Independent records retain profile assignment after original diagnostics, original release timer scheduling and its exact850 ms argument, timer firing, original dispose entry/return, original opening.remove entry/return, and later MutationObserver delivery. The five-second gate uses **remove return minus actual final render return on the same page clock**. Profile console delivery to Node is only a secondary five-second watchdog. Browser.close never substitutes for film cleanup. A late main-thread callback, incomplete observer, timeout or excessive end-to-remove interval fails even if the browser eventually closes.

## Trace integrity, clocks and analysis

Chrome Tracing starts before navigation and stops only after actual removal or the original failure/outer safety deadline. Fixed categories and a128MiB `recordUntilFull` buffer are used; sampling, systrace, screenshots and heap dumps are absent. Required category absence fails without adapting/retrying. `Tracing.tracingComplete` must explicitly report no data loss; the raw uncompressed JSON stream must reach EOF, fit256MiB, preserve all bytes, and have a SHA256 receipt. Buffer-full signals, missing final markers, incomplete stream or parser errors invalidate the trace. Partial evidence remains saved.

Capture/ownership timeouts are separate from animation gates: ordinary CDP commands10 s, each stream read at most30 s within one total60 s stream budget, stream close10 s, owned browser close15 s, and server close10 s. Available prefixes receive byte/hash receipts even after a stream error or reported data loss. Actual file size and SHA are checked after browser/server closure, including short-write handling. The workflow adds a420 s owned diagnostic-process deadline and preserves its exit status. These bounds cannot convert a failed original12 s startup or5 s stop into a pass. Failed resource closure remains unverified and prevents analysis/qualification.

UserTiming entry times map page milliseconds to trace microseconds. Multiple observed markers, including final render and cleanup, must support a common offset. Browser clock-sync command send/ack times are retained only as command boundaries; they are not GPU durations. The original profile `samples.t` describes the preceding film state before a tick advances it. The analyzer retains both preceding and following renderer submissions and page/trace markers rather than assigning a long interval to the next visible photograph by assumption.

Offline analysis runs only after browser and HTTP server close. It preserves integer trace IDs, maps process/thread names, and records interval overlap without summing nested events as exclusive costs. B/E events are paired in stable timestamp order within each process/thread, while original indices and reordered/boundary/name-mismatch records remain available. Main/style/raster/upload/compositor/GPU categories are descriptive. Trace events are not attributed to a presented frame unless frame/flow identifiers support that relationship. Missing IDs, unsupported categories or absent events leave attribution **unresolved**. SwiftShader GPU-process work does not establish physical GPU performance, and an asynchronous observation delay is not GPU execution time.

Trace, wrappers, source metadata, marks and bounded layout reads add CPU/memory work. All timings include that work; no overhead is subtracted and no FPS delta against ordinaryCI is reported. The unchanged internal strict60 gate is saved with all scene tails, including failure. Diagnostic success never qualifies a release or counts toward the physical hardware0/3 gate.

## CI entry points

```sh
node diagnostics/glass-trace54/run.mjs prepare OUTPUT REPOSITORY WRITER_ADAPTER_STATE CHROMIUM_HEADLESS_SHELL
node diagnostics/glass-trace54/run.mjs run OUTPUT
```

The `prepare` command is static and creates a fresh output directory. The `run` command refuses local execution and checks `GITHUB_ACTIONS=true`, `GITHUB_RUN_ATTEMPT=1`, the original source fence and the exact prepared environment before it launches anything. A semantic writer counterexample may still permit an independent trace after proven closure; its original nonzero status remains a failed diagnostic result. Any failed trace plan is retained and is not retried or expanded.

## Primary API references

- [Chrome DevTools Protocol: Tracing](https://chromedevtools.github.io/devtools-protocol/tot/Tracing/) documents stream mode, buffer configuration, clock sync, completion and data-loss reporting. The implementation also uses the matching Playwright1.55 protocol type declarations, rather than assuming every newer tip-of-tree method exists in Chrome140.
- [Chrome DevTools Protocol: IO](https://chromedevtools.github.io/devtools-protocol/tot/IO/) defines sequential stream reads, base64 flags, EOF and handle closure.
- [Chromium trace event reading](https://www.chromium.org/developers/how-tos/trace-event-profiling-tool/trace-event-reading/) explains process/thread tracks and duration versus thread/self time. The analyzer does not equate asynchronous span duration with CPU or GPU execution.

Status: static implementation awaiting root review and one CI execution window. No trace has been run by creating these files.
