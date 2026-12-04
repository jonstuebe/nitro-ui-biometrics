# nitro-ui-biometrics

- `package/` is the published npm package: the Nitro spec in `src/Biometrics.nitro.ts`, the public API in `src/index.ts`, Swift in `ios/`, Kotlin in `android/`.
- `example/` is a NitroUI app (`BiometricsExample`) with one screen that calls the whole API.

## Regenerate Nitrogen bindings

After changing `package/src/Biometrics.nitro.ts` or `package/nitro.json`:

```sh
cd package
bun install
bun run specs   # nitrogen . --out nitrogen/generated
```

`package/nitrogen/generated/` is committed and shipped; commit the regenerated files. Namespaces: C++ `nitroui::biometrics`, Kotlin `com.margelo.nitro.nitroui.biometrics`, Swift module `NitroBiometrics`.

## Typecheck

```sh
cd package && bun run typecheck
cd example && bun run typecheck
```

## Build the example

The example depends on `file:../package`, which bun copies into `example/node_modules`. After editing the package, refresh the copy with `bun install --force` in `example/` (or `bun remove nitro-ui-biometrics && bun add nitro-ui-biometrics@file:../package`).

```sh
cd example
bun install
bun run nitro-ui ios --build-only
bun run nitro-ui android --build-only
```

Build output lands in `example/.nitro/`, `example/android/app/build` and `example/android/.gradle`; delete it when done, each build is several GB.

## Root README

`package/README.md` is a copy of the root `README.md` (npm shows that one). Edit the root one and copy it over.

## Release

Bump `package/package.json` and `CHANGELOG.md`, then `npm pack --dry-run` in `package/` and check the file list.
