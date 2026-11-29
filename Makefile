.DEFAULT_GOAL := all
.PHONY: all deps check test python build smoke release clean

# The Python package, and the TypeScript tests that talk to it, need 3.12 or later.
PYTHON ?= python3
export PYTHON

# The golden path: from a fresh clone to a verified build, in one word.
all: deps check test python build smoke
	@echo "✓ 공항: typecheck, tests, python, build and smoke test all green"

# In CI the lockfile is the law: a dependency that has drifted from it fails the build.
deps:
	@bun install $(if $(CI),--frozen-lockfile)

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
