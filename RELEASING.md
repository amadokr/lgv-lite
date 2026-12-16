# Releasing

Releases are tagged on `main`. The version is the `version` field in `package.json`.

## Checklist

1. Make sure CI is green on `main`.
2. Move the **Unreleased** entries in `CHANGELOG.md` under a new heading `## [x.y.z] - YYYY-MM-DD` that matches `package.json`.
3. Build and test locally:

   ```bash
   npm install
   npm test
   npm pack --dry-run   # should list only the bundle, types, README.md, LICENSE and package.json
   ```

4. Commit, then tag and push:

   ```bash
   git tag vx.y.z
   git push origin main vx.y.z
   ```

5. The **Release** workflow builds and tests the tag, then creates a draft GitHub release with `layout-grid-viewer.lite.min.js` and `layout-grid-viewer-lite.zip` attached. Check the draft, paste the changelog section into the notes and publish it.
6. Optional: publish to npm with `npm publish` (runs the build through `prepack`). Check `npm pack --dry-run` again first.

## Project page

The project page lives in `docs/` and is served by GitHub Pages (Settings › Pages › Deploy from a branch › `main` / `docs`). `docs/lgv-lite.js` and `docs/layout-grid-viewer-lite.zip` are the bundle and the demo ZIP of the release, so update them together with the version.
