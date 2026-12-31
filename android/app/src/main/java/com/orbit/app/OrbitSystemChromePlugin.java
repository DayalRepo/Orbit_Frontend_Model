package com.orbit.app;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.view.View;
import android.view.Window;
import android.webkit.WebView;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Synchronizes Android edge-to-edge system bar background colors and icon contrast
 * with Orbit's active in-app Light or Dark theme across Android 10–16+ (API 29–37).
 */
@CapacitorPlugin(name = "OrbitSystemChrome")
public class OrbitSystemChromePlugin extends Plugin {

    private static final int LIGHT_BG = Color.parseColor("#F7F6F3");
    private static final int DARK_BG = Color.parseColor("#131312");

    @PluginMethod
    public void setTheme(PluginCall call) {
        final boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        final AppCompatActivity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }

        activity.runOnUiThread(() -> {
            int bg = dark ? DARK_BG : LIGHT_BG;
            Window window = activity.getWindow();
            View decorView = window.getDecorView();

            decorView.setBackgroundColor(bg);
            window.setBackgroundDrawable(new ColorDrawable(bg));

            View content = activity.findViewById(android.R.id.content);
            if (content != null) {
                content.setBackgroundColor(bg);
            }

            if (getBridge() != null) {
                WebView webView = getBridge().getWebView();
                if (webView != null) {
                    webView.setBackgroundColor(bg);
                }
            }

            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
            if (controller != null) {
                controller.setAppearanceLightStatusBars(!dark);
                controller.setAppearanceLightNavigationBars(!dark);
            }
            call.resolve();
        });
    }
}
