package com.jarvis.personalai;

import android.Manifest;
import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;

public class JarvisBackgroundService extends Service {

    public static final String CHANNEL_ID = "jarvis_background_channel";
    public static final String WAKE_ALERT_CHANNEL_ID = "jarvis_wake_fullscreen_channel";
    public static final int NOTIFICATION_ID = 9001;
    public static final int WAKE_ALERT_NOTIFICATION_ID = 9002;

    public static final String ACTION_START_OR_UPDATE = "com.jarvis.personalai.ACTION_START_BG";
    public static final String ACTION_STOP_SERVICE = "com.jarvis.personalai.ACTION_STOP_BG";
    public static final String ACTION_START_WAKE = "com.jarvis.personalai.ACTION_START_WAKE";
    public static final String ACTION_PAUSE_WAKE = "com.jarvis.personalai.ACTION_PAUSE_WAKE";
    public static final String ACTION_RESUME_WAKE = "com.jarvis.personalai.ACTION_RESUME_WAKE";
    public static final String ACTION_STOP_WAKE = "com.jarvis.personalai.ACTION_STOP_WAKE";
    public static final String ACTION_UPDATE_WAKE_PHRASE = "com.jarvis.personalai.ACTION_UPDATE_WAKE_PHRASE";

    public static final String EXTRA_TITLE = "extra_title";
    public static final String EXTRA_SUBTITLE = "extra_subtitle";
    public static final String EXTRA_WAKE_PHRASE = "extra_wake_phrase";
    public static final String EXTRA_WAKE_LANG = "extra_wake_lang";
    public static final String EXTRA_WAKE_COMMAND = "extra_wake_command";

    private static final String PREFS_NAME = "jarvis_bg_prefs";
    private static final String KEY_BG_ENABLED = "bg_enabled";
    private static final String KEY_WAKE_ENABLED = "wake_enabled";
    private static final String KEY_WAKE_PHRASE = "wake_phrase";
    private static final String KEY_WAKE_LANG = "wake_lang";

    private static volatile boolean running = false;
    private static volatile JarvisBackgroundService activeInstance = null;

    public interface StopListener {
        void onStoppedFromNotification();
    }

    public interface WakeEventListener {
        void onWakeDetected(String commandAfterPhrase, String fullTranscript, String matchedPhrase, boolean fromLockedScreen);
        void onWakeStatusChanged(boolean listening, @Nullable String lastError);
    }

    private static volatile StopListener stopListener;
    private static volatile WakeEventListener wakeEventListener;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private SpeechRecognizer wakeRecognizer;
    private Runnable pendingWakeRestartRunnable;
    private BroadcastReceiver screenStateReceiver;

    private volatile boolean wakeRunning = false;
    private volatile boolean wakePaused = false;
    private volatile boolean wakeListeningNow = false;
    private String wakePhrase = "hey jarvis";
    private String wakeLang = "en-IN";
    private long lastWakeTriggerMs = 0L;

    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private String currentTitle = "JARVIS AI · Always Ready";
    private String currentSubtitle = "Hey Jarvis · Screen off & lock screen par active";

    public static void setStopListener(@Nullable StopListener listener) {
        stopListener = listener;
    }

    public static void setWakeEventListener(@Nullable WakeEventListener listener) {
        wakeEventListener = listener;
    }

    public static boolean isRunning() {
        return running;
    }

    public static boolean isWakeListeningNow() {
        JarvisBackgroundService svc = activeInstance;
        return svc != null && svc.wakeListeningNow;
    }

    public static boolean isBackgroundEnabledPref(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getBoolean(KEY_BG_ENABLED, true);
    }

