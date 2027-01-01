# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# ── Nexa 0.6, punto 27: R8 encogido y con nombres cortos (más difícil de leer y copiar) ──
# El APK no se cifra ni se empaqueta: la razón está en seguridad-nexa-2026-12-23.md. Solo se encoge y se renombra.

# Capacitor: el puente busca por nombre los plugins y sus métodos
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * { *; }
-keepclassmembers class * { @com.getcapacitor.PluginMethod public <methods>; }
-keep class org.apache.cordova.** { *; }

# Los puentes de JavaScript: la interfaz llama estos métodos por su nombre (window.NexaTelefono)
-keepattributes JavascriptInterface
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }

# Lo que Android crea por su nombre (actividades, servicios, receptores) ya lo guardan las reglas del manifiesto.
# Los ganchos de la versión de prueba llaman campos y métodos estáticos por su nombre en el código: R8 los ve.

# Los avisos de error dicen la clase del error de Android, no la nuestra
-keepattributes Exceptions,InnerClasses,Signature,EnclosingMethod

# TensorFlow Lite (el oído propio): su código nativo busca clases y métodos de Java por su nombre
-keep class org.tensorflow.lite.** { *; }
-dontwarn org.tensorflow.lite.**
-keep class com.google.ai.edge.litert.** { *; }
-dontwarn com.google.ai.edge.litert.**

# 0.7.1: encoger y renombrar sí, reescribir no. Las pruebas corren sobre una versión depurable, donde R8 no optimiza; en la que se reparte sí lo
# hacía, y eso puede dañar librerías que buscan sus propias clases o miran quién las llama. Así las dos quedan hechas con las mismas reglas
-dontoptimize

# ML Kit y lo que usa por dentro (leer textos e imágenes): registra sus piezas por nombre
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.internal.mlkit_** { *; }
-dontwarn com.google.mlkit.**
