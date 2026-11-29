#!/bin/sh
# Tag a release that installs straight from GitHub.
#
#   make release
#
# dist/ is built, not kept on master, so `bun add github:justin06lee/gonghang`
# would find nothing to import. The release tag points instead at a commit
# made on top of master that adds the built dist/. master itself never holds
# it. The Python package in python/ rides on the same tag.
set -eu
cd "$(dirname "$0")/.."

version=$(bun -e 'console.log(require("./package.json").version)')
tag="v$version"
python_version=$(sed -n 's/^version = "\(.*\)"/\1/p' python/pyproject.toml)
module_version=$(sed -n 's/^__version__ = "\(.*\)"/\1/p' python/src/gonghang/__init__.py)

fail() { echo "release: $*" >&2; exit 1; }
[ "$python_version" = "$version" ] || fail "python/pyproject.toml says $python_version, package.json says $version"
[ "$module_version" = "$version" ] || fail "gonghang.__version__ says $module_version, package.json says $version"
[ "$(git branch --show-current)" = master ] || fail "release from master"
[ -z "$(git status --porcelain)" ] || fail "commit or stash your changes first"
git fetch -q origin
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/master)" ] || fail "master and origin/master differ: push or pull first"
! git rev-parse -q --verify "refs/tags/$tag" >/dev/null || fail "$tag already exists"

make all  # typecheck, every test, build, smoke

git switch -q --detach
git add -f dist
git commit -q -m "release: $tag, with dist/ built so it installs from GitHub" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git tag -a "$tag" -m "Release $tag"
git switch -q master
git push -q origin "$tag"
echo "✓ $tag pushed: github:justin06lee/gonghang#$tag"
