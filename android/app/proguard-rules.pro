# Keep Capacitor plugins, JS bridge annotations, and Orbit MainActivity intact under R8
-keep class com.hallmark.orbit.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
    @android.webkit.JavascriptInterface <methods>;
}
-dontwarn org.apache.cordova.**
