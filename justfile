# justfile

set shell := ["bash", "-c"]

# -----------------------------------------------------------------------------
# Configuration
# -----------------------------------------------------------------------------

ui_pkg := "crates/tasklens-ui"
docs_pkg := "docs"
scripts_pkg := "scripts"
core_pkg := "crates/tasklens-core"
store_pkg := "crates/tasklens-store"

# List available commands
_default:
    @just --list

# -----------------------------------------------------------------------------
# Build Commands
# -----------------------------------------------------------------------------

# Build all packages
build: build-core build-store build-ui

# Build tasklens-ui
build-ui:
    cd {{ui_pkg}} && chronic dx build --platform web

# Build tasklens-ui for e2e in release mode
build-ui-release:
    cd {{ui_pkg}} && chronic dx build --platform web --release --debug-symbols=false

# Build tasklens-ui for e2e in release mode with explicit test hooks enabled.
build-ui-release-e2e:
    cd {{ui_pkg}} && chronic dx build --platform web --release --debug-symbols=false --features e2e-test-hooks

# Build tasklens-ui for e2e in debug mode
build-ui-debug:
    cd {{ui_pkg}} && chronic dx build --platform web --features e2e-test-hooks

# Build tasklens-core
build-core:
    chronic cargo build -p tasklens-core

# Build tasklens-store
build-store:
    chronic cargo build -p tasklens-store

# -----------------------------------------------------------------------------
# Style & Linting Commands
# -----------------------------------------------------------------------------

# Run all style checks
[parallel]
check-style: check-format check-xtask-all check-biome-root check-dioxus-upstream-styling

# Check formatting (all files from root)
check-format:
    chronic pnpm prettier --check .

# Check biome for root
check-biome-root:
    chronic pnpm biome check .

# Guardrails for app-owned usage of upstream-styled Dioxus controls
check-dioxus-upstream-styling:
    chronic bash scripts/check-dioxus-upstream-styling.sh

# Run all xtask checks
check-xtask-all:
    chronic cargo xtask check-all

# -----------------------------------------------------------------------------
# Type Checking Commands
# -----------------------------------------------------------------------------

# Run all type checks
[parallel]
check-types: check-types-root check-types-scripts check-types-ui

# Check types for root
check-types-root:
    pnpm tsc --noEmit

# Check types for scripts
check-types-scripts:
    cd {{scripts_pkg}} && pnpm tsc --noEmit

# Check types for tasklens-ui
check-types-ui:
    cd {{ui_pkg}} && pnpm tsc --noEmit

# -----------------------------------------------------------------------------
# Rust Commands
# -----------------------------------------------------------------------------

# Run all rust checks
[parallel]
check-rust: check-rust-fmt check-clippy check-wasm

# Check rust formatting
check-rust-fmt:
    cargo fmt --all -- --check

# Check clippy
check-clippy:
    chronic cargo clippy --workspace --all-targets -- -D warnings

# Check compilation for WASM target with strict lints
check-wasm:
    chronic cargo clippy --workspace --target wasm32-unknown-unknown -- -D warnings

# Check pebble task graph
check-pebble:
    chronic pebble check

# -----------------------------------------------------------------------------
# Test Commands
# -----------------------------------------------------------------------------

# Run all unit tests
test: test-scripts test-rust

# Run unit tests for scripts (pass through vitest args after `--`)
test-scripts *args:
    cd {{scripts_pkg}} && chronic pnpm test {{args}}

# Run unit tests for rust crates
test-rust:
    chronic cargo nextest run --workspace

# Install the Chromium build that the current Playwright version needs. Each
# Playwright upgrade needs a new one; otherwise this is a fast no-op.
install-playwright-browser:
    cd {{ui_pkg}} && chronic pnpm exec playwright install chromium

# Run all e2e tests
test-e2e *args: install-playwright-browser build-ui-release-e2e
    cd {{ui_pkg}} && WEB_DIST_DIR=../../target/dx/tasklens-ui/release/web/public pnpm exec playwright test {{args}}; \
    e=$?; \
    cargo xtask fix-junit test-results/junit.xml {{ui_pkg}}; \
    exit $e

