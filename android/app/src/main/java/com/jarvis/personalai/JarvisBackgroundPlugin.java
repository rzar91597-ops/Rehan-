package com.jarvis.personalai;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "JarvisBackground")
public class JarvisBackgroundPlugin extends Plugin {

    @Override
    public void load() {
        super.load();
        JarvisBackgroundService.setStopListener(() -> {
            JSObject data = new JSObject();
            data.put("active", false);
            data.put("serviceRunning", false);
            notifyListeners("backgroundStateChanged", data);
        });
    }

    @Override
    protected void handleOnDestroy() {
        JarvisBackgroundService.setStopListener(null);
        super.handleOnDestroy();
    }

    @PluginMethod
    public void enable(PluginCall call) {
        Context context = getContext();
        String title = call.getString("title", "JARVIS AI · Background Active");
        String subtitle = call.getString("subtitle", "Voice & music background me active hain");

        JarvisBackgroundService.setBackgroundEnabledPref(context, true);

        Intent intent = new Intent(context, JarvisBackgroundService.class);
        intent.setAction(JarvisBackgroundService.ACTION_START_OR_UPDATE);
        intent.putExtra(JarvisBackgroundService.EXTRA_TITLE, title);
        intent.putExtra(JarvisBackgroundService.EXTRA_SUBTITLE, subtitle);

        try {
            ContextCompat.startForegroundService(context, intent);
        } catch (Exception e) {
            call.reject("Unable to start background service: " + e.getMessage());
            return;
        }

        call.resolve(buildStatusObject(context, true));
    }

    @PluginMethod
    public void disable(PluginCall call) {
        Context context = getContext();
        JarvisBackgroundService.setBackgroundEnabledPref(context, false);

        Intent intent = new Intent(context, JarvisBackgroundService.class);
        intent.setAction(JarvisBackgroundService.ACTION_STOP_SERVICE);
        try {
            context.stopService(intent);
        } catch (Exception ignored) {
            // Ignore if already stopped
        }

        call.resolve(buildStatusObject(context, false));
    }

    @PluginMethod
    public void updateStatus(PluginCall call) {
        Context context = getContext();
        if (!JarvisBackgroundService.isRunning() && !JarvisBackgroundService.isBackgroundEnabledPref(context)) {
            call.resolve(buildStatusObject(context, false));
            return;
        }

        String title = call.getString("title", "JARVIS AI · Background Active");
        String subtitle = call.getString("subtitle", "Voice & music background me active hain");

        Intent intent = new Intent(context, JarvisBackgroundService.class);
        intent.setAction(JarvisBackgroundService.ACTION_START_OR_UPDATE);
        intent.putExtra(JarvisBackgroundService.EXTRA_TITLE, title);
        intent.putExtra(JarvisBackgroundService.EXTRA_SUBTITLE, subtitle);

        try {
            ContextCompat.startForegroundService(context, intent);
        } catch (Exception ignored) {
            // Ignore background restriction if called after pause
        }

        call.resolve(buildStatusObject(context, JarvisBackgroundService.isRunning()));
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        Context context = getContext();
        call.resolve(buildStatusObject(context, JarvisBackgroundService.isRunning()));
    }

    @PluginMethod
    public void requestIgnoreBatteryOptimizations(PluginCall call) {
        Context context = getContext();
        boolean alreadyIgnoring = isIgnoringBatteryOptimizations(context);
        if (alreadyIgnoring || Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            JSObject res = buildStatusObject(context, JarvisBackgroundService.isRunning());
            res.put("prompted", false);
            call.resolve(res);
            return;
        }

        boolean launched = false;
        try {
            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            intent.setData(Uri.parse("package:" + context.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            launched = true;
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(fallback);
                launched = true;
            } catch (Exception ignored) {
                launched = false;
            }
        }

        JSObject res = buildStatusObject(context, JarvisBackgroundService.isRunning());
        res.put("prompted", launched);
        call.resolve(res);
    }

    private JSObject buildStatusObject(Context context, boolean activeHint) {
        JSObject ret = new JSObject();
        boolean prefEnabled = JarvisBackgroundService.isBackgroundEnabledPref(context);
        boolean serviceRunning = JarvisBackgroundService.isRunning();
        ret.put("active", activeHint || serviceRunning || prefEnabled);
        ret.put("serviceRunning", serviceRunning);
        ret.put("prefEnabled", prefEnabled);
        ret.put("ignoringBatteryOptimizations", isIgnoringBatteryOptimizations(context));
        ret.put("androidSdk", Build.VERSION.SDK_INT);
        return ret;
    }

    private boolean isIgnoringBatteryOptimizations(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return true;
        }
        try {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            return pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName());
        } catch (Exception e) {
            return false;
        }
    }
}
