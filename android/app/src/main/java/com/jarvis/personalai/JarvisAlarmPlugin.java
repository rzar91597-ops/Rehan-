package com.jarvis.personalai;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.AlarmClock;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "JarvisAlarm")
public class JarvisAlarmPlugin extends Plugin {

    @PluginMethod
    public void scheduleAlarm(PluginCall call) {
        String id = call.getString("id", String.valueOf(System.currentTimeMillis()));
        String label = call.getString("label", "Jarvis Alarm");
        String kind = call.getString("kind", "alarm");
        Double triggerAtDouble = call.getDouble("triggerAt");

        if (triggerAtDouble == null || triggerAtDouble <= 0) {
            call.reject("Invalid triggerAt timestamp.");
            return;
        }
        long triggerAt = triggerAtDouble.longValue();

        Context context = getContext();
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            call.reject("AlarmManager unavailable.");
            return;
        }

        JarvisAlarmReceiver.ensureChannel(context);

        Intent intent = new Intent(context, JarvisAlarmReceiver.class);
        intent.putExtra(JarvisAlarmReceiver.EXTRA_ALARM_ID, id);
        intent.putExtra(JarvisAlarmReceiver.EXTRA_ALARM_LABEL, label);
        intent.putExtra(JarvisAlarmReceiver.EXTRA_ALARM_KIND, kind);

        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        PendingIntent pi = PendingIntent.getBroadcast(
            context,
            id != null ? id.hashCode() : 1001,
            intent,
            pendingFlags
        );

        boolean exactUsed = false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    exactUsed = true;
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                exactUsed = true;
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                exactUsed = true;
            }
        } catch (SecurityException e) {
            am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
        }

        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("exact", exactUsed);
        ret.put("id", id);
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelAlarm(PluginCall call) {
        String id = call.getString("id", "");
        Context context = getContext();
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null && id != null && !id.isEmpty()) {
            Intent intent = new Intent(context, JarvisAlarmReceiver.class);
            int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(
                context,
                id.hashCode(),
                intent,
                pendingFlags
            );
            am.cancel(pi);
            pi.cancel();
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void openSystemAlarm(PluginCall call) {
        Integer hour = call.getInt("hour", 7);
        Integer minute = call.getInt("minute", 0);
        String label = call.getString("label", "Jarvis Alarm");

        Intent intent = new Intent(AlarmClock.ACTION_SET_ALARM);
        intent.putExtra(AlarmClock.EXTRA_HOUR, hour != null ? hour : 7);
        intent.putExtra(AlarmClock.EXTRA_MINUTES, minute != null ? minute : 0);
        intent.putExtra(AlarmClock.EXTRA_MESSAGE, label != null ? label : "Jarvis Alarm");
        intent.putExtra(AlarmClock.EXTRA_SKIP_UI, false);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        JSObject ret = new JSObject();
        try {
            getContext().startActivity(intent);
            ret.put("ok", true);
        } catch (Exception e) {
            ret.put("ok", false);
            ret.put("error", e.getMessage());
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void openSystemTimer(PluginCall call) {
        Integer seconds = call.getInt("seconds", 60);
        String label = call.getString("label", "Jarvis Timer");

        Intent intent = new Intent(AlarmClock.ACTION_SET_TIMER);
        intent.putExtra(AlarmClock.EXTRA_LENGTH, seconds != null ? Math.max(1, seconds) : 60);
        intent.putExtra(AlarmClock.EXTRA_MESSAGE, label != null ? label : "Jarvis Timer");
        intent.putExtra(AlarmClock.EXTRA_SKIP_UI, false);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        JSObject ret = new JSObject();
        try {
            getContext().startActivity(intent);
            ret.put("ok", true);
        } catch (Exception e) {
            ret.put("ok", false);
            ret.put("error", e.getMessage());
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void canScheduleExactAlarms(PluginCall call) {
        boolean allowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            allowed = am != null && am.canScheduleExactAlarms();
        }
        JSObject ret = new JSObject();
        ret.put("allowed", allowed);
        call.resolve(ret);
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                ret.put("ok", true);
            } else {
                ret.put("ok", true);
            }
        } catch (Exception e) {
            ret.put("ok", false);
            ret.put("error", e.getMessage());
        }
        call.resolve(ret);
    }
}
