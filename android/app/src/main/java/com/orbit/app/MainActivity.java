package com.orbit.app;

import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(OrbitSystemChromePlugin.class);
        super.onCreate(savedInstanceState);

        // Single-owner Android 10–16+ (API 29–37) edge-to-edge system bar + IME inset handler.
        // Capacitor's SystemBars inset listener is disabled in capacitor.config.ts so ONLY
        // DecorView applies systemBars + displayCutout + IME padding once.
        // Zeroing both systemBars and ime insets on the dispatched WindowInsetsCompat prevents
        // double-padding on android.R.id.content and Chromium WebView >= 139 visual-viewport
        // double-shrink, while @capacitor/keyboard still reads root window insets cleanly.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        View decorView = getWindow().getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(decorView, (v, windowInsets) -> {
            Insets sys = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            boolean imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime());
            int bottom = imeVisible ? Math.max(sys.bottom, ime.bottom) : sys.bottom;

            v.setPadding(sys.left, sys.top, sys.right, bottom);

            return new WindowInsetsCompat.Builder(windowInsets)
                .setInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(),
                    Insets.NONE
                )
                .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                .setVisible(WindowInsetsCompat.Type.ime(), false)
                .build();
        });
        ViewCompat.requestApplyInsets(decorView);
    }
}
