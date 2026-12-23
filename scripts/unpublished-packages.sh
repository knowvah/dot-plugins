#!/usr/bin/env bash
#
# Prints a JSON list of the released packages whose current version is not on
# npm yet, such as ["packages/core"]. Changes nothing. Used by release.yml.
#
# The list and its order come from the release-please manifest, so private
# packages are never in it. Any answer from npm but "yes" or "no" is an error:
# guessing could skip a release without anyone noticing.
#
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

REGISTRY="${NPM_REGISTRY:-https://registry.npmjs.org}"

missing=()
for dir in $(jq -r 'keys_unsorted[]' .release-please-manifest.json); do
  name="$(jq -r .name "$dir/package.json")"
  version="$(jq -r .version "$dir/package.json")"
  status="$(curl --silent --output /dev/null --write-out '%{http_code}' \
    --max-time 30 --retry 3 "$REGISTRY/${name/\//%2f}/$version")" || true
  case "$status" in
    200) ;;
    404) missing+=("$dir") ;;
    *) echo "npm answered $status for $name@$version. Run this again later." >&2; exit 1 ;;
  esac
done
jq --null-input --compact-output '$ARGS.positional' --args ${missing[@]+"${missing[@]}"}
