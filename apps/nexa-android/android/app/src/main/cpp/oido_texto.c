// 0.7, segundo paso de «nexa» (solo en la rama de medición): Whisper (whisper.cpp, MIT) dentro del teléfono escucha el
// trozo corto alrededor del nombre y devuelve el texto. Nada sale del teléfono; el texto no se guarda ni va al registro.
#include <jni.h>
#include <stdlib.h>
#include <string.h>
#include "whisper.h"

JNIEXPORT jlong JNICALL
Java_com_lurveta_nexa_OidoTexto_abrir(JNIEnv *env, jclass c, jstring ruta) {
    const char *r = (*env)->GetStringUTFChars(env, ruta, NULL);
    struct whisper_context_params p = whisper_context_default_params();
    p.use_gpu = false;
    struct whisper_context *ctx = whisper_init_from_file_with_params(r, p);
    (*env)->ReleaseStringUTFChars(env, ruta, r);
    return (jlong) ctx;
}

JNIEXPORT void JNICALL
Java_com_lurveta_nexa_OidoTexto_cerrar(JNIEnv *env, jclass c, jlong ctx) {
    if (ctx) whisper_free((struct whisper_context *) ctx);
}

// audio a 16 kHz en float; hilos; tope de piezas de texto; audio_ctx (0 = los 30 s de siempre)
JNIEXPORT jstring JNICALL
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
    return (*env)->NewStringUTF(env, buf);
}
