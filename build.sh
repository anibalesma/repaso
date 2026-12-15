#!/bin/sh
# Builds the standalone web page: same index.html plus the AI shim (runs only when window.claude is absent).
set -e
mkdir -p public
awk '/^<script>$/ && !d {print "<script src=\"shim.js\"></script>"; d=1} {print}' index.html > public/index.html
grep -q 'shim.js' public/index.html
