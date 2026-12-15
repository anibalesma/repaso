#!/bin/sh
# Builds the standalone web page in docs/ (served by GitHub Pages): index.html plus the Gemini shim.
set -e
mkdir -p docs
cp shim-gemini.js docs/shim.js
awk '/^<script>$/ && !d {print "<script src=\"shim.js\"></script>"; d=1} {print}' index.html > docs/index.html
grep -q 'shim.js' docs/index.html
