package com.jarvis.personalai;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {

    private static final int JARVIS_PERMISSION_REQUEST_CODE = 4096;
    private static volatile String pendingWidgetAction = null;

    public static String consumePendingAction() {
        String action = pendingWidgetAction;
        pendingWidgetAction = null;
        return action;
    }

    @SuppressWarnings("deprecation")
    private void configureLockScreenWindow() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            Window window = getWindow();
            if (window != null) {
                window.addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                );
            }
        }
    }

    private void captureActionFromIntent(Intent intent) {
        if (intent == null) {
            return;
        }
        String intentAction = intent.getAction();
        if (
            Intent.ACTION_ASSIST.equals(intentAction) ||
            "android.intent.action.VOICE_COMMAND".equals(intentAction) ||
            "com.jarvis.personalai.VOICE_WAKE".equals(intentAction)
        ) {
            pendingWidgetAction = "voice_wake";
        }
        String action = intent.getStringExtra(JarvisWidgetProvider.EXTRA_JARVIS_ACTION);
        if (action != null && !action.trim().isEmpty()) {
            pendingWidgetAction = action.trim().toLowerCase();
            intent.removeExtra(JarvisWidgetProvider.EXTRA_JARVIS_ACTION);
        }
        String wakeCmd = intent.getStringExtra(JarvisBackgroundService.EXTRA_WAKE_COMMAND);
        if (wakeCmd != null && !wakeCmd.trim().isEmpty()) {
            pendingWidgetAction = "voice_wake:" + wakeCmd.trim();
            intent.removeExtra(JarvisBackgroundService.EXTRA_WAKE_COMMAND);
        }
        if (pendingWidgetAction != null && pendingWidgetAction.startsWith("voice_wake")) {
            configureLockScreenWindow();
        }
    }

    @Override
    public boolean shouldOverrideUrlLoading(android.webkit.WebView view, String url) {
        if (url == null) {
            return false;
        }
        if (url.startsWith("intent://") || url.startsWith("geo:") || url.startsWith("whatsapp:") || url.startsWith("tel:") || url.startsWith("sms:")) {
            try {
                android.content.Intent intent = android.content.Intent.parseUri(url, android.content.Intent.URI_INTENT_SCHEME);
                if (intent != null) {
                    intent.addCategory(android.content.Intent.CATEGORY_BROWSABLE);
                    intent.setComponent(null);
                    intent.setSelector(null);
                    try {
                        startActivity(intent);
                        return true;
                    } catch (Exception e) {
                        String fallbackUrl = intent.getStringExtra("browser_fallback_url");
                        if (fallbackUrl != null) {
                            view.loadUrl(fallbackUrl);
                            return true;
                        }
                    }
                }
            } catch (Exception ignored) {}
            try {
                android.content.Intent fallbackIntent = new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url));
                startActivity(fallbackIntent);
                return true;
            } catch (Exception e) {
                if (url.startsWith("whatsapp:")) {
                    view.loadUrl("https://wa.me/");
                    return true;
                } else if (url.startsWith("geo:")) {
                    view.loadUrl("https://www.google.com/maps");
                    return true;
                }
            }
        }
        return super.shouldOverrideUrlLoading(view, url);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(JarvisBackgroundPlugin.class);
        registerPlugin(JarvisPhonePlugin.class);
        registerPlugin(JarvisAlarmPlugin.class);
        registerPlugin(JarvisDevicePlugin.class);
        registerPlugin(JarvisWakeWordPlugin.class);
        super.onCreate(savedInstanceState);
        configureLockScreenWindow();
        captureActionFromIntent(getIntent());
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        configureHolographicSystemBars();
        requestCorePermissionsIfNeeded();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        configureLockScreenWindow();
        captureActionFromIntent(intent);
    }

    @Override
    public void onPause() {
        super.onPause();
        keepWebViewAliveIfBackgroundEnabled();
    }

    @Override
    public void onStop() {
        super.onStop();
        keepWebViewAliveIfBackgroundEnabled();
    }

    private void keepWebViewAliveIfBackgroundEnabled() {
        boolean bgActive =
            JarvisBackgroundService.isRunning() ||
            JarvisBackgroundService.isBackgroundEnabledPref(this);
        if (!bgActive || getBridge() == null || getBridge().getWebView() == null) {
            return;
        }
        try {
            getBridge().getWebView().onResume();
            getBridge().getWebView().resumeTimers();
        } catch (Exception ignored) {
            // Ignore WebView resume failures on older OEM ROMs
        }
    }

    private void configureHolographicSystemBars() {
        Window window = getWindow();
        if (window == null) {
            return;
        }
        WindowCompat.setDecorFitsSystemWindows(window, true);
        int darkBg = Color.parseColor("#050911");
        window.setStatusBarColor(darkBg);
        window.setNavigationBarColor(darkBg);
        WindowInsetsControllerCompat controller = new WindowInsetsControllerCompat(window, window.getDecorView());
        controller.setAppearanceLightStatusBars(false);
        controller.setAppearanceLightNavigationBars(false);
    }

    private void requestCorePermissionsIfNeeded() {
        List<String> needed = new ArrayList<>();
        String[] desired = {
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.CAMERA,
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.READ_CALL_LOG,
            Manifest.permission.READ_CONTACTS,
            Manifest.permission.CALL_PHONE,
            Manifest.permission.SEND_SMS
        };

        for (String permission : desired) {
            if (ContextCompat.checkSelfPermission(this, permission) != PackageManager.PERMISSION_GRANTED) {
                needed.add(permission);
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS);
            }
        }

        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(
                this,
                needed.toArray(new String[0]),
                JARVIS_PERMISSION_REQUEST_CODE
            );
        }
    }
}
