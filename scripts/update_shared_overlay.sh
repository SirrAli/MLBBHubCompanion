#!/usr/bin/env bash
# Copies the floating window from WildRiftFireCompanion, the only place it is changed.
# With --check it changes nothing, and fails if the two copies differ. See overlay/README.md.
set -euo pipefail
cd "$(dirname "$0")/.."

home=$(mktemp -d)
trap 'rm -rf "$home"' EXIT
git clone --quiet --depth 1 --filter=blob:none --sparse \
  https://github.com/SirrAli/WildRiftFireCompanion.git "$home"
git -C "$home" sparse-checkout set overlay
if [ ! -f "$home/overlay/build.gradle.kts" ]; then
  echo "::error::WildRiftFireCompanion has no overlay folder on its main branch."
  exit 1
fi

if [ "${1:-}" = "--check" ]; then
  if ! diff -r --exclude=build "$home/overlay" overlay; then
    echo "::error::overlay/ differs from WildRiftFireCompanion. Change it there, then run scripts/update_shared_overlay.sh."
    exit 1
  fi
else
  rm -rf overlay
  cp -r "$home/overlay" overlay
fi
