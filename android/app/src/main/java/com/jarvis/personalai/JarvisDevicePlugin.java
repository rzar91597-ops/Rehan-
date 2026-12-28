package com.jarvis.personalai;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.bluetooth.BluetoothAdapter;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioManager;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

@CapacitorPlugin(name = "JarvisDevice")
public class JarvisDevicePlugin extends Plugin {

    private boolean torchState = false;
    private boolean torchCallbackRegistered = false;

    private String findFlashCameraId(CameraManager cm) {
        try {
            String[] ids = cm.getCameraIdList();
            for (String id : ids) {
                CameraCharacteristics chars = cm.getCameraCharacteristics(id);
                Boolean hasFlash = chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                Integer lensFacing = chars.get(CameraCharacteristics.LENS_FACING);
                if (Boolean.TRUE.equals(hasFlash) &&
                    (lensFacing == null || lensFacing == CameraCharacteristics.LENS_FACING_BACK)) {
                    return id;
                }
            }
        } catch (Exception ignored) {
            // No camera or flash
        }
        return null;
    }

    private void ensureTorchCallback() {
        if (torchCallbackRegistered || Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return;
        }
        try {
            CameraManager cm = (CameraManager) getContext().getSystemService(Context.CAMERA_SERVICE);
            if (cm != null) {
                cm.registerTorchCallback(new CameraManager.TorchCallback() {
                    @Override
                    public void onTorchModeChanged(String cameraId, boolean enabled) {
                        torchState = enabled;
                    }
                }, null);
                torchCallbackRegistered = true;
            }
        } catch (Exception ignored) {
            // Best effort
        }
    }

    private boolean isNotificationAccessGranted(Context context) {
        try {
            String flat = Settings.Secure.getString(
                context.getContentResolver(),
                "enabled_notification_listeners"
            );
            if (flat == null || flat.isEmpty()) {
                return false;
            }
            String pkg = context.getPackageName();
            String[] names = flat.split(":");
            for (String name : names) {
                ComponentName cn = ComponentName.unflattenFromString(name);
                if (cn != null && pkg.equals(cn.getPackageName())) {
                    return true;
                }
            }
        } catch (Exception ignored) {
            return false;
        }
        return false;
    }

    @PluginMethod
    public void getDeviceState(PluginCall call) {
        ensureTorchCallback();
        Context context = getContext();
        JSObject ret = new JSObject();
        ret.put("nativeSupported", true);

        // Battery
        try {
            IntentFilter filter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
            Intent batteryStatus = context.registerReceiver(null, filter);
            if (batteryStatus != null) {
                int level = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                int status = batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                if (level >= 0 && scale > 0) {
                    ret.put("batteryPct", Math.round((level * 100f) / scale));
                } else {
                    ret.put("batteryPct", JSObject.NULL);
                }
                boolean charging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
                    status == BatteryManager.BATTERY_STATUS_FULL;
                ret.put("isCharging", charging);
            } else {
                ret.put("batteryPct", JSObject.NULL);
                ret.put("isCharging", false);
            }
        } catch (Exception e) {
            ret.put("batteryPct", JSObject.NULL);
            ret.put("isCharging", false);
        }

        // Torch
        ret.put("torchOn", torchState);

        // Volume & Ringer
        try {
            AudioManager am = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                int cur = am.getStreamVolume(AudioManager.STREAM_MUSIC);
                int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                ret.put("volumePct", max > 0 ? Math.round((cur * 100f) / max) : 0);
                int mode = am.getRingerMode();
                if (mode == AudioManager.RINGER_MODE_NORMAL) {
                    ret.put("ringerMode", "normal");
                } else if (mode == AudioManager.RINGER_MODE_VIBRATE) {
                    ret.put("ringerMode", "vibrate");
                } else if (mode == AudioManager.RINGER_MODE_SILENT) {
                    ret.put("ringerMode", "silent");
                } else {
                    ret.put("ringerMode", "unknown");
                }
            } else {
                ret.put("volumePct", JSObject.NULL);
                ret.put("ringerMode", "unknown");
            }
        } catch (Exception e) {
            ret.put("volumePct", JSObject.NULL);
            ret.put("ringerMode", "unknown");
        }

