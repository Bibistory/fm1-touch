#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Les synthés d'essai : usage  tous/faux/build.sh <nom> <clone du firmware, après sa génération de build/gen> [options]
#   build.sh sloop <isod89/sloop-fm1> -DFAUX_SLOOP     build.sh fmini <ruppert/fmini-1>     build.sh felucca <hugelton/Felucca>
set -e
D=$(cd "$(dirname "$0")" && pwd); N=$1; cd "$2"; shift 2
V=$(sed -n 's/^#define FELUCCA_VERSION "\([^"]*\)".*/\1/p' firmware/src/felucca.c | head -n 1); [ -z "$V" ] || set -- "-DFELUCCA_VERSION=\"$V\"" "$@"
INC="-Ibuild/gen -Ifirmware/src"; for d in firmware/hal firmware/bsp/chip firmware/bsp/boards/fm1 web/emu tests; do [ -d $d ] && INC="$INC -I$d"; done
[ ! -f tests/editor_host.c ] || sed "s/ota_idle(void) { rx_take(); }/ota_idle(void) { rx_take_all(); }/" tests/editor_host.c > build/gen/editor_host_faux.c
emcc -O2 -ffp-contract=off -std=gnu99 -w "$@" $INC --no-entry -sSTANDALONE_WASM -sSTACK_SIZE=1048576 \
  -sINITIAL_MEMORY=33554432 -sFILESYSTEM=0 -sEXPORTED_FUNCTIONS=_f_in,_f_send,_f_run,_f_boot,_f_knob,_f_param,_f_global,_f_poke,_f_note,_f_l,_f_r,_f_out,_f_out_n -o "$D/$N.wasm" "$D/faux.c"
ls -l "$D/$N.wasm"
