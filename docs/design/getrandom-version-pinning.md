# getrandom Version Pinning

## Status

**Updated (Dec 22, 2026)** - `automerge` now uses `getrandom v0.4.x`. `samod` is the last dependency that needs `v0.3.x` in the browser.

## Context

The workspace and `automerge` use `getrandom v0.4.x`. `samod` and `samod-core` (version `0.16.0`) depend on `rand v0.9`, which requires `getrandom v0.3.x`.

Cargo treats `0.3.x` and `0.4.x` as incompatible, so the build contains both versions.

To make both work in WASM, we:

1. Depend on `getrandom v0.4.x` in the workspace with the `wasm_js` feature.
2. Depend on `getrandom v0.3.x` (aliased as `getrandom_03` in `Cargo.toml`) with the `wasm_js` feature in `tasklens-core`. No code uses it directly; it only turns the feature on for `samod`.

## Future Action

Once `samod` moves to a `rand` version that uses `getrandom v0.4.x`:

1. Update `samod` in the workspace.
2. Remove `getrandom_03` from `workspace.dependencies`, `tasklens-core`, and `renovate.json5`.
3. Check that `cargo tree --target wasm32-unknown-unknown -i getrandom@0.3` finds nothing.
