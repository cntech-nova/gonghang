# 공항 — architecture

The shape of this project, for a model that has never seen it: where to change what, the stack it is built as, how the parts connect, where things are, how to run it. Where the work stands — git, decisions, what worked and what didn't, what's open — is in catchup.md beside this file.
Don't edit this file: ruri writes it. `ruri architecture` prints it with every line numbered, and once you have read it that way you can put right what your work changed — `ruri architecture add|set|drop <section> …`. The user corrects it on the architecture page.

Read from the repo at b103938; folded forward from finished turns since. Where it and the code disagree, the code is right.

공항 (npm: @justin06lee/gonghang) is a zero-dependency TypeScript library that lets independently running components exchange typed messages and request/answer calls through a shared contract type. It is meant to be dropped into any project as a ports-and-adapters layer, with the transport (same process, worker, WebSocket, child process, TCP) swapped by changing one line.

## The stack, top to bottom

1. **Docs** — README and guide with diagrams, plus the logo asset (`./, docs/, assets/ · 1 file`)
2. **Examples** — Runnable worker, child process and WebSocket demos sharing one contract (`examples/`)
3. **Library** — TypeScript, no dependencies: connect, port verbs, memory, worker, broadcast, websocket, lines and custom adapters in one file (`src/`)
4. **Python port** — Python 3.12+ standard library port that speaks the same JSON line frames as lines() (`python/`)
5. **Tests** — bun test suites, compile-time contract checks, and a cross-runtime smoke test of the built file (`test/`)
6. **Build and release** — Makefile golden path, bun scripts, TypeScript build config, lockfile, and release script that tags dist/ (`./, scripts/ · 5 files`)
7. **Runtime** — bun, node, deno and browsers, which the library runs on

## How it flows

- **A message to a worker:** examples/worker/main.ts (port.send order.placed) → worker(thread) adapter in src/index.ts (postMessage) → examples/worker/worker.ts (port.on order.placed) → examples/worker/worker.ts (port.send order.ready after 200ms) → worker(self) adapter in src/index.ts (postMessage back) → examples/worker/main.ts (port.on order.ready)
- **A question to a child process:** examples/process/parent.ts (port.ask price) → lines(child.stdout, child.stdin) adapter in src/index.ts → examples/process/child.ts (lines(process.stdin, process.stdout)) → examples/process/child.ts (port.answer price) → lines adapter writes the reply frame as one JSON line → examples/process/parent.ts (ask resolves)
- **A client asks a WebSocket server:** examples/websocket/client.ts (port.ask price) → websocket(socket) adapter in src/index.ts → examples/websocket/server.ts (Bun.serve websocket message) → custom(send) link calls receive → examples/websocket/server.ts (port.answer price) → custom(send) link sends the reply via ws.send → examples/websocket/client.ts (ask resolves)

## Where things are

- src/index.ts — the whole library: contract types, connect, ports, and every adapter
- python/src/gonghang/__init__.py — the Python port over JSON line frames
- python/tests/test_port.py — Python ports talking over real pipes
- test/ — bun test suite and fixtures (test/fixtures/), with contract.ts shared by tests
- test/types.ts — compile-time checks that @ts-expect-error mistakes stay mistakes
- test/smoke.mjs — runs the built dist/index.js on bun, node and deno
- test/readme.test.ts — checks the README map block and README.ko.md
- examples/ — worker, process and websocket demos sharing examples/contract.ts
- docs/guide.md — the guide, with diagrams in docs/diagrams/
- assets/gonghang.svg — the logo used in the README
- assets/icon.svg — 24 px outline icon drawn inside this project's box on README maps
- tools/readme-map.ts, tools/readme-ko.ts — write the README map block and the Korean README.ko.md
- scripts/release.sh — tags the version and pushes dist/ on the tag
- Makefile — the golden path: deps, check, test, python, build, smoke, readme, release, clean
- package.json — scripts, devDependencies, and main ./dist/index.js
- tsconfig.build.json — build config that emits dist/

## How to run it

- make — full golden path: install, typecheck, tests, Python tests, build, smoke test
- make test — checks Python is 3.12+, then runs bun test
- bun run typecheck — tsc --noEmit, including test/types.ts contract checks
- make python — runs the Python port's unittest suite with PYTHONPATH=src
- make build — rm -rf dist, then tsc -p tsconfig.build.json
- make smoke — builds, then runs test/smoke.mjs on bun, node and deno when installed
- make release — runs scripts/release.sh to tag the package.json version with dist/
- bun examples/process/parent.ts — runs the child-process example (worker and websocket examples are alike)

## Conventions

- Use bun as the package manager; bun.lock is committed
- In CI, install with bun install --frozen-lockfile (make deps does this when CI is set)
- Keep src/index.ts free of dependencies: it is the whole library
- The Python port needs Python 3.12 or later and uses only the standard library
- Run make before calling work done: it covers typecheck, tests, Python, build and smoke
- Ship with make release, which tags the package.json version with dist/
- prepublishOnly runs typecheck and tests before publishing; do not bypass it

## What it does

- Typed send/on and ask/answer over a shared contract type
- Pluggable adapters: memory, worker, broadcast, websocket, lines, custom
- Custom adapter from send and listen, with a gone callback
- Per-call ask timeouts, where 0 waits indefinitely
- Opt-in relay forwarding frames between adapters
- Optional stack traces sent back with errors
- tap and onError hooks for observing traffic and failures
- Input close fails pending asks; already-due answers still sent
- Size-capped line framing for untrusted stream peers
- Python port speaking the same JSON line frames, standard library only
- Zero dependencies in a single source file
- Runnable worker, child process, and WebSocket examples
