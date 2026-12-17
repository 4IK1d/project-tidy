# Game Feedback

Record confirmed Engine, SDK, template, build, asset, runtime, or browser issues
encountered while developing this game. This file and the root `README.md` are
shipped unchanged in the Web ZIP. Keep credentials and private URLs out of it.

### 2026-12-17 — Engine 0.6.0 produces zero Pack assets, so nothing builds

- Scope: build
- Reproduction: create a project with `@forgeax/engine@0.6.0` (`project new --template game-3d`),
  then run `pnpm exec forgeax project build` or `pnpm exec forgeax dev start`.
- Expected: every `assets/**/*.pack.ts` source materializes its declared outputs.
- Actual: `pack-source-output-invalid: expected one terminal dynamic Pack product for every source subject`
  with `detail.sourcePath` pointing at the first subject (`assets/camera/camera.pack.ts`).
  `forgeax asset verify --json` reports `unmaterializedScriptablePackCount: 10` and only the two
  non-scriptable assets (`physics.pack.json`, `guide.ui.html.meta.json`) resolve, so the failure is
  every TypeScript Pack source, not one file.
- Evidence: reproduced on an untouched `game-3d` template created in a separate directory; the same
  Pack modules import and their `build()` returns outputs when loaded directly with Node, so the
  producer, not the game code, is the failing side. `.forgeax/ddc/build-cache/scriptable-pack-*`
  caches the empty result, so later runs fail in under a second until those caches are removed.
- Status: workaround — pin `@forgeax/engine@0.7.0`, which builds the same template successfully
  (229 artifacts, 26 MB). Recorded here because a fresh 0.6.0 template cannot be built on this machine.

### 2026-12-17 — `assets.update` on a runtime-created material breaks the frame

- Scope: runtime
- Reproduction: `assets.create(Materials.standard(...))` for a prop material, then
  `assets.update(handle, { emissive, emissiveIntensity })` from an `Update` system (the flat
  value-name patch documented for materials).
- Expected: the material's emissive values change and the frame keeps rendering.
- Actual: the run loses the page shortly afterwards — `project play` reports
  `page.evaluate: Execution context was destroyed, most likely because of a navigation`, the world
  identity changes, and the next `waitFor` reads a freshly restarted game. No console or page error
  and `execution.fault` stays `null`, so the symptom surfaces only as an unexplained reload.
- Evidence: `artifacts/play/scripts/tidy-playthrough/play.json` step timeline; removing the call
  removed the reload.
- Status: workaround — keep runtime-created materials immutable. The cabinet highlight now moves a
  pre-built emissive plate (`world.set(entity, Transform, ...)`) instead of touching a material.

```markdown
### YYYY-MM-DD — Short issue title

- Scope: Engine | SDK | template | build | asset | runtime | browser
- Reproduction: exact command or smallest user-visible sequence
- Expected: what should happen
- Actual: what happened
- Evidence: log, screenshot, URL, or commit path
- Status: open | workaround | fixed | blocked
```
