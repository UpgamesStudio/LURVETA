// 0.7.2, segunda revisión de «nexa»: Whisper (whisper.cpp, MIT) dentro del teléfono escucha el
// trozo corto alrededor del nombre y devuelve el texto. Nada sale del teléfono; el texto no se guarda ni va al registro.
#define _LARGEFILE64_SOURCE
#include <jni.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include "whisper.h"

// El modelo se lee directo de dentro de la APK (va sin comprimir): no se copia al teléfono, que serían otros 57 MB
struct trozo { int fd; off64_t en, fin, pos; };
static size_t leer(void *c, void *a, size_t n) {
    struct trozo *t = c; size_t ya = 0;
    if (t->pos + (off64_t) n > t->fin) n = (size_t) (t->fin - t->pos);
    while (ya < n) { ssize_t k = pread64(t->fd, (char *) a + ya, n - ya, t->pos); if (k <= 0) break; ya += (size_t) k; t->pos += k; }
    return ya;
}
static bool acabo(void *c) { struct trozo *t = c; return t->pos >= t->fin; }
static void nada(void *c) { (void) c; }
static void callado(enum ggml_log_level l, const char *t, void *u) { (void) l; (void) t; (void) u; }

JNIEXPORT jlong JNICALL
Java_com_lurveta_nexa_OidoTexto_abrir(JNIEnv *env, jclass c, jint fd, jlong en, jlong largo) {
    whisper_log_set(callado, NULL);
    struct whisper_context_params p = whisper_context_default_params();
    p.use_gpu = false;
    struct trozo t = { fd, en, en + largo, en };
    struct whisper_model_loader l = { &t, leer, acabo, nada };
    return (jlong) whisper_init_with_params(&l, p);
}

JNIEXPORT void JNICALL
Java_com_lurveta_nexa_OidoTexto_cerrar(JNIEnv *env, jclass c, jlong ctx) {
    if (ctx) whisper_free((struct whisper_context *) ctx);
}

// audio a 16 kHz en float; hilos; tope de piezas de texto; audio_ctx (0 = los 30 s de siempre)
JNIEXPORT jbyteArray JNICALL
Java_com_lurveta_nexa_OidoTexto_texto(JNIEnv *env, jclass c, jlong ctx, jfloatArray audio, jint hilos, jint tope, jint actx) {
    struct whisper_context *w = (struct whisper_context *) ctx;
    if (!w) return NULL;
    struct whisper_full_params p = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    p.print_realtime = false; p.print_progress = false; p.print_timestamps = false; p.print_special = false;
    p.translate = false; p.language = "es"; p.detect_language = false;
    p.n_threads = hilos; p.no_context = true; p.no_timestamps = true; p.single_segment = true;
    p.max_tokens = tope; p.audio_ctx = actx; p.temperature_inc = 0.0f;
    p.initial_prompt = "Nexa, Nitza, Alexa.";
    jfloat *a = (*env)->GetFloatArrayElements(env, audio, NULL);
    jsize n = (*env)->GetArrayLength(env, audio);
    int ok = whisper_full(w, p, a, n);
    (*env)->ReleaseFloatArrayElements(env, audio, a, JNI_ABORT);
    if (ok != 0) return NULL;
    char buf[512]; buf[0] = 0; size_t usado = 0;
    int s = whisper_full_n_segments(w);
    for (int i = 0; i < s; i++) {
        const char *t = whisper_full_get_segment_text(w, i);
        size_t l = strlen(t);
        if (usado + l + 1 >= sizeof buf) l = sizeof buf - usado - 1;
        memcpy(buf + usado, t, l); usado += l; buf[usado] = 0;
        if (usado + 1 >= sizeof buf) break;
    }
    // Los bytes tal cual y Java los lee: un texto cortado a mitad de una tilde puede cerrar la app si se entrega como cadena
    jbyteArray r = (*env)->NewByteArray(env, (jsize) usado);
    if (r) (*env)->SetByteArrayRegion(env, r, 0, (jsize) usado, (const jbyte *) buf);
    return r;
}
