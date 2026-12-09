# Photo writer54: one real CSSOM semantics diagnostic

This is an independent diagnostic directory. It does not change the homepage repository, frozen53, temple50, or the unfinished Bitmap experiment. The fixture loads no photographs, fonts, production animation, canvas or WebGL. It makes no FPS, pixel-equivalence, full-film, hardware or release claim.

## Source identity

- A loads the exact `photos49.js` Git blob and calls its exported `ZTPhotos.createStyleWriter()` without editing that function.
- B executes the exact61-byte35 declaration `function set(node,k,v){if(node.style[k]!==v)node.style[k]=v;}`. Its surrounding indentation/newline is not part of the extracted function.
- The full35 and49 `photos.js` blobs,49 `render.js`, extracted35 function and original49 factory source text are frozen under `inputs/`. `source-provenance.json` records the commit, Git blob and SHA-256.
- Browser bootstrap and final observations compare the two executing function `toString()` values to these frozen inputs. The full35 compositor and49 renderer are never executed.

## Fixed scope

There are **66 cases**: eight value families times eight scenarios, plus two mandatory comparator controls. The first seven families cover production `display`, `transform`, `opacity`, `zIndex`, `clipPath`, `maskImage` and `visibility` properties. Values follow actual source construction; they are representative source-derived inputs, not observed film-frame camera values.

The eighth family explicitly tests the requested opacity string **`'0.500'`**. This is an extra API-level control. Production opacity uses `String(number)`; a numeric `.5` produces `'0.5'`, not `'0.500'`. Actual production transform uses three/seven decimal formatting, fallback glass polygon uses two decimals, and gradient values use the recorded source templates. The raw frozen producer snippets are carried with every family.

The eight scenarios are repeated requests and request changes; external different value; removal; replacement `cssText`; same-value priority-only change; the same priority-only change with a competing author `!important` rule; a different external value with `!important`; and same-value priority change through `cssText`.

Every step records named and IDL serialized values, priority, computed value, full `cssText` and each writer's return metadata. Return values are recorded but not compared: the production call sites ignore them, and the35 function returns `undefined`. The three requested semantic fields are compared without tolerances. Actual canonicalization is observed, not assumed.

Priority-only cases verify that the mutation kept the serialized value unchanged while changing priority from empty to `important`. The competing rule provides a controlled way for a priority difference to affect the computed value; it is not a claim that the production stylesheet already contains that rule.

Two controls deliberately mutate only B after a shared prime: one must change serialized/computed opacity, the other must change priority while retaining equal serialized/computed opacity. Missing or failed controls invalidate qualification.

## Execution and output

Only root may execute the plan in its coordinated exclusive browser window. Preparation and data tests do not launch a browser.

```sh
node run.mjs prepare /absolute/new/plan-directory
node run.mjs run /absolute/new/plan-directory
```

Use the Node executable recorded by preparation. The plan freezes the harness/input/case/package identities, Chromium version metadata and launch configuration. It uses one fresh headless Chromium process, one context and one page; each case creates fresh independent nodes and an A cache. There are no retries, external resources, font repairs, waits for animation, screenshots or performance timing. The optional `WRITER54_EXECUTABLE_PATH` is read only at preparation; absent that, the frozen Playwright package chooses its standard Chromium executable and the actual path/version are recorded during execution.

`started.json` is created exclusively and prevents rerunning the same plan directory. All66 cases remain in order even after semantic differences or individual case errors; each raw case is persisted before proceeding. If the browser becomes unusable, remaining fixed cases receive explicit failed observations rather than disappearing. Fatal setup/transport failures remain fatal and are not retried.

`result.json` records the fixed-case completeness, source/function identity, positive controls, all page/network/server errors, closure outcomes and final errors observed after both browser/server closure. Browser-close failure still attempts server close. `all-differences.json` preserves every semantic counterexample, with production-form versus extra-control labels. No screenshot or image data is collected.

`diagnosticQualified` means the planned observations and controls were obtained cleanly. `semanticEquivalencePassed` additionally requires no semantic differences. **A completed counterexample can have `diagnosticQualified: true` and `semanticEquivalencePassed: false`.** Exit1 records either semantic inequality or infrastructure/qualification failure; it is not permission to rerun for a different outcome. Performance and release qualification are always false.

The first CPU validation is syntax plus the pure provenance/input/reduction tests. These tests do not emulate CSS behavior or establish the browser result. Root must review the frozen plan before the single browser execution.
