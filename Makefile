.DEFAULT_GOAL := all
.PHONY: all deps readme check test python build smoke release clean

# The Python package, and the TypeScript tests that talk to it, need 3.12 or later.
PYTHON ?= python3
export PYTHON

# The golden path: from a fresh clone to a verified build, in one word.
# CI has no macOS translator: there test/readme.test.ts alone says whether README.ko.md is behind.
all: deps $(if $(CI),,README.ko.md) check test python build smoke
	@echo "✓ 공항: typecheck, tests, python, build and smoke test all green"

# In CI the lockfile is the law: a dependency that has drifted from it fails the build.
deps:
	@bun install $(if $(CI),--frozen-lockfile)

# README.ko.md is README.md in Korean, never written by hand: `bun tools/readme-map.ts` draws the
# pictures at the top of both (with the EN / KO switch) and `bun tools/readme-ko.ts` makes the Korean one
# with macOS's translator (seconds once this Mac has done it before). Made again whenever README.md is
# newer; `make test` fails while README.ko.md is behind it.
README.ko.md: README.md tools/readme-map.ts tools/readme-ko.ts
	bun tools/readme-map.ts
	bun tools/readme-ko.ts
readme:
	bun tools/readme-map.ts
	bun tools/readme-ko.ts

check:
	@bun run typecheck

test:
	@$(PYTHON) -c 'import sys; sys.exit(sys.version_info < (3, 12) and "make: $(PYTHON) is older than 3.12; run with PYTHON=python3.12")'
	@bun test

# The Python package on its own: python/, standard library only.
python:
	@cd python && PYTHONPATH=src $(PYTHON) -m unittest discover -s tests

build:
	@bun run build

# The built file, run for real on every runtime that is installed here.
smoke: build
	@bun test/smoke.mjs
	@if command -v node >/dev/null; then node test/smoke.mjs; fi
	@if command -v deno >/dev/null; then deno run -A --no-lock test/smoke.mjs; fi

# Tag and push the version in package.json, with dist/ on the tag so it installs from GitHub.
release:
	@scripts/release.sh

clean:
	@rm -rf dist
