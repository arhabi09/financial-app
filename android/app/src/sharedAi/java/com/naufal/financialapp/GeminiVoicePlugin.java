package com.naufal.financialapp;

import android.Manifest;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name="GeminiVoice", permissions={
    @Permission(alias="mic", strings={Manifest.permission.RECORD_AUDIO})
})
public final class GeminiVoicePlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Session session;
    private boolean destroyed;

    private static final class Session {
        final String id;
        volatile boolean stop;
        PluginCall call;
        byte[] wav;
        Runnable cancelRequest;

        Session(String id, PluginCall call) { this.id = id; this.call = call; }
    }

    private boolean matches(PluginCall call) {
        return session != null && session.id.equals(call.getString("id"));
    }

    @PluginMethod public void record(PluginCall call) {
        main.post(() -> {
            String id = call.getString("id");
            if (destroyed || session != null || id == null || id.isEmpty()) {
                call.reject("Recorder unavailable", "BUSY");
                return;
            }
            session = new Session(id, call);
            if (getPermissionState("mic") == PermissionState.GRANTED) microphone(call);
            else requestPermissionForAlias("mic", call, "microphone");
        });
    }

    @PermissionCallback private void microphone(PluginCall call) {
        if (session == null || session.call != call) return;
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            discard("DENIED");
            return;
        }
        Session current = session;
        worker.execute(() -> capture(current));
        main.postDelayed(() -> {
            if (session == current && current.call == call) discard("SILENCE");
        }, 25000);
    }

    private void capture(Session current) {
        VoiceClip clip = new VoiceClip();
        AudioRecord recorder = null;
        try {
            if (current.stop) return;
            int channel = AudioFormat.CHANNEL_IN_MONO;
            int format = AudioFormat.ENCODING_PCM_16BIT;
            int min = AudioRecord.getMinBufferSize(VoiceClip.RATE, channel, format);
            recorder = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, VoiceClip.RATE,
                channel, format, Math.max(min, 8192));
            recorder.startRecording();
            if (recorder.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) throw new IllegalStateException();
            short[] chunk = new short[1600];
            while (!current.stop && !clip.finished() && clip.samples() < VoiceClip.MAX_SAMPLES) {
                int count = recorder.read(chunk, 0, chunk.length);
                if (count <= 0) throw new IllegalStateException();
                double level = clip.append(chunk, count);
                int elapsed = clip.samples() / VoiceClip.RATE;
                main.post(() -> {
                    if (session == current && !current.stop) {
                        JSObject event = new JSObject();
                        event.put("id", current.id);
                        event.put("level", level);
                        event.put("elapsed", elapsed);
                        notifyListeners("level", event);
                    }
                });
            }
            byte[] wav = clip.wav();
            main.post(() -> {
                if (session != current) {
                    if (wav != null) Arrays.fill(wav, (byte)0);
                } else if (wav == null) discard("SILENCE");
                else {
                    current.wav = wav;
                    current.call.resolve();
                    current.call = null;
                    main.postDelayed(() -> {
                        if (session == current && current.wav != null) discard("EXPIRED");
                    }, 60000);
                }
            });
        } catch (RuntimeException error) {
            main.post(() -> { if (session == current) discard("BUSY"); });
        } finally {
            if (recorder != null) recorder.release();
            clip.clear();
        }
    }

    @PluginMethod public void finishRecording(PluginCall call) {
        main.post(() -> {
            if (matches(call)) session.stop = true;
            call.resolve();
        });
    }

    @PluginMethod public void parseText(PluginCall call) {
        String text = call.getString("text");
        if (text == null || text.trim().isEmpty() || text.length() > 500) {
            call.reject("Invalid text", "AI_FAILED");
            return;
        }
        main.post(() -> ReceiptAi.parseText(text, call.getString("idToken"), (json, error) -> {
            if (error != null) call.reject("Recognition failed", error);
            else call.resolve(new JSObject().put("json", json));
        }));
    }

    // Never accept audio or file paths from the WebView.
    @PluginMethod public void send(PluginCall call) {
        main.post(() -> {
            if (!matches(call) || session.wav == null) {
                call.reject("Record again", "EXPIRED");
                return;
            }
            Session current = session;
            current.call = call;
            byte[] approved = current.wav;
            current.wav = null;
            current.cancelRequest = ReceiptAi.transcribe(approved, call.getString("idToken"), (json, error) -> {
                if (session != current) return;
                session = null;
                current.call = null;
                current.cancelRequest = null;
                if (error != null) call.reject("Recognition failed", error);
                else call.resolve(new JSObject().put("json", json));
            });
            main.postDelayed(() -> { if (session == current) discard("AI_UNAVAILABLE"); }, 40000);
        });
    }

    @PluginMethod public void cancel(PluginCall call) {
        main.post(() -> {
            if (matches(call)) discard("CANCELLED");
            call.resolve();
        });
    }

    private void discard(String error) {
        Session current = session;
        if (current == null) return;
        session = null;
        current.stop = true;
        if (current.wav != null) Arrays.fill(current.wav, (byte)0);
        if (current.cancelRequest != null) current.cancelRequest.run();
        if (current.call != null) current.call.reject("Voice session closed", error);
    }

    @Override protected void handleOnStop() { discard("CANCELLED"); }
    @Override protected void handleOnDestroy() {
        destroyed = true;
        discard("CANCELLED");
        worker.shutdownNow();
        main.removeCallbacksAndMessages(null);
    }
}
