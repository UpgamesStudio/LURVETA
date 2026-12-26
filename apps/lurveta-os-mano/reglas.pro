-keep class com.lurveta.os.CamaraManoActivity, com.lurveta.os.OjoProvider { <init>(); }
# MediaPipe llega a sus clases desde código nativo
-keep class com.google.mediapipe.** { *; }
-keep class com.google.protobuf.** { *; }
-keepclassmembers class * extends com.google.protobuf.GeneratedMessageLite { *; }
# MediaPipe arranca con Flogger, que busca en la pila quién lo llama: si la versión final lo encoge, la mano no abre (y la de pruebas no lo nota)
-keep class com.google.common.flogger.** { *; }
-dontwarn com.google.common.flogger.**
-dontwarn com.google.mediapipe.**
-dontwarn com.google.auto.value.**
-dontwarn javax.lang.model.**
-dontwarn autovalue.shaded.**
