#!/bin/sh
# Builds the standalone web page in docs/ (served by GitHub Pages): index.html plus the Gemini shim.
# The shim URL carries a content hash so browsers never keep an old copy.
set -e
mkdir -p docs
cp shim-gemini.js docs/shim.js
H=$(cksum docs/shim.js | cut -d' ' -f1)
awk -v h="$H" '/^<script>$/ && !d {print "<script src=\"shim.js?v=" h "\"></script>"; d=1} {print}' index.html > docs/index.html
grep -q 'shim.js?v=' docs/index.html