    public static void setBackgroundEnabledPref(Context context, boolean enabled) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_BG_ENABLED, enabled).apply();
    }

    public static boolean isWakeEnabledPref(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getBoolean(KEY_WAKE_ENABLED, true);
    }

    public static void setWakeEnabledPref(Context context, boolean enabled, @Nullable String phrase, @Nullable String lang) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = prefs.edit().putBoolean(KEY_WAKE_ENABLED, enabled);
        if (phrase != null && !phrase.trim().isEmpty()) {
            ed.putString(KEY_WAKE_PHRASE, normalizePhrase(phrase));
        }
        if (lang != null && !lang.trim().isEmpty()) {
            ed.putString(KEY_WAKE_LANG, lang.trim());
        }
        ed.apply();
    }

    public static void startOrResumeServiceWake(Context context, String phrase, String lang) {
        setBackgroundEnabledPref(context, true);
        setWakeEnabledPref(context, true, phrase, lang);
        Intent intent = new Intent(context, JarvisBackgroundService.class);
        intent.setAction(ACTION_START_WAKE);
        intent.putExtra(EXTRA_WAKE_PHRASE, phrase);
        intent.putExtra(EXTRA_WAKE_LANG, lang);
        try {
            ContextCompat.startForegroundService(context, intent);
        } catch (Exception ignored) {
            // Best effort if restricted
        }
    }

    public static void pauseServiceWake(Context context) {
        JarvisBackgroundService svc = activeInstance;
        if (svc != null) {
            svc.mainHandler.post(() -> {
                svc.wakePaused = true;
                svc.cancelWakeRestart();
                svc.destroyWakeRecognizer();
                svc.emitWakeStatus(false, null);
            });
        }
    }

    public static void resumeServiceWake(Context context) {
        JarvisBackgroundService svc = activeInstance;
        if (svc != null) {
            svc.mainHandler.post(() -> {
                svc.wakePaused = false;
                if (svc.wakeRunning) {
                    svc.scheduleWakeRestart(300L);
                }
            });
        } else if (isWakeEnabledPref(context)) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            startOrResumeServiceWake(
                context,
                prefs.getString(KEY_WAKE_PHRASE, "hey jarvis"),
                prefs.getString(KEY_WAKE_LANG, "en-IN")
            );
        }
    }

    public static void stopServiceWake(Context context) {
        setWakeEnabledPref(context, false, null, null);
        JarvisBackgroundService svc = activeInstance;
        if (svc != null) {
            svc.mainHandler.post(() -> {
                svc.wakeRunning = false;
                svc.wakePaused = false;
                svc.cancelWakeRestart();
                svc.destroyWakeRecognizer();
                svc.emitWakeStatus(false, null);
            });
        }
    }

    public static void updateServiceWakePhrase(Context context, String phrase) {
        String clean = normalizePhrase(phrase);
        if (clean.isEmpty()) clean = "hey jarvis";
        setWakeEnabledPref(context, isWakeEnabledPref(context), clean, null);
        JarvisBackgroundService svc = activeInstance;
        if (svc != null) {
            svc.wakePhrase = clean;
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        activeInstance = this;
        createNotificationChannels();
        acquireLocks();
        registerScreenReceiver();

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        wakePhrase = normalizePhrase(prefs.getString(KEY_WAKE_PHRASE, "hey jarvis"));
        if (wakePhrase.isEmpty()) wakePhrase = "hey jarvis";
        wakeLang = prefs.getString(KEY_WAKE_LANG, "en-IN");
        if (prefs.getBoolean(KEY_WAKE_ENABLED, true)) {
            wakeRunning = true;
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null && intent.getAction() != null
            ? intent.getAction()
            : ACTION_START_OR_UPDATE;

        if (ACTION_STOP_SERVICE.equals(action)) {
            setBackgroundEnabledPref(this, false);
            running = false;
            wakeRunning = false;
            wakePaused = false;
            cancelWakeRestart();
            destroyWakeRecognizer();
            emitWakeStatus(false, null);
            stopForegroundCompat();
            stopSelf();
            if (stopListener != null) {
                try {
                    stopListener.onStoppedFromNotification();
                } catch (Exception ignored) {
                    // Ignore listener errors
                }
            }
            return START_NOT_STICKY;
        }

        if (intent != null) {
            String title = intent.getStringExtra(EXTRA_TITLE);
            String subtitle = intent.getStringExtra(EXTRA_SUBTITLE);
            if (title != null && !title.trim().isEmpty()) {
                currentTitle = title.trim();
            }
            if (subtitle != null && !subtitle.trim().isEmpty()) {
                currentSubtitle = subtitle.trim();
            }
        }

        Notification notification = buildNotification(currentTitle, currentSubtitle);
        startForegroundCompat(notification);
        running = true;
        acquireLocks();

        if (ACTION_START_WAKE.equals(action)) {
            if (intent != null) {
                String p = normalizePhrase(intent.getStringExtra(EXTRA_WAKE_PHRASE));
                if (!p.isEmpty()) wakePhrase = p;
                String l = intent.getStringExtra(EXTRA_WAKE_LANG);
                if (l != null && !l.trim().isEmpty()) wakeLang = l.trim();
            }
            wakeRunning = true;
            wakePaused = false;
            setWakeEnabledPref(this, true, wakePhrase, wakeLang);
            mainHandler.post(() -> startWakeCycle());
        } else if (ACTION_PAUSE_WAKE.equals(action)) {
            wakePaused = true;
            mainHandler.post(() -> {
                cancelWakeRestart();
                destroyWakeRecognizer();
                emitWakeStatus(false, null);
            });
        } else if (ACTION_RESUME_WAKE.equals(action)) {
            wakePaused = false;
            if (wakeRunning) {
                mainHandler.post(() -> scheduleWakeRestart(250L));
            }
        } else if (ACTION_STOP_WAKE.equals(action)) {
            wakeRunning = false;
            wakePaused = false;
            mainHandler.post(() -> {
                cancelWakeRestart();
                destroyWakeRecognizer();
                emitWakeStatus(false, null);
            });
        } else if (wakeRunning && !wakePaused && wakeRecognizer == null) {
            mainHandler.post(() -> startWakeCycle());
        }

        return START_STICKY;
    }

    private void registerScreenReceiver() {
        if (screenStateReceiver != null) return;
        screenStateReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null) return;
                String act = intent.getAction();
                if (Intent.ACTION_SCREEN_OFF.equals(act)) {
                    // Screen turned off: ensure CPU wake lock & keep wake word active
                    acquireLocks();
                    if (wakeRunning && !wakePaused) {
                        mainHandler.post(() -> {
                            if (wakeRecognizer == null) {
                                scheduleWakeRestart(300L);
                            }
                        });
                    }
                } else if (Intent.ACTION_SCREEN_ON.equals(act) || Intent.ACTION_USER_PRESENT.equals(act)) {
                    acquireLocks();
                    if (wakeRunning && !wakePaused && wakeRecognizer == null) {
                        mainHandler.post(() -> scheduleWakeRestart(300L));
                    }
                }
            }
        };
        IntentFilter filter = new IntentFilter();
        filter.addAction(Intent.ACTION_SCREEN_OFF);
        filter.addAction(Intent.ACTION_SCREEN_ON);
        filter.addAction(Intent.ACTION_USER_PRESENT);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(screenStateReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(screenStateReceiver, filter);
            }
        } catch (Exception ignored) {
            // Ignore receiver registration failure
        }
    }

    private void unregisterScreenReceiver() {
        if (screenStateReceiver != null) {
            try {
                unregisterReceiver(screenStateReceiver);
            } catch (Exception ignored) {
                // Ignore
            }
            screenStateReceiver = null;
        }
    }

    private boolean isDeviceLockedOrScreenOff() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            boolean screenInteractive = pm == null || pm.isInteractive();
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            boolean locked = km != null && km.isKeyguardLocked();
            return !screenInteractive || locked;
        } catch (Exception e) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private void wakeUpScreenTemporarily() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isInteractive()) {
                PowerManager.WakeLock screenLock = pm.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                    "jarvis:ScreenWakeUpLock"
                );
                screenLock.setReferenceCounted(false);
                screenLock.acquire(10_000L);
            }
        } catch (Exception ignored) {
            // Best effort on newer Android where setTurnScreenOn + FullScreenIntent wakes screen
        }
    }

    private void launchOverLockScreenOrWake(String commandAfterPhrase) {
        wakeUpScreenTemporarily();

        int immutableFlag = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE
            : 0;

        Intent launchIntent = new Intent(this, MainActivity.class);
        launchIntent.setAction("com.jarvis.personalai.VOICE_WAKE");
        launchIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_SINGLE_TOP |
            Intent.FLAG_ACTIVITY_CLEAR_TOP |
            Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
        );
        launchIntent.putExtra(JarvisWidgetProvider.EXTRA_JARVIS_ACTION, "voice_wake");
        if (commandAfterPhrase != null && !commandAfterPhrase.trim().isEmpty()) {
            launchIntent.putExtra(EXTRA_WAKE_COMMAND, commandAfterPhrase.trim());
        }

        boolean lockedOrOff = isDeviceLockedOrScreenOff();

        // 1. Direct Activity launch (works smoothly when screen is awake or background start permitted)
        try {
            startActivity(launchIntent);
        } catch (Exception ignored) {
            // Fall through to FullScreenIntent notification below
        }

        // 2. High-priority FullScreenIntent notification: official Android way to wake & display over lock screen!
        if (lockedOrOff) {
            try {
                PendingIntent fullScreenPi = PendingIntent.getActivity(
                    this,
                    9050,
                    launchIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag
                );

                String promptText = (commandAfterPhrase != null && !commandAfterPhrase.trim().isEmpty())
                    ? "\"" + commandAfterPhrase.trim() + "\""
                    : "Sun raha hu... aap bolein";

                Notification wakeAlert = new NotificationCompat.Builder(this, WAKE_ALERT_CHANNEL_ID)
                    .setContentTitle("JARVIS Active")
                    .setContentText(promptText)
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setPriority(NotificationCompat.PRIORITY_MAX)
                    .setCategory(NotificationCompat.CATEGORY_CALL)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setAutoCancel(true)
                    .setFullScreenIntent(fullScreenPi, true)
                    .setContentIntent(fullScreenPi)
                    .build();

                NotificationManager nm = getSystemService(NotificationManager.class);
                if (nm != null) {
                    nm.notify(WAKE_ALERT_NOTIFICATION_ID, wakeAlert);
                    mainHandler.postDelayed(() -> {
                        try {
                            nm.cancel(WAKE_ALERT_NOTIFICATION_ID);
                        } catch (Exception ignored) {
                            // Ignore cancel error
                        }
                    }, 4500L);
                }
            } catch (Exception ignored) {
                // Ignore notification permission errors
            }
        }
    }

    private void cancelWakeRestart() {
        if (pendingWakeRestartRunnable != null) {
            mainHandler.removeCallbacks(pendingWakeRestartRunnable);
            pendingWakeRestartRunnable = null;
        }
    }

    private void destroyWakeRecognizer() {
        wakeListeningNow = false;
        if (wakeRecognizer != null) {
            try {
                wakeRecognizer.cancel();
            } catch (Exception ignored) {
                // Ignore
            }
            try {
                wakeRecognizer.destroy();
            } catch (Exception ignored) {
                // Ignore
            }
            wakeRecognizer = null;
        }
    }

    private void scheduleWakeRestart(long delayMs) {
        cancelWakeRestart();
        if (!wakeRunning || wakePaused) return;
        pendingWakeRestartRunnable = () -> {
            pendingWakeRestartRunnable = null;
            if (wakeRunning && !wakePaused) {
                startWakeCycle();
            }
        };
        mainHandler.postDelayed(pendingWakeRestartRunnable, delayMs);
    }

    private void startWakeCycle() {
        if (!wakeRunning || wakePaused) return;
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            emitWakeStatus(false, "Google Speech Recognition unavailable on device.");
            return;
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            emitWakeStatus(false, "Microphone permission required for Hey Jarvis.");
            return;
        }

        destroyWakeRecognizer();
        try {
            wakeRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
            wakeRecognizer.setRecognitionListener(new RecognitionListener() {
                @Override
                public void onReadyForSpeech(Bundle params) {
                    wakeListeningNow = true;
                    emitWakeStatus(true, null);
                }

                @Override
                public void onBeginningOfSpeech() {}

                @Override
                public void onRmsChanged(float rmsdB) {}

                @Override
                public void onBufferReceived(byte[] buffer) {}

                @Override
                public void onEndOfSpeech() {}

                @Override
                public void onError(int error) {
                    wakeListeningNow = false;
                    if (!wakeRunning || wakePaused) return;
                    if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                        wakeRunning = false;
                        emitWakeStatus(false, "Microphone permission denied.");
                        return;
                    }
                    long delay = (error == SpeechRecognizer.ERROR_NO_MATCH ||
                                  error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) ? 350L : 1400L;
                    if (error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY) {
                        destroyWakeRecognizer();
                        delay = 900L;
                    }
                    scheduleWakeRestart(delay);
                }

                @Override
                public void onResults(Bundle results) {
                    handleWakeResults(results);
                    if (wakeRunning && !wakePaused && wakeRecognizer != null) {
                        scheduleWakeRestart(350L);
                    }
                }

                @Override
                public void onPartialResults(Bundle partialResults) {
                    handleWakeResults(partialResults);
                }

                @Override
                public void onEvent(int eventType, Bundle params) {}
            });

            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, wakeLang);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, wakeLang);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
            intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2800L);
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 7000L);

            wakeRecognizer.startListening(intent);
            wakeListeningNow = true;
            emitWakeStatus(true, null);
        } catch (Exception e) {
            wakeListeningNow = false;
            emitWakeStatus(false, "Wake service error: " + e.getMessage());
            scheduleWakeRestart(1800L);
        }
    }

    private void handleWakeResults(Bundle bundle) {
        if (bundle == null || !wakeRunning || wakePaused) return;
        ArrayList<String> matches = bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (matches == null || matches.isEmpty()) return;

        for (String raw : matches) {
            String clean = normalizePhrase(raw);
            if (clean.isEmpty()) continue;

            String matched = findMatchedPhrase(clean);
            if (matched == null) continue;

            long now = System.currentTimeMillis();
            if (now - lastWakeTriggerMs < 2400L) {
                return;
            }
            lastWakeTriggerMs = now;

            int idx = clean.indexOf(matched);
            String after = clean.substring(idx + matched.length()).trim();
            boolean fromLockScreen = isDeviceLockedOrScreenOff();

            destroyWakeRecognizer();
            launchOverLockScreenOrWake(after);

            WakeEventListener listener = wakeEventListener;
            if (listener != null) {
                try {
                    listener.onWakeDetected(after, raw.trim(), matched, fromLockScreen);
                } catch (Exception ignored) {
                    // Ignore listener errors
                }
            }
            return;
        }
    }

    private void emitWakeStatus(boolean listening, @Nullable String lastError) {
        wakeListeningNow = listening;
        WakeEventListener listener = wakeEventListener;
        if (listener != null) {
            try {
                listener.onWakeStatusChanged(listening, lastError);
            } catch (Exception ignored) {
                // Ignore
            }
        }
    }

    private Set<String> getCandidates() {
        Set<String> set = new LinkedHashSet<>();
        String base = (wakePhrase == null || wakePhrase.isEmpty()) ? "hey jarvis" : wakePhrase;
        set.add(base);
        if (base.contains("jarvis")) {
            set.add("hey jarvis");
            set.add("ok jarvis");
            set.add("hi jarvis");
            set.add("hello jarvis");
            set.add("hey jarvish");
            set.add("ok jarvish");
            set.add("हे जार्विस");
            set.add("ओके जार्विस");
            set.add("हेलो जार्विस");
        }
        return set;
    }

    @Nullable
    private String findMatchedPhrase(String clean) {
        for (String candidate : getCandidates()) {
            if (clean.contains(candidate)) {
                return candidate;
            }
        }
        return null;
    }

    private static String normalizePhrase(@Nullable String input) {
        if (input == null) return "";
        return input
            .toLowerCase(Locale.ROOT)
            .replaceAll("[^\\p{L}\\p{N}\\s]+", " ")
            .replaceAll("\\s+", " ")
            .trim();
    }

    private void startForegroundCompat(Notification notification) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                int fgType = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
                boolean hasMic = ContextCompat.checkSelfPermission(
                    this,
                    Manifest.permission.RECORD_AUDIO
                ) == PackageManager.PERMISSION_GRANTED;
                if (hasMic) {
                    fgType |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
                }
                try {
                    startForeground(NOTIFICATION_ID, notification, fgType);
                } catch (SecurityException se) {
                    startForeground(
                        NOTIFICATION_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                    );
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                int fgType = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
                if (
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
                    ContextCompat.checkSelfPermission(
                        this,
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                ) {
                    fgType |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
                }
                startForeground(NOTIFICATION_ID, notification, fgType);
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } catch (Exception ignored) {
            try {
                startForeground(NOTIFICATION_ID, notification);
            } catch (Exception ignoredInner) {
                // Ignore if OS blocks foreground elevation
            }
        }
    }

    private void stopForegroundCompat() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Exception ignored) {
            // Ignore
        }
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager == null) return;

            if (manager.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "JARVIS Background Assistant",
                    NotificationManager.IMPORTANCE_LOW
                );
                channel.setDescription("Keeps JARVIS Hey Jarvis wake word, voice, and music active when screen is off");
                channel.setShowBadge(false);
                channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                manager.createNotificationChannel(channel);
            }

            if (manager.getNotificationChannel(WAKE_ALERT_CHANNEL_ID) == null) {
                NotificationChannel wakeChannel = new NotificationChannel(
                    WAKE_ALERT_CHANNEL_ID,
                    "JARVIS Lock Screen Wake",
                    NotificationManager.IMPORTANCE_HIGH
                );
                wakeChannel.setDescription("Wakes screen over Lock Screen when you say Hey Jarvis");
                wakeChannel.setShowBadge(false);
                wakeChannel.setSound(null, null);
                wakeChannel.enableVibration(true);
                wakeChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                manager.createNotificationChannel(wakeChannel);
            }
        }
    }

    private Notification buildNotification(String title, String subtitle) {
        int immutableFlag = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE
            : 0;

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPendingIntent = PendingIntent.getActivity(
            this,
            100,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag
        );

        Intent wakeTapIntent = new Intent(this, MainActivity.class);
        wakeTapIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        wakeTapIntent.putExtra(JarvisWidgetProvider.EXTRA_JARVIS_ACTION, "voice_wake");
        PendingIntent wakeTapPi = PendingIntent.getActivity(
            this,
            102,
            wakeTapIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag
        );

        Intent stopIntent = new Intent(this, JarvisBackgroundService.class);
        stopIntent.setAction(ACTION_STOP_SERVICE);
        PendingIntent stopPendingIntent = PendingIntent.getService(
            this,
            101,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag
        );

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(subtitle)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(openPendingIntent)
            .addAction(0, "Speak", wakeTapPi)
            .addAction(0, "Stop", stopPendingIntent)
            .build();
    }

    private void acquireLocks() {
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK,
                        "jarvis:BackgroundWakeLock"
                    );
                    wakeLock.setReferenceCounted(false);
                }
            }
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire();
            }
        } catch (Exception ignored) {
            // Ignore wake lock errors
        }

        try {
            if (wifiLock == null) {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm != null) {
                    int mode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                        ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                        : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                    wifiLock = wm.createWifiLock(mode, "jarvis:BackgroundWifiLock");
                    wifiLock.setReferenceCounted(false);
                }
            }
            if (wifiLock != null && !wifiLock.isHeld()) {
                wifiLock.acquire();
            }
        } catch (Exception ignored) {
            // Ignore wifi lock errors
        }
    }

    private void releaseLocks() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
            // Ignore
        }
        try {
            if (wifiLock != null && wifiLock.isHeld()) {
                wifiLock.release();
            }
        } catch (Exception ignored) {
            // Ignore
        }
    }

    @Override
    public void onDestroy() {
        activeInstance = null;
        running = false;
        wakeRunning = false;
        cancelWakeRestart();
        destroyWakeRecognizer();
        unregisterScreenReceiver();
        releaseLocks();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