# Run e2e tests for desktop
test-e2e-desktop *args: install-playwright-browser build-ui-release-e2e
    cd {{ui_pkg}} && WEB_DIST_DIR=../../target/dx/tasklens-ui/release/web/public pnpm exec playwright test --project=e2e-desktop {{args}}; \
    e=$?; \
    chronic cargo xtask fix-junit test-results/junit.xml {{ui_pkg}}; \
    exit $e

# Run e2e tests for mobile
test-e2e-mobile *args: install-playwright-browser build-ui-release-e2e
    cd {{ui_pkg}} && WEB_DIST_DIR=../../target/dx/tasklens-ui/release/web/public pnpm exec playwright test --project=e2e-mobile {{args}}; \
    e=$?; \
    chronic cargo xtask fix-junit test-results/junit.xml {{ui_pkg}}; \
    exit $e

# Run all e2e tests in debug mode
test-e2e-debug *args: install-playwright-browser build-ui-debug
    cd {{ui_pkg}} && WEB_DIST_DIR=../../target/dx/tasklens-ui/debug/web/public pnpm exec playwright test {{args}}; \
    e=$?; \
    chronic cargo xtask fix-junit test-results/junit.xml {{ui_pkg}}; \
    exit $e

# Run e2e tests for desktop in debug mode
test-e2e-desktop-debug *args: install-playwright-browser build-ui-debug
    cd {{ui_pkg}} && WEB_DIST_DIR=../../target/dx/tasklens-ui/debug/web/public pnpm exec playwright test --project=e2e-desktop {{args}}; \
    e=$?; \
    chronic cargo xtask fix-junit test-results/junit.xml {{ui_pkg}}; \
    exit $e

# Run e2e tests for mobile in debug mode
test-e2e-mobile-debug *args: install-playwright-browser build-ui-debug
    cd {{ui_pkg}} && WEB_DIST_DIR=../../target/dx/tasklens-ui/debug/web/public pnpm exec playwright test --project=e2e-mobile {{args}}; \
    e=$?; \
    chronic cargo xtask fix-junit test-results/junit.xml {{ui_pkg}}; \
    exit $e

# -----------------------------------------------------------------------------
# Orchestration Commands
# -----------------------------------------------------------------------------

# Full validation (static analysis)
[parallel]
check: check-deps-root check-syncpack-root check-style check-types check-rust check-pebble

# The "ultimate" verification command
verify: fix check test test-e2e

# Development server
dev:
    dx serve --platform web --package tasklens-ui

# -----------------------------------------------------------------------------
# Core Audit Commands
# -----------------------------------------------------------------------------

# Run full dead code detection suite (Lints + Dependencies)
audit: check-clippy check-xtask-all check-deps-root udeps

# Check for unused dependencies in Cargo.toml
# Note: Requires nightly toolchain and cargo-udeps installed
udeps:
    chronic cargo +nightly udeps --all-targets --all-features

# Check syncpack
check-syncpack-root:
    chronic pnpm syncpack lint --dependency-types dev,local,overrides,peer,pnpmOverrides,prod,resolutions

# Check dependencies
check-deps-root:
    chronic pnpm knip

# -----------------------------------------------------------------------------
# Fix Commands
# -----------------------------------------------------------------------------

# Run all auto-fixes
fix: fix-style fix-syncpack-root fix-rust fix-pebble

# Fix pebble task graph
fix-pebble:
    chronic pebble check --fix

# Run all style fixes
fix-style: fix-format fix-biome-root

# Fix formatting (all files from root)
fix-format:
    pnpm prettier --write . | grep -v "(unchanged)$" || true

# Fix biome for root
fix-biome-root:
    pnpm biome check --write .

# Fix syncpack
fix-syncpack-root:
    pnpm syncpack fix --dependency-types dev,local,overrides,peer,pnpmOverrides,prod,resolutions

# Fix rust (standard cargo fix)
fix-rust:
    cargo fmt
    cargo fix --workspace --allow-dirty --allow-staged

# -----------------------------------------------------------------------------
# Setup & Maintenance
# -----------------------------------------------------------------------------

# Install the `dx` version that matches the Dioxus crates in Cargo.lock.
# Requires cargo-binstall.
install-dx:
    spec=$(cargo pkgid --locked dioxus) && cargo binstall dioxus-cli --version "${spec##*@}" --locked -y --force

# Install required tools (cargo-udeps)
install-tools:
    rustup toolchain install nightly
    cargo install cargo-udeps --locked
