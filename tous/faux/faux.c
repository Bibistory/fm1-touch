/* SPDX-License-Identifier: GPL-3.0-only
 * Un vrai firmware de la famille Felucca, compilé pour le navigateur : l'app lui parle par les mêmes trames SysEx que
 * par USB. Rien du firmware n'est modifié. Construction : tous/faux/build.sh
 *   (par défaut)  web/emu/felucca_web.c du firmware (Felucca, FMini-1)
 *   -DFAUX_SLOOP  tests/editor_host.c, le banc d'essai de SLOOP, qui n'a pas de version web */
#define API                                          /* (exportées par build.sh : hostsim.c de SLOOP efface les attributs) */
static unsigned char outq[65536];
static unsigned outn;
#if FAUX_SLOOP
#include "fm1_flash_id.h"
static void rx_take_all(void);
#include "editor_host_faux.c"                        /* build.sh : la même, mais ses réponses nous reviennent */
static float fl[64], fr[64];
static void rx_take_all(void)
{
    while (so_r != so_w) {
        uint32_t pkt = sx_out_q[so_r % SXQ], cin = pkt & 15u, k, nb = cin == 4u || cin == 7u ? 3u : cin == 6u ? 2u : 1u;
        so_r++;
        for (k = 0; k < nb; k++) if (outn < sizeof outq) outq[outn++] = (uint8_t)(pkt >> (8u * (k + 1u)));
    }
}
API uint8_t *f_in(void) { return sx_frame; }
API uint32_t f_send(uint32_t n) { if (sx_ready) return 0; sx_frame_len = n; sx_ready = 1; return 1; }
API uint32_t f_run(uint32_t n)                       /* n trames de son demandées ; rend celles qui sont faites */
{
    static int32_t o[CTL * 2];
    static uint32_t acc, ms;
    uint32_t i;
    (void)n;
    mix_block(o, CTL);
    for (i = 0; i < CTL && i < 64u; i++) { fl[i] = (float)o[2 * i] / 32768.f; fr[i] = (float)o[2 * i + 1] / 32768.f; }
    acc += CTL * 1000u; ms = acc / FS; acc -= ms * FS; fm1_ms += ms;
    { static uint32_t last; if (fm1_ms - last >= 16u) { last = fm1_ms; ui_input(); ui_leds(); ui_draw(); } }
    ed_service(); rx_take_all();
    sx_ready = 0;
    return CTL;
}
API void f_boot(void) { harness_init(); outn = 0; }
API void f_knob(uint32_t k, int32_t n) { encs[panel.enc[k]] += n; }
API int32_t f_param(uint32_t t, uint32_t id) { return trk[t % NTRK].p[id]; }
API int32_t f_global(uint32_t id) { return song.g[id]; }
API void f_poke(uint32_t t, uint32_t id, int32_t v) { trk[t % NTRK].p[id] = (int16_t)v; }
API void f_note(uint32_t t, uint32_t n, uint32_t v) { midi_in_event((v ? 9u : 8u) | (v ? 0x90u : 0x80u) << 8 | t << 8 | n << 16 | v << 24); }
API float *f_l(void) { return fl; }
API float *f_r(void) { return fr; }
#else
#include "felucca_web.c"
static uint8_t sxf[700];
static uint32_t sxn;
static uint8_t sxr;
#define SXQ 64u
static uint32_t so_r, so_w;
static int ota_frame_get(const uint8_t **p, uint32_t *n) { if (!sxr) return 0; *p = sxf; *n = sxn; return 1; }
static void ota_frame_done(void) { sxr = 0; }
static int ota_wire_send(const uint8_t *p, uint32_t n) { if (outn + n <= sizeof outq) { memcpy(outq + outn, p, n); outn += n; } return 0; }
static void audio_silence(void) {}
static void fl_inval(uint32_t o, uint32_t n) { (void)o; (void)n; }
static int fl_erase4k(uint32_t off, uint32_t *t) { *t = 0; return st_erase(off); }
static int fl_write(uint32_t off, const void *p, uint32_t n) { return st_prog(off, p, n); }
#define fm1_wdt_feed() ((void)0)
#include "editor.c"
API uint8_t *f_in(void) { return sxf; }
API uint32_t f_send(uint32_t n) { if (sxr) return 0; sxn = n; sxr = 1; return 1; }
API uint32_t f_run(uint32_t n) { if (n > 64u) n = 64u; web_render(n); ed_service(); return n; }
API void f_boot(void) { uint32_t i; web_nor_erase(); web_boot(); usb.config = 1; for (i = 0; i < 4000u; i++) web_render(44); outn = 0; }
API void f_knob(uint32_t k, int32_t n) { web_enc(k, n); }
API int32_t f_param(uint32_t t, uint32_t id) { return trk[t % NTRK].p[id]; }
API int32_t f_global(uint32_t id) { return song.g[id]; }
API void f_poke(uint32_t t, uint32_t id, int32_t v) { trk[t % NTRK].p[id] = (int16_t)v; }
API void f_note(uint32_t t, uint32_t n, uint32_t v) { web_midi((v ? 0x90u : 0x80u) | t, n, v); }
API float *f_l(void) { return web_out_l(); }
API float *f_r(void) { return web_out_r(); }
#endif
API uint8_t *f_out(void) { return outq; }
API uint32_t f_out_n(void) { uint32_t n = outn; outn = 0; return n; }
