#!/usr/bin/env bash
set -euo pipefail

fail() {
  echo "::error::[fork-guard] $*" >&2
  exit 1
}

echo "[fork-guard] Verifying Apparux/Monitor-SAO invariants..."

# 1. No leftover Git conflict markers in tracked files (excluding sync helper scripts)
if git grep -nE '^(<<<<<<< |>>>>>>> |\|\|\|\|\|\|\| )' -- . ':!.github/scripts/' >/dev/null 2>&1; then
  git grep -nE '^(<<<<<<< |>>>>>>> |\|\|\|\|\|\|\| )' -- . ':!.github/scripts/' >&2
  fail "Found unresolved Git conflict markers"
fi

# 2. Validate theme.json and package.json alignment + fork metadata & custom settings
python3 - <<'PY'
import json, sys
from pathlib import Path

pkg = json.loads(Path("package.json").read_text(encoding="utf-8"))
theme = json.loads(Path("theme.json").read_text(encoding="utf-8"))

if theme.get("url") != "https://github.com/Apparux/Monitor-SAO":
    print(f"theme.json url mismatch: {theme.get('url')!r}", file=sys.stderr)
    sys.exit(1)

if theme.get("short") != "sao":
    print(f"theme.json short mismatch: {theme.get('short')!r}", file=sys.stderr)
    sys.exit(1)

if pkg.get("version") != theme.get("version"):
    print(f"Version mismatch: package.json={pkg.get('version')!r} vs theme.json={theme.get('version')!r}", file=sys.stderr)
    sys.exit(1)

keys = {item.get("key") for item in theme.get("config", []) if isinstance(item, dict)}
required_keys = {"showNodeTags", "showIpStack", "showRouteBadges", "showTriNetDetails"}
missing = sorted(required_keys - keys)
if missing:
    print(f"theme.json lost fork config keys: {missing}", file=sys.stderr)
    sys.exit(1)
PY

# 3. build-package.yml keeps fork browser tests & packaging
grep -Fq 'npm run test:browser' .github/workflows/build-package.yml \
  || fail ".github/workflows/build-package.yml lost npm run test:browser"
grep -Fq 'npm run package' .github/workflows/build-package.yml \
  || fail ".github/workflows/build-package.yml lost npm run package"

# 4. Core fork feature files still present
for required in \
  src/components/node/NodeRouteBar.tsx \
  src/components/node/NodeTriNetDetails.tsx \
  src/utils/routeProbe.ts \
  scripts/route-browser.mjs; do
  [[ -f "$required" ]] || fail "Required fork file missing: $required"
done

echo "[fork-guard] All Apparux/Monitor-SAO invariants verified."
