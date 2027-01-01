// Lo mismo que apps/nexa-android/.../cpp/oido_texto.c, pero en la máquina de pruebas: lee ventanas de audio y escribe «ms<TAB>texto»
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include "whisper.h"
static void nada(enum ggml_log_level l, const char *t, void *u) { (void) l; (void) t; (void) u; }
static double ahora(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
int main(int c, char **v) {
    if (c < 6) return 2;
    int n = atoi(v[3]), ctx = atoi(v[4]), hilos = atoi(v[5]), tope = c > 6 ? atoi(v[6]) : 0, k = 0;
    whisper_log_set(nada, NULL);
    struct whisper_context_params cp = whisper_context_default_params(); cp.use_gpu = false;
    struct whisper_context *w = whisper_init_from_file_with_params(v[1], cp);
    FILE *f = fopen(v[2], "rb"); float *a = malloc(n * sizeof(float));
    if (!w || !f) return 3;
    while (fread(a, sizeof(float), n, f) == (size_t) n && (!tope || k++ < tope)) {
        struct whisper_full_params p = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
        p.print_realtime = p.print_progress = p.print_timestamps = p.print_special = false;
        p.translate = false; p.language = "es"; p.detect_language = false; p.n_threads = hilos; p.no_context = true; p.no_timestamps = true; p.single_segment = true;
        p.max_tokens = 8; p.audio_ctx = ctx; p.temperature_inc = 0.0f; p.initial_prompt = c > 7 ? v[7] : "Nexa, Nitza, Alexa.";
        double t0 = ahora(); int ok = whisper_full(w, p, a, n); printf("%.0f\t", ahora() - t0);
        if (ok == 0 && c > 8) {
            printf("%.3f\t", whisper_full_n_segments(w) ? whisper_full_get_segment_no_speech_prob(w, 0) : -1);
            for (int i = 0; i < whisper_full_n_segments(w); i++) for (int j = 0; j < whisper_full_n_tokens(w, i); j++) { const char *t = whisper_full_get_token_text(w, i, j); if (t[0] != '[') { for (; *t; t++) putchar(*t == '\n' || *t == '\t' || *t == '|' ? ' ' : *t); printf("~%.2f|", whisper_full_get_token_p(w, i, j)); } }
            putchar('\t');
        }
        if (ok == 0) for (int i = 0; i < whisper_full_n_segments(w); i++) for (const char *t = whisper_full_get_segment_text(w, i); *t; t++) putchar(*t == '\n' || *t == '\r' || *t == '\t' ? ' ' : *t);
        putchar('\n'); fflush(stdout);
    }
    return 0;
}
