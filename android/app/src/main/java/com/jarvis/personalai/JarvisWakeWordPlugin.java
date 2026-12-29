package com.jarvis.personalai;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Base64;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "JarvisWakeWord")
public class JarvisWakeWordPlugin extends Plugin {

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private SpeechRecognizer commandRecognizer;
    private Thread wavCaptureThread;
    private final AtomicBoolean wavCaptureCancelled = new AtomicBoolean(false);

    private volatile boolean capturingCommand = false;
    private volatile boolean wakeRequested = false;
    private String lang = "en-IN";

    @Override
    public void load() {
        super.load();
        JarvisBackgroundService.setWakeEventListener(new JarvisBackgroundService.WakeEventListener() {
            @Override
            public void onWakeDetected(
                String commandAfterPhrase,
                String fullTranscript,
                String matchedPhrase,
                boolean fromLockedScreen
            ) {
                JSObject payload = new JSObject();
                payload.put("commandAfterPhrase", commandAfterPhrase != null ? commandAfterPhrase : "");
                payload.put("fullTranscript", fullTranscript != null ? fullTranscript : "");
                payload.put("matchedPhrase", matchedPhrase != null ? matchedPhrase : "hey jarvis");
                payload.put("fromLockScreen", fromLockedScreen);
                payload.put("isFinal", true);
                notifyListeners("wakeWordDetected", payload);
            }

            @Override
            public void onWakeStatusChanged(boolean listening, @Nullable String lastError) {
                JSObject payload = new JSObject();
                payload.put("listening", listening);
                if (lastError != null && !lastError.isEmpty()) {
                    payload.put("error", lastError);
                }
                notifyListeners("wakeWordStatus", payload);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        JarvisBackgroundService.setWakeEventListener(null);
        stopWavCaptureInternal();
        mainHandler.post(this::destroyCommandRecognizer);
        super.handleOnDestroy();
    }

    @PluginMethod
    public void isSupported(PluginCall call) {
        Context context = getContext();
        boolean available = context != null && SpeechRecognizer.isRecognitionAvailable(context);
        boolean hasPermission = context != null &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;

        JSObject res = new JSObject();
        res.put("supported", available);
        res.put("hasPermission", hasPermission);
        res.put("serviceListening", JarvisBackgroundService.isWakeListeningNow());
        call.resolve(res);
    }

    @PluginMethod
    public void startWakeWord(PluginCall call) {
        String phrase = call.getString("phrase", "Hey Jarvis");
        String reqLang = call.getString("lang", "en-IN");

        Context context = getContext();
        if (context == null || !SpeechRecognizer.isRecognitionAvailable(context)) {
            JSObject res = new JSObject();
            res.put("started", false);
            res.put("reason", "Android SpeechRecognizer is not available on this device.");
            call.resolve(res);
            return;
        }

        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            JSObject res = new JSObject();
            res.put("started", false);
            res.put("reason", "Microphone permission required for Hey Jarvis wake word.");
            call.resolve(res);
            return;
        }

        this.lang = (reqLang != null && !reqLang.trim().isEmpty()) ? reqLang.trim() : "en-IN";
        this.wakeRequested = true;

        JarvisBackgroundService.startOrResumeServiceWake(
            context,
            phrase != null ? phrase : "Hey Jarvis",
            this.lang
        );

        JSObject res = new JSObject();
        res.put("started", true);
        call.resolve(res);
    }

    @PluginMethod
    public void updatePhrase(PluginCall call) {
        String phrase = call.getString("phrase", "Hey Jarvis");
        Context context = getContext();
        if (context != null) {
            JarvisBackgroundService.updateServiceWakePhrase(
                context,
                phrase != null ? phrase : "Hey Jarvis"
            );
        }
        JSObject res = new JSObject();
        res.put("phrase", phrase);
        call.resolve(res);
    }

    @PluginMethod
    public void pauseWakeWord(PluginCall call) {
        Context context = getContext();
        if (context != null) {
            JarvisBackgroundService.pauseServiceWake(context);
        }
        call.resolve();
    }

    @PluginMethod
    public void resumeWakeWord(PluginCall call) {
        Context context = getContext();
        if (context != null && wakeRequested && !capturingCommand) {
            JarvisBackgroundService.resumeServiceWake(context);
        }
        call.resolve();
    }

    @PluginMethod
    public void stopWakeWord(PluginCall call) {
        this.wakeRequested = false;
        Context context = getContext();
        if (context != null) {
            JarvisBackgroundService.stopServiceWake(context);
        }
        call.resolve();
    }

    @PluginMethod
    public void captureCommand(PluginCall call) {
        String reqLang = call.getString("lang", this.lang);
        Context context = getContext();
        if (context == null || !SpeechRecognizer.isRecognitionAvailable(context)) {
            call.reject("Speech recognition unavailable on this device.");
            return;
        }
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            call.reject("Microphone permission denied.");
            return;
        }

        final String listenLang = (reqLang != null && !reqLang.trim().isEmpty()) ? reqLang.trim() : "en-IN";
        JarvisBackgroundService.pauseServiceWake(context);

        mainHandler.post(() -> {
            destroyCommandRecognizer();
            capturingCommand = true;
            startCommandCaptureInternal(listenLang);
            JSObject res = new JSObject();
            res.put("listening", true);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void stopCommandCapture(PluginCall call) {
        stopWavCaptureInternal();
        mainHandler.post(() -> {
            capturingCommand = false;
            destroyCommandRecognizer();
            Context context = getContext();
            if (context != null && wakeRequested) {
                JarvisBackgroundService.resumeServiceWake(context);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void captureWavTurn(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Missing Android context.");
            return;
        }
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            call.reject("Microphone permission denied.");
            return;
        }

        int maxDurationMs = Math.max(2000, Math.min(10000, call.getInt("maxDurationMs", 6000)));
        int silenceStopMs = Math.max(600, Math.min(2500, call.getInt("silenceStopMs", 1100)));
        boolean resumeWake = Boolean.TRUE.equals(call.getBoolean("resumeWake", false));

        JarvisBackgroundService.pauseServiceWake(context);
        stopWavCaptureInternal();

        mainHandler.post(() -> {
            destroyCommandRecognizer();
            capturingCommand = true;
            startNativeWavCapture(context.getApplicationContext(), maxDurationMs, silenceStopMs, resumeWake);
            JSObject res = new JSObject();
            res.put("listening", true);
            call.resolve(res);
        });
    }

    private void stopWavCaptureInternal() {
        wavCaptureCancelled.set(true);
        Thread t = wavCaptureThread;
        wavCaptureThread = null;
        if (t != null) {
            t.interrupt();
        }
    }

    private void startNativeWavCapture(Context appContext, int maxDurationMs, int silenceStopMs, boolean resumeWake) {
        wavCaptureCancelled.set(false);
        Thread thread = new Thread(() -> {
            final int sampleRate = 16000;
            final int minBuf = AudioRecord.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            );
            final int bufferBytes = Math.max(minBuf, 4096);
            AudioRecord recorder = null;
            try {
                try {
                    recorder = new AudioRecord(
                        MediaRecorder.AudioSource.VOICE_RECOGNITION,
                        sampleRate,
                        AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT,
                        bufferBytes
                    );
                } catch (Exception ignored) {
                    recorder = null;
                }
                if (recorder == null || recorder.getState() != AudioRecord.STATE_INITIALIZED) {
                    if (recorder != null) {
                        try {
                            recorder.release();
                        } catch (Exception ignored) {}
                    }
                    recorder = new AudioRecord(
                        MediaRecorder.AudioSource.MIC,
                        sampleRate,
                        AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT,
                        bufferBytes
                    );
                }

                if (recorder.getState() != AudioRecord.STATE_INITIALIZED) {
                    mainHandler.post(() -> {
                        capturingCommand = false;
                        JSObject ev = new JSObject();
                        ev.put("error", "Microphone hardware unavailable.");
                        notifyListeners("commandError", ev);
                        if (resumeWake && wakeRequested) {
                            JarvisBackgroundService.resumeServiceWake(appContext);
                        }
                    });
                    return;
                }

                recorder.startRecording();
                short[] readBuf = new short[1024]; // ~64ms chunks at 16kHz
                ByteArrayOutputStream preRoll = new ByteArrayOutputStream();
                ByteArrayOutputStream speechPcm = new ByteArrayOutputStream();
                final int maxPreRollBytes = (sampleRate / 2) * 2; // 500ms * 2 bytes/sample

                boolean speechStarted = false;
                long startedAt = System.currentTimeMillis();
                long speechStartAt = 0L;
                long lastLoudAt = 0L;
                double maxRms = 0.0;
                double noiseFloorSum = 0.0;
                int noiseFloorChunks = 0;

                while (!wavCaptureCancelled.get()) {
                    int readCount = recorder.read(readBuf, 0, readBuf.length);
                    if (readCount <= 0) {
                        if (System.currentTimeMillis() - startedAt > maxDurationMs) break;
                        continue;
                    }

                    double sumSq = 0.0;
                    byte[] chunkBytes = new byte[readCount * 2];
                    for (int i = 0; i < readCount; i++) {
                        short s = readBuf[i];
                        double norm = s / 32768.0;
                        sumSq += norm * norm;
                        chunkBytes[i * 2] = (byte) (s & 0xff);
                        chunkBytes[i * 2 + 1] = (byte) ((s >> 8) & 0xff);
                    }
                    double rms = Math.sqrt(sumSq / readCount);
                    if (rms > maxRms) maxRms = rms;
                    final float uiLevel = (float) Math.min(1.0, rms * 6.0);
                    mainHandler.post(() -> {
                        JSObject vol = new JSObject();
                        vol.put("level", uiLevel);
                        notifyListeners("commandVolume", vol);
                    });

                    long now = System.currentTimeMillis();
                    if (!speechStarted) {
                        if (now - startedAt < 200L) {
                            noiseFloorSum += rms;
                            noiseFloorChunks++;
                        }
                        double avgNoise = noiseFloorChunks > 0 ? (noiseFloorSum / noiseFloorChunks) : 0.004;
                        double onsetThreshold = Math.min(0.032, Math.max(0.011, avgNoise * 2.4));

                        preRoll.write(chunkBytes, 0, chunkBytes.length);
                        if (preRoll.size() > maxPreRollBytes) {
                            byte[] allPre = preRoll.toByteArray();
                            int keepStart = allPre.length - maxPreRollBytes;
                            preRoll.reset();
                            preRoll.write(allPre, keepStart, maxPreRollBytes);
                        }
                        if (rms >= onsetThreshold) {
                            speechStarted = true;
                            speechStartAt = now;
                            lastLoudAt = now;
                            byte[] pre = preRoll.toByteArray();
                            if (pre.length > 0) {
                                speechPcm.write(pre, 0, pre.length);
                            }
                            speechPcm.write(chunkBytes, 0, chunkBytes.length);
                        } else if (now - startedAt >= Math.min(4500, maxDurationMs)) {
                            break;
                        }
                    } else {
                        speechPcm.write(chunkBytes, 0, chunkBytes.length);
                        if (rms >= 0.010) {
                            lastLoudAt = now;
                        }
                        long speechElapsed = now - speechStartAt;
                        long silenceElapsed = now - lastLoudAt;
                        if (speechElapsed >= 550 && silenceElapsed >= silenceStopMs) {
                            break;
                        }
                        if (now - startedAt >= maxDurationMs) {
                            break;
                        }
                    }
                }

                try {
                    recorder.stop();
                } catch (Exception ignored) {}

                if (wavCaptureCancelled.get()) {
                    return;
                }

                byte[] pcmData = speechPcm.toByteArray();
                if (!speechStarted || pcmData.length < 9600 || maxRms < 0.010) {
                    mainHandler.post(() -> {
                        capturingCommand = false;
                        JSObject ev = new JSObject();
                        ev.put("error", "Koi saaf awaaz sunai nahi di — fir se bolein.");
                        notifyListeners("commandError", ev);
                        if (resumeWake && wakeRequested) {
                            JarvisBackgroundService.resumeServiceWake(appContext);
                        }
                    });
                    return;
                }

                byte[] normalizedPcm = normalizePcm16Gain(pcmData);
                byte[] wavBytes = buildWavBytes(normalizedPcm, sampleRate);
                String wavBase64 = Base64.encodeToString(wavBytes, Base64.NO_WRAP);
                double durationSec = Math.round(((normalizedPcm.length / 2.0) / sampleRate) * 10.0) / 10.0;

                mainHandler.post(() -> {
                    capturingCommand = false;
                    JSObject ev = new JSObject();
                    ev.put("audioBase64", wavBase64);
                    ev.put("mimeType", "audio/wav");
                    ev.put("durationSec", durationSec);
                    notifyListeners("commandAudio", ev);
                    if (resumeWake && wakeRequested) {
                        JarvisBackgroundService.resumeServiceWake(appContext);
                    }
                });
            } catch (Exception e) {
                if (!wavCaptureCancelled.get()) {
                    mainHandler.post(() -> {
                        capturingCommand = false;
                        JSObject ev = new JSObject();
                        ev.put("error", e.getMessage() != null ? e.getMessage() : "Audio capture failed.");
                        notifyListeners("commandError", ev);
                        if (resumeWake && wakeRequested) {
                            JarvisBackgroundService.resumeServiceWake(appContext);
                        }
                    });
                }
            } finally {
                if (recorder != null) {
                    try {
                        recorder.release();
                    } catch (Exception ignored) {}
                }
                if (wavCaptureThread == Thread.currentThread()) {
                    wavCaptureThread = null;
                }
            }
        }, "JarvisWavTurnThread");
        wavCaptureThread = thread;
        thread.start();
    }

    private static byte[] normalizePcm16Gain(byte[] pcmData) {
        int sampleCount = pcmData.length / 2;
        if (sampleCount < 100) return pcmData;
        double sumSq = 0.0;
        double peak = 0.0;
        for (int i = 0; i < sampleCount; i++) {
            int lo = pcmData[i * 2] & 0xff;
            int hi = pcmData[i * 2 + 1];
            short s = (short) ((hi << 8) | lo);
            double norm = s / 32768.0;
            sumSq += norm * norm;
            double abs = Math.abs(norm);
            if (abs > peak) peak = abs;
        }
        double rms = Math.sqrt(sumSq / sampleCount);
        if (rms < 0.004 || peak < 0.01) return pcmData;
        double desiredGain = rms < 0.11 ? (0.11 / rms) : 1.0;
        double safeMaxGain = 0.92 / peak;
        double gain = Math.min(5.0, Math.min(desiredGain, safeMaxGain));
        if (gain <= 1.08) return pcmData;

        byte[] out = new byte[pcmData.length];
        for (int i = 0; i < sampleCount; i++) {
            int lo = pcmData[i * 2] & 0xff;
            int hi = pcmData[i * 2 + 1];
            short s = (short) ((hi << 8) | lo);
            int scaled = (int) Math.round(s * gain);
            if (scaled > 32100) scaled = 32100;
            if (scaled < -32100) scaled = -32100;
            out[i * 2] = (byte) (scaled & 0xff);
            out[i * 2 + 1] = (byte) ((scaled >> 8) & 0xff);
        }
        return out;
    }

    private static byte[] buildWavBytes(byte[] pcmData, int sampleRate) {
        int dataLen = pcmData.length;
        int totalLen = 36 + dataLen;
        int byteRate = sampleRate * 2;
        byte[] out = new byte[44 + dataLen];
        out[0] = 'R'; out[1] = 'I'; out[2] = 'F'; out[3] = 'F';
        out[4] = (byte) (totalLen & 0xff);
        out[5] = (byte) ((totalLen >> 8) & 0xff);
        out[6] = (byte) ((totalLen >> 16) & 0xff);
        out[7] = (byte) ((totalLen >> 24) & 0xff);
        out[8] = 'W'; out[9] = 'A'; out[10] = 'V'; out[11] = 'E';
        out[12] = 'f'; out[13] = 'm'; out[14] = 't'; out[15] = ' ';
        out[16] = 16; out[17] = 0; out[18] = 0; out[19] = 0;
        out[20] = 1; out[21] = 0;
        out[22] = 1; out[23] = 0;
        out[24] = (byte) (sampleRate & 0xff);
        out[25] = (byte) ((sampleRate >> 8) & 0xff);
        out[26] = (byte) ((sampleRate >> 16) & 0xff);
        out[27] = (byte) ((sampleRate >> 24) & 0xff);
        out[28] = (byte) (byteRate & 0xff);
        out[29] = (byte) ((byteRate >> 8) & 0xff);
        out[30] = (byte) ((byteRate >> 16) & 0xff);
        out[31] = (byte) ((byteRate >> 24) & 0xff);
        out[32] = 2; out[33] = 0;
        out[34] = 16; out[35] = 0;
        out[36] = 'd'; out[37] = 'a'; out[38] = 't'; out[39] = 'a';
        out[40] = (byte) (dataLen & 0xff);
        out[41] = (byte) ((dataLen >> 8) & 0xff);
        out[42] = (byte) ((dataLen >> 16) & 0xff);
        out[43] = (byte) ((dataLen >> 24) & 0xff);
        System.arraycopy(pcmData, 0, out, 44, dataLen);
        return out;
    }

    private void destroyCommandRecognizer() {
        if (commandRecognizer != null) {
            try {
                commandRecognizer.cancel();
            } catch (Exception ignored) {
                // Ignore
            }
            try {
                commandRecognizer.destroy();
            } catch (Exception ignored) {
                // Ignore
            }
            commandRecognizer = null;
        }
    }

    private void startCommandCaptureInternal(String targetLang) {
        Context context = getContext();
        if (context == null) {
            capturingCommand = false;
            return;
        }

        try {
            commandRecognizer = SpeechRecognizer.createSpeechRecognizer(context);
            commandRecognizer.setRecognitionListener(new RecognitionListener() {
                @Override
                public void onReadyForSpeech(Bundle params) {
                    JSObject ev = new JSObject();
                    ev.put("ready", true);
                    notifyListeners("commandReady", ev);
                }

                @Override
                public void onBeginningOfSpeech() {}

                @Override
                public void onRmsChanged(float rmsdB) {
                    float normalized = Math.max(0f, Math.min(1f, (rmsdB + 2f) / 12f));
                    JSObject ev = new JSObject();
                    ev.put("level", normalized);
                    notifyListeners("commandVolume", ev);
                }

                @Override
                public void onBufferReceived(byte[] buffer) {}

                @Override
                public void onEndOfSpeech() {}

                @Override
                public void onError(int error) {
                    capturingCommand = false;
                    destroyCommandRecognizer();
                    JSObject ev = new JSObject();
                    ev.put("error", mapErrorCode(error));
                    ev.put("code", error);
                    notifyListeners("commandError", ev);
                    if (wakeRequested) {
                        JarvisBackgroundService.resumeServiceWake(context);
                    }
                }

                @Override
                public void onResults(Bundle results) {
                    capturingCommand = false;
                    String text = extractFirstResult(results);
                    destroyCommandRecognizer();
                    JSObject ev = new JSObject();
                    ev.put("text", text);
                    notifyListeners("commandFinal", ev);
                    if (wakeRequested) {
                        JarvisBackgroundService.resumeServiceWake(context);
                    }
                }

                @Override
                public void onPartialResults(Bundle partialResults) {
                    String text = extractFirstResult(partialResults);
                    if (!text.isEmpty()) {
                        JSObject ev = new JSObject();
                        ev.put("text", text);
                        notifyListeners("commandPartial", ev);
                    }
                }

                @Override
                public void onEvent(int eventType, Bundle params) {}
            });

            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, targetLang);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, targetLang);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
            intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.getPackageName());
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2200L);
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L);

            commandRecognizer.startListening(intent);
        } catch (Exception e) {
            capturingCommand = false;
            JSObject ev = new JSObject();
            ev.put("error", e.getMessage());
            notifyListeners("commandError", ev);
        }
    }

    private String extractFirstResult(Bundle bundle) {
        if (bundle == null) return "";
        ArrayList<String> matches = bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (matches == null || matches.isEmpty()) return "";
        String first = matches.get(0);
        return first != null ? first.trim() : "";
    }

    private static String mapErrorCode(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_AUDIO:
                return "Audio recording error";
            case SpeechRecognizer.ERROR_CLIENT:
                return "Speech client error";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "Microphone permission missing";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                return "Network error during speech recognition";
            case SpeechRecognizer.ERROR_NO_MATCH:
                return "Koi awaaz samajh nahi aayi";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                return "Speech recognizer busy";
            case SpeechRecognizer.ERROR_SERVER:
                return "Speech server unavailable";
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "No speech detected";
            default:
                return "Speech recognition cancelled";
        }
    }
}