        // Brightness
        try {
            int rawBrightness = Settings.System.getInt(
                context.getContentResolver(),
                Settings.System.SCREEN_BRIGHTNESS
            );
            ret.put("brightnessPct", Math.max(0, Math.min(100, Math.round((rawBrightness * 100f) / 255f))));
        } catch (Exception e) {
            ret.put("brightnessPct", JSObject.NULL);
        }

        // Wi-Fi
        try {
            WifiManager wm = (WifiManager) context.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            ret.put("wifiEnabled", wm != null ? wm.isWifiEnabled() : JSObject.NULL);
        } catch (Exception e) {
            ret.put("wifiEnabled", JSObject.NULL);
        }

        // Bluetooth
        try {
            BluetoothAdapter ba = BluetoothAdapter.getDefaultAdapter();
            ret.put("bluetoothEnabled", ba != null ? ba.isEnabled() : JSObject.NULL);
        } catch (Exception e) {
            ret.put("bluetoothEnabled", JSObject.NULL);
        }

        // Notification listener & exact alarm
        ret.put("notificationAccessGranted", isNotificationAccessGranted(context));
        boolean exactAllowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            exactAllowed = am != null && am.canScheduleExactAlarms();
        }
        ret.put("exactAlarmAllowed", exactAllowed);

        call.resolve(ret);
    }

    @PluginMethod
    public void setTorch(PluginCall call) {
        ensureTorchCallback();
        Boolean enabled = call.getBoolean("enabled", true);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", "Flashlight requires Android 6.0+");
            call.resolve(ret);
            return;
        }
        try {
            CameraManager cm = (CameraManager) getContext().getSystemService(Context.CAMERA_SERVICE);
            if (cm == null) {
                call.reject("CameraManager unavailable.");
                return;
            }
            String camId = findFlashCameraId(cm);
            if (camId == null) {
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("error", "No flashlight available on this device.");
                call.resolve(ret);
                return;
            }
            boolean target = Boolean.TRUE.equals(enabled);
            cm.setTorchMode(camId, target);
            torchState = target;
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("torchOn", torchState);
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", e.getMessage());
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void setVolume(PluginCall call) {
        Integer pct = call.getInt("percent", 50);
        int clamped = Math.max(0, Math.min(100, pct != null ? pct : 50));
        try {
            AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            if (am == null) {
                call.reject("AudioManager unavailable.");
                return;
            }
            int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            int target = Math.round((clamped / 100f) * max);
            am.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("volumePct", max > 0 ? Math.round((target * 100f) / max) : clamped);
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", e.getMessage());
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void setBrightness(PluginCall call) {
        Integer pct = call.getInt("percent", 70);
        int clamped = Math.max(5, Math.min(100, pct != null ? pct : 70));
        Context context = getContext();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.System.canWrite(context)) {
            try {
                Intent intent = new Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS);
                intent.setData(Uri.parse("package:" + context.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
            } catch (Exception ignored) {
                // Ignore intent failure
            }
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("needsPermission", true);
            ret.put("error", "Allow 'Modify system settings' permission for Jarvis.");
            call.resolve(ret);
            return;
        }

        try {
            int value = Math.round((clamped / 100f) * 255f);
            Settings.System.putInt(
                context.getContentResolver(),
                Settings.System.SCREEN_BRIGHTNESS_MODE,
                Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
            );
            Settings.System.putInt(
                context.getContentResolver(),
                Settings.System.SCREEN_BRIGHTNESS,
                value
            );
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("brightnessPct", clamped);
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", e.getMessage());
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void setRingerMode(PluginCall call) {
        String modeStr = call.getString("mode", "normal");
        Context context = getContext();
        AudioManager am = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (am == null) {
            call.reject("AudioManager unavailable.");
            return;
        }

        int targetMode = AudioManager.RINGER_MODE_NORMAL;
        if ("vibrate".equalsIgnoreCase(modeStr)) {
            targetMode = AudioManager.RINGER_MODE_VIBRATE;
        } else if ("silent".equalsIgnoreCase(modeStr)) {
            targetMode = AudioManager.RINGER_MODE_SILENT;
        }

        if (targetMode == AudioManager.RINGER_MODE_SILENT && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && !nm.isNotificationPolicyAccessGranted()) {
                try {
                    Intent intent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(intent);
                } catch (Exception ignored) {
                    // Ignore
                }
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("needsPermission", true);
                ret.put("error", "Allow Do Not Disturb access for Silent mode.");
                call.resolve(ret);
                return;
            }
        }

        try {
            am.setRingerMode(targetMode);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("ringerMode", modeStr != null ? modeStr.toLowerCase() : "normal");
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", e.getMessage());
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void openSystemSettings(PluginCall call) {
        String section = call.getString("section", "settings");
        String action = Settings.ACTION_SETTINGS;
        if ("wifi".equalsIgnoreCase(section)) {
            action = Settings.ACTION_WIFI_SETTINGS;
        } else if ("bluetooth".equalsIgnoreCase(section)) {
            action = Settings.ACTION_BLUETOOTH_SETTINGS;
        } else if ("display".equalsIgnoreCase(section)) {
            action = Settings.ACTION_DISPLAY_SETTINGS;
        } else if ("sound".equalsIgnoreCase(section)) {
            action = Settings.ACTION_SOUND_SETTINGS;
        } else if ("battery".equalsIgnoreCase(section)) {
            action = Settings.ACTION_BATTERY_SAVER_SETTINGS;
        } else if ("dnd".equalsIgnoreCase(section)) {
            action = Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS;
        } else if ("app".equalsIgnoreCase(section)) {
            action = Settings.ACTION_APPLICATION_DETAILS_SETTINGS;
        }

        JSObject ret = new JSObject();
        try {
            Intent intent = new Intent(action);
            if (Settings.ACTION_APPLICATION_DETAILS_SETTINGS.equals(action)) {
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            ret.put("ok", true);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(fallback);
                ret.put("ok", true);
            } catch (Exception err) {
                ret.put("ok", false);
                ret.put("error", err.getMessage());
            }
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void getRecentNotifications(PluginCall call) {
        Integer limit = call.getInt("limit", 30);
        int max = limit != null ? limit : 30;
        JSONArray items = JarvisNotificationService.getRecentNotifications(getContext(), max);
        JSArray out = new JSArray();
        for (int i = 0; i < items.length(); i++) {
            out.put(items.optJSONObject(i));
        }
        JSObject ret = new JSObject();
        ret.put("granted", isNotificationAccessGranted(getContext()));
        ret.put("notifications", out);
        call.resolve(ret);
    }

    @PluginMethod
    public void replyToNotification(PluginCall call) {
        String key = call.getString("key", "");
        String message = call.getString("message", "");
        boolean ok = JarvisNotificationService.replyToNotification(getContext(), key, message);
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        if (!ok) {
            ret.put("error", "Reply action expired or unavailable for this notification.");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void clearNotifications(PluginCall call) {
        JarvisNotificationService.clearNotifications(getContext());
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            ret.put("ok", true);
        } catch (Exception e) {
            ret.put("ok", false);
            ret.put("error", e.getMessage());
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingAction(PluginCall call) {
        String action = MainActivity.consumePendingAction();
        JSObject ret = new JSObject();
        if (action != null && !action.isEmpty()) {
            ret.put("action", action);
        } else {
            ret.put("action", JSObject.NULL);
        }
        call.resolve(ret);
    }
}
