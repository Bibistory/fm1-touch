#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# demo.wasm : usage  demo/build.sh <clone de illuminus5/skiff, après ./build.sh>
set -e
D=$(cd "$(dirname "$0")" && pwd); cd "$1"
V=$(sed -n 's/^#define FELUCCA_VERSION "\([^"]*\)".*/\1/p' firmware/src/felucca.c)
emcc -O2 -ffp-contract=off -std=gnu99 -w "-DFELUCCA_VERSION=\"$V\"" -Ibuild/gen -Ifirmware/src -Iweb/emu --no-entry \
  -sSTANDALONE_WASM -sTOTAL_STACK=1048576 -sINITIAL_MEMORY=33554432 -sFILESYSTEM=0 -o "$D/demo.wasm" "$D/demo.c"
ls -l "$D/demo.wasm"
