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

# ── Nexa 0.6.1: el oído propio (Vosk) llama a su biblioteca nativa por JNA, que busca clases y campos por su nombre ──
-keep class org.vosk.** { *; }
-keep class com.sun.jna.** { *; }
-keepclassmembers class * extends com.sun.jna.** { public *; }
-dontwarn java.awt.**
-dontwarn com.sun.jna.**
