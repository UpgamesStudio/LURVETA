-keep class com.lurveta.os.CamaraManoActivity, com.lurveta.os.OjoProvider { <init>(); }
# MediaPipe llega a sus clases desde código nativo
-keep class com.google.mediapipe.** { *; }
-keep class com.google.protobuf.** { *; }
-dontwarn com.google.mediapipe.**
-dontwarn com.google.auto.value.**
-dontwarn javax.lang.model.**
-dontwarn autovalue.shaded.**
