/* SPDX-License-Identifier: GPL-3.0-only
 * FM-1 de démonstration : le vrai firmware Skiff (github.com/illuminus5/skiff) compilé en WebAssembly. L'app lui
 * parle par les mêmes trames SysEx que par USB. Construction : demo/build.sh */
#define FELUCCA_CAST 1
static unsigned char cf_c1;
#define C1_ON() cf_c1
#define C1_RUN(fn, arg) 0
#define C1_WAIT() 0
#include "felucca_web.c"
static void web_cast_block(void) {}
static uint8_t sxf[700], outq[65536];
static uint32_t sxn, outn;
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
#include "../../firmware/src/editor.c"
#include "../../firmware/src/cast.c"
#define API __attribute__((used, visibility("default")))
static uint32_t phys_b, phys_k, scan_n;
API uint8_t *demo_in(void) { return sxf; }                /* la trame, sans F0 ni F7 */
API uint32_t demo_send(uint32_t n) { if (sxr) return 0; sxn = n; sxr = 1; return 1; }
API uint8_t *demo_out(void) { return outq; }
API uint32_t demo_out_n(void) { uint32_t n = outn; outn = 0; return n; }
API void demo_button(uint32_t labels) { phys_b = labels; } /* les doigts sur la machine : pour les tests */
API void demo_keys(uint32_t keys) { phys_k = keys; }
API void demo_knob(uint32_t role, int32_t n) { web_enc(role, n); }
API uint32_t demo_page(void) { return ui.home ? 255u : ui.page; }
API uint32_t demo_lane(void) { return ui.lane; }
API uint32_t demo_cur(void) { return ui.cursor; }            /* le pas choisi sur NOTES et FEEL */
API const char *demo_title(void) { return ui.home ? "HOME" : PAGES[ui.page].title; }
API int32_t demo_param(uint32_t t, uint32_t id) { return trk[t].p[id]; }
API uint32_t demo_seq(uint32_t t) { return trk[t].seq_idx; }
API uint32_t demo_rt(void) { uint8_t p[4]; while (mo_take(p, 4, fm1_ticks())) if (p[1] >= 0xF8u) return p[1]; return 0; }   /* l'horloge MIDI sortante */
API uint32_t demo_step(uint32_t t, uint32_t i, uint32_t k) { const step_t *s = &trk[t].step[i]; return k == 0u ? s->time : k == 1u ? s->n : k == 2u ? s->hit : s->note[k - 3u]; }
API uint32_t demo_fm(uint32_t k) { return fm_ui[k % 3u]; }  /* FM6 : opérateur, fenêtres d'OPERATOR et ALL OPS */
API uint32_t demo_fmb(uint32_t t, uint32_t i) { return fm6_patch[t % NTRK][i % 155u]; }
API int32_t demo_perf(uint32_t k) { return k < 4u ? perf_k[k] : (int32_t)perf_held; }
API void demo_run(uint32_t n)                              /* n trames de son (<= 64), les contacts, une demande SysEx */
{
    if (++scan_n >= 4u) {
        uint32_t v = 0, i, l = 0, k;
        scan_n = 0;
        for (i = 0; i < NB; i++) v |= (phys_b >> i & 1u) << panel.btn[i];
        v |= fm1_in.vbtn | (fm1_in.vtap ^ fm1_in.vack);
        fm1_in.vack ^= (fm1_in.vtap ^ fm1_in.vack) & v;
        for (i = 0; i < NB; i++) l |= (v >> panel.btn[i] & 1u) << i;
        web_buttons(l);
        k = phys_k | fm1_in.vkey | (fm1_in.vktap ^ fm1_in.vkack);
        fm1_in.vkack ^= (fm1_in.vktap ^ fm1_in.vkack) & k;
        web_keys(k);
    }
    web_render(n);
    { static uint32_t f; if (fm1_ms - f >= 40u) { f = fm1_ms; cast_frame(0); } }   /* une image d'écran : le miroir, et son empreinte chaque seconde */
    ed_service();
}
static void st(uint32_t t, uint32_t i, uint8_t a, uint8_t b, uint8_t c) { uint8_t n[4] = {a, b, c, 0}; put_step(&trk[t], i, c ? 3u : b ? 2u : 1u, n, ST_NOTE, 0); }
API void demo_boot(void)
{
    static const uint8_t R[4] = {45, 41, 48, 43}, ENGS[6] = {10, 0, 12, 6, 8, 14};
    uint32_t i;
    web_nor_erase();
    web_boot();
    usb.config = 1;
    ui_prefs |= PREF_BPM_LOCK;
    for (i = 0; i < 1500u; i++) web_render(44);
    for (i = 0; i < 6u; i++) { host_preset(&trk[i], ENGS[i], 0); trk[i].p[P_LEVEL] = (int16_t)(i == 0 ? 108 : i == 1 ? 104 : 92); }
    for (i = 0; i < 16u; i++) {
        uint8_t r = R[i / 4u];
        if (i % 4u == 0) st(0, i, 36, 42, 0); else if (i % 8u == 4u) st(0, i, 38, 42, 0); else st(0, i, i % 4u == 2u ? 46 : 42, 0, 0);
        if (i % 3u != 1u) st(1, i, r - 12, 0, 0);
        if (i % 4u == 0) st(2, i, r + 12, r + 19, r + 24);
        if (i % 4u == 2u || i % 8u == 7u) st(3, i, (uint8_t)(r + 24 + (i % 5u == 2u ? 7 : 0)), 0, 0);
        if (i % 8u == 0) st(4, i, r + 12, r + 16, r + 19);
        if (i % 8u == 5u || i == 14u) st(5, i, 38, 0, 0);
    }
    trk[4].p[P_MUTE] = 1;
    ui.force = 1;
}
