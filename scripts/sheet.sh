#!/bin/sh
# Developer helper: contact sheet. scripts/sheet.sh out.png columns a.png b.png ...
out=$1; cols=$2; shift 2
montage "$@" -tile "${cols}x" -geometry '720x+4+4' "$out"
