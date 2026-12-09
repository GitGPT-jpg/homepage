# Isolated experiment: full analytic backing-buffer overwrite

Base: a97b5a34ba159abea296e3bf485d6c8949993cfc (flight35). This is not a release candidate.

The earlier opaque specialization changed the shader and the clear together. This experiment isolates only the redundant explicit clear on the existing analytic path when its integer scissor covers the entire drawing buffer. The shader writes every fragment, including transparent halo pixels. The original full-screen triangle, exact per-fragment geography, texture sources, mipmaps, anisotropy, native backing, day specialization, mesh priority and stationary cache remain unchanged. The option is off by default; the site does not enable it.

The isolated browser check uses the repository textures and real flight camera geometry (zero mouse displacement), poisons the actual framebuffer, requires byte-identical RGBA and proves the enabled/disabled draw-path counters. Partial bounds, transparent corners, offscreen and stationary cache are negative controls. ABBA twice per eligible trajectory view is fixed before sampling; all observations are retained. SwiftShader is diagnostic only. Missing/disjoint timer results are not evidence of a speedup. No repeat or further DPR expansion is warranted after a negative result. Native DPR2/DPR3, physical GPU, complete film, main/direct predecessor comparison, Andes pixel acceptance and Beijing acceptance are still required before enabling or merging this path.

This branch is isolated from the canonical point identity and map-handoff repair. No changes to main, cinematic-flight14, imagery, CSS, time, point count, or existing acceptance thresholds.
