#!/usr/bin/env bash
# scripts/check_cameras.sh against made-up camera lists (no Mac needed).
# Run: bash tests/test_check_cameras.sh
SCRIPT="$(cd "$(dirname "$0")/.." && pwd)/scripts/check_cameras.sh"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
failed=0

# check <what> <expected exit code> <camera name>...
check() {
    local what=$1 want=$2 name got
    shift 2
    {
        echo '#!/bin/sh'
        echo "cat <<'LIST'"
        printf 'Camera:\n\n'
        for name in "$@"; do printf '    %s:\n\n      Model ID: UVC Camera\n      Unique ID: 0x1\n\n' "$name"; done
        echo LIST
    } > "$TMP/system_profiler"
    chmod +x "$TMP/system_profiler"
    PATH="$TMP:$PATH" bash "$SCRIPT" </dev/null >/dev/null 2>&1
    got=$?
    if [ "$got" -eq "$want" ]; then echo "ok    $what"; else echo "FAIL  $what (exit $got)"; failed=1; fi
}

D="Autodarts DIY Cam"
check "three darts cameras"               0 "FaceTime HD Camera" "$D" "$D #2" "$D #3"
check "one darts camera missing"          1 "FaceTime HD Camera" "$D" "$D #2"
check "another webcam doesn't fill in"    1 "Logitech C920" "$D" "$D #2"
check "three cameras with another name"   0 "MacBook Pro Camera" "USB Camera" "USB Camera #2" "USB Camera #3"
check "built-in and iPhone don't count"   1 "MacBook Pro Camera" "Sam’s iPhone Camera" "USB Camera" "USB Camera #2"
check "no cameras"                        1

if ! command -v system_profiler >/dev/null; then
    if bash "$SCRIPT" </dev/null >/dev/null 2>&1; then echo "ok    skipped outside macOS"
    else echo "FAIL  skipped outside macOS"; failed=1; fi
fi
exit $failed
