package com.jarvis.personalai;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

public class JarvisNotificationService extends NotificationListenerService {

    private static final String PREFS_NAME = "jarvis_notifications_prefs";
    private static final String KEY_ITEMS = "recent_notifications";
    private static final int MAX_ITEMS = 40;

    private static class ReplyActionRef {
        final PendingIntent pendingIntent;
        final RemoteInput remoteInput;

        ReplyActionRef(PendingIntent pendingIntent, RemoteInput remoteInput) {
            this.pendingIntent = pendingIntent;
            this.remoteInput = remoteInput;
        }
    }

    private static final Object LOCK = new Object();
    private static final List<JSONObject> MEMORY_ITEMS = new ArrayList<>();
    private static final Map<String, ReplyActionRef> REPLY_ACTIONS = new LinkedHashMap<>();

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) {
            return;
        }
        String pkg = sbn.getPackageName();
        if (pkg == null || pkg.equals(getPackageName())) {
            return;
        }

        Notification notification = sbn.getNotification();
        if (notification == null) {
            return;
        }
        if ((notification.flags & Notification.FLAG_ONGOING_EVENT) != 0) {
            return;
        }

        Bundle extras = notification.extras;
        if (extras == null) {
            return;
        }

        CharSequence titleSeq = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textSeq = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (textSeq == null || textSeq.length() == 0) {
            textSeq = extras.getCharSequence(Notification.EXTRA_TEXT);
        }

        String title = titleSeq != null ? titleSeq.toString().trim() : "";
        String text = textSeq != null ? textSeq.toString().trim() : "";
        if (title.isEmpty() && text.isEmpty()) {
            return;
        }

        String key = sbn.getKey();
        if (key == null || key.isEmpty()) {
            key = pkg + ":" + sbn.getId() + ":" + sbn.getPostTime();
        }

        ReplyActionRef replyRef = extractReplyAction(notification);
        String appName = resolveAppName(this, pkg);

        try {
            JSONObject item = new JSONObject();
            item.put("id", key);
            item.put("key", key);
            item.put("packageName", pkg);
            item.put("appName", appName);
            item.put("title", title.length() > 140 ? title.substring(0, 140) : title);
            item.put("text", text.length() > 500 ? text.substring(0, 500) : text);
            item.put("timestamp", sbn.getPostTime() > 0 ? sbn.getPostTime() : System.currentTimeMillis());
            item.put("canReply", replyRef != null);

            synchronized (LOCK) {
                for (int i = MEMORY_ITEMS.size() - 1; i >= 0; i--) {
                    JSONObject existing = MEMORY_ITEMS.get(i);
                    if (key.equals(existing.optString("key"))) {
                        MEMORY_ITEMS.remove(i);
                    }
                }
                MEMORY_ITEMS.add(0, item);
                while (MEMORY_ITEMS.size() > MAX_ITEMS) {
                    JSONObject removed = MEMORY_ITEMS.remove(MEMORY_ITEMS.size() - 1);
                    REPLY_ACTIONS.remove(removed.optString("key"));
                }
                if (replyRef != null) {
                    REPLY_ACTIONS.put(key, replyRef);
                }
                persistLocked(this);
            }
        } catch (Exception ignored) {
            // Skip malformed notification payloads
        }
    }

    private static ReplyActionRef extractReplyAction(Notification notification) {
        if (notification.actions == null) {
            return null;
        }
        for (Notification.Action action : notification.actions) {
            if (action == null || action.actionIntent == null) {
                continue;
            }
            RemoteInput[] inputs = action.getRemoteInputs();
            if (inputs != null) {
                for (RemoteInput input : inputs) {
                    if (input != null && input.getAllowFreeFormInput()) {
                        return new ReplyActionRef(action.actionIntent, input);
                    }
                }
            }
        }
        return null;
    }

    private static String resolveAppName(Context context, String pkg) {
        try {
            PackageManager pm = context.getPackageManager();
            ApplicationInfo info = pm.getApplicationInfo(pkg, 0);
            CharSequence label = pm.getApplicationLabel(info);
            if (label != null && label.length() > 0) {
                return label.toString();
            }
        } catch (Exception ignored) {
            // Fallback to package segment
        }
        int dot = pkg.lastIndexOf('.');
        if (dot >= 0 && dot + 1 < pkg.length()) {
            String tail = pkg.substring(dot + 1);
            return tail.substring(0, 1).toUpperCase() + tail.substring(1);
        }
        return pkg;
    }

    private static void persistLocked(Context context) {
        try {
            JSONArray arr = new JSONArray();
            for (JSONObject obj : MEMORY_ITEMS) {
                arr.put(obj);
            }
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_ITEMS, arr.toString()).apply();
        } catch (Exception ignored) {
            // Best effort cache
        }
    }

    public static JSONArray getRecentNotifications(Context context, int limit) {
        synchronized (LOCK) {
            if (MEMORY_ITEMS.isEmpty() && context != null) {
                try {
                    SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                    String raw = prefs.getString(KEY_ITEMS, "[]");
                    JSONArray cached = new JSONArray(raw);
                    for (int i = 0; i < cached.length() && i < MAX_ITEMS; i++) {
                        JSONObject obj = cached.optJSONObject(i);
                        if (obj != null) {
                            // Persisted items cannot reply after process restart
                            obj.put("canReply", REPLY_ACTIONS.containsKey(obj.optString("key")));
                            MEMORY_ITEMS.add(obj);
                        }
                    }
                } catch (Exception ignored) {
                    // Ignore corrupt cache
                }
            }

            JSONArray out = new JSONArray();
            int max = Math.max(1, Math.min(limit, MAX_ITEMS));
            for (int i = 0; i < MEMORY_ITEMS.size() && i < max; i++) {
                JSONObject obj = MEMORY_ITEMS.get(i);
                try {
                    JSONObject copy = new JSONObject(obj.toString());
                    copy.put("canReply", REPLY_ACTIONS.containsKey(obj.optString("key")));
                    out.put(copy);
                } catch (Exception ignored) {
                    // Ignore copy error
                }
            }
            return out;
        }
    }

    public static boolean replyToNotification(Context context, String key, String replyText) {
        if (key == null || key.isEmpty() || replyText == null || replyText.trim().isEmpty()) {
            return false;
        }
        ReplyActionRef ref;
        synchronized (LOCK) {
            ref = REPLY_ACTIONS.get(key);
        }
        if (ref == null) {
            return false;
        }
        try {
            Intent fillIn = new Intent();
            Bundle bundle = new Bundle();
            bundle.putCharSequence(ref.remoteInput.getResultKey(), replyText.trim());
            RemoteInput.addResultsToIntent(new RemoteInput[] { ref.remoteInput }, fillIn, bundle);
            ref.pendingIntent.send(context, 0, fillIn);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static void clearNotifications(Context context) {
        synchronized (LOCK) {
            MEMORY_ITEMS.clear();
            REPLY_ACTIONS.clear();
            if (context != null) {
                SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit().remove(KEY_ITEMS).apply();
            }
        }
    }
}
