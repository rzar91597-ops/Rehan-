package com.jarvis.personalai;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;

public class JarvisAlarmReceiver extends BroadcastReceiver {

    public static final String CHANNEL_ID = "jarvis_alarms_channel";
    public static final String EXTRA_ALARM_ID = "alarm_id";
    public static final String EXTRA_ALARM_LABEL = "alarm_label";
    public static final String EXTRA_ALARM_KIND = "alarm_kind";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) {
            return;
        }

        String alarmId = intent.getStringExtra(EXTRA_ALARM_ID);
        String label = intent.getStringExtra(EXTRA_ALARM_LABEL);
        String kind = intent.getStringExtra(EXTRA_ALARM_KIND);

        if (label == null || label.trim().isEmpty()) {
            label = "reminder".equals(kind) ? "Jarvis Reminder" : "Jarvis Alarm";
        }

        ensureChannel(context);

        try {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                PowerManager.WakeLock wl = pm.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "jarvis:alarm_wakelock"
                );
                wl.acquire(8000L);
            }
        } catch (Exception ignored) {
            // Wake lock best effort
        }

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_CLEAR_TOP |
            Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        openIntent.putExtra(EXTRA_ALARM_ID, alarmId != null ? alarmId : "");
        openIntent.putExtra(EXTRA_ALARM_LABEL, label);
        openIntent.putExtra(EXTRA_ALARM_KIND, kind != null ? kind : "alarm");

        int requestCode = alarmId != null ? alarmId.hashCode() : (int) (System.currentTimeMillis() & 0xfffffff);
        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        PendingIntent contentIntent = PendingIntent.getActivity(
            context,
            requestCode,
            openIntent,
            pendingFlags
        );

        Uri soundUri = RingtoneManager.getDefaultUri(
            "reminder".equals(kind)
                ? RingtoneManager.TYPE_NOTIFICATION
                : RingtoneManager.TYPE_ALARM
        );
        if (soundUri == null) {
            soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        }

        String title = "reminder".equals(kind) ? "JARVIS Reminder" : "JARVIS Alarm";
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(label)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory("reminder".equals(kind) ? NotificationCompat.CATEGORY_REMINDER : NotificationCompat.CATEGORY_ALARM)
            .setAutoCancel(true)
            .setSound(soundUri)
            .setVibrate(new long[] { 0, 500, 250, 500, 250, 700 })
            .setContentIntent(contentIntent);

        if (!"reminder".equals(kind)) {
            builder.setFullScreenIntent(contentIntent, true);
        }

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            try {
                nm.notify(requestCode, builder.build());
            } catch (SecurityException ignored) {
                // POST_NOTIFICATIONS might not be granted on Android 13+
            }
        }
    }

    public static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) {
            return;
        }
        Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (soundUri == null) {
            soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        }
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "Jarvis Alarms & Reminders",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Scheduled alarms, timers, and reminders from Jarvis");
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] { 0, 500, 250, 500, 250, 700 });
        if (soundUri != null) {
            channel.setSound(soundUri, attrs);
        }
        nm.createNotificationChannel(channel);
    }
}
