package com.naufal.financialapp;

import android.Manifest;
import android.app.Activity;
import android.net.Uri;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.*;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;

@CapacitorPlugin(name="QuickEntry", permissions={
    @Permission(alias="mic", strings={Manifest.permission.RECORD_AUDIO})
})
public class QuickEntryPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private String pending;
    private SpeechRecognizer recognizer;
    private PluginCall listening;
    private String partial;
    private final Runnable timeout = () -> finish(partial, "SILENCE");

    @Override public void load() { receive(getActivity().getIntent()); }
    @Override protected void handleOnNewIntent(Intent intent) { receive(intent); }

    private synchronized void receive(Intent intent) {
        String action = intent.getAction();
        if (action == null || !action.matches("kantong[.](expense|income|scan)")) return;
        pending = action.substring(8);
        intent.setAction(Intent.ACTION_MAIN);
        notifyListeners("shortcut", new JSObject());
    }

    @PluginMethod public synchronized void take(PluginCall call) {
        JSObject result = new JSObject();
        if (pending != null) result.put("action",pending);
        pending = null;
        call.resolve(result);
    }

    @PluginMethod public void widget(PluginCall call) {
        QuickWidget.update(getContext(),call.getString("date"),call.getString("total"),call.getBoolean("english",false));
        call.resolve();
    }

    private Intent speechIntent() {
        return new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "id-ID")
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
    }

    @PluginMethod public void listen(PluginCall call) {
        main.post(() -> {
            if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {
                call.reject("No local recognizer", "LOCAL_UNAVAILABLE");
            } else if (getPermissionState("mic") != PermissionState.GRANTED) {
                requestPermissionForAlias("mic", call, "microphone");
            } else microphone(call);
        });
    }

    @PermissionCallback private void microphone(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            call.reject("Microphone permission required", "DENIED");
            return;
        }
        if (listening != null || Build.VERSION.SDK_INT < 31) {
            call.reject("Recognizer busy", "BUSY");
            return;
        }
        listening = call;
        partial = null;
        try {
            recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(new RecognitionListener() {
                public void onReadyForSpeech(Bundle b) {
                    if (listening == call) notifyListeners("ready", new JSObject());
                }
                public void onBeginningOfSpeech() {}
                public void onRmsChanged(float f) {}
                public void onBufferReceived(byte[] b) {}
                public void onEndOfSpeech() {}
                public void onPartialResults(Bundle b) {
                    String text = first(b);
                    if (listening == call && text != null) partial = text;
                }
                public void onEvent(int i, Bundle b) {}
                public void onError(int code) {
                    if (listening != call) return;
                    switch (code) {
                        case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: finish(null, "DENIED"); break;
                        case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:
                        case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE: finish(null, "LANGUAGE"); break;
                        case SpeechRecognizer.ERROR_AUDIO:
                        case SpeechRecognizer.ERROR_RECOGNIZER_BUSY: finish(null, "BUSY"); break;
                        case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                        case SpeechRecognizer.ERROR_NO_MATCH: finish(partial, "SILENCE"); break;
                        default: finish(null, "LOCAL_UNAVAILABLE");
                    }
                }
                public void onResults(Bundle b) {
                    if (listening != call) return;
                    String result = first(b);
                    finish(result == null ? partial : result, "SILENCE");
                }
            });
            main.postDelayed(timeout, 30000);
            recognizer.startListening(speechIntent()
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true));
        } catch (RuntimeException ex) { finish(null, "LOCAL_UNAVAILABLE"); }
    }

    private static String first(Bundle bundle) {
        var texts = bundle == null ? null : bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return texts == null || texts.isEmpty() || texts.get(0).trim().isEmpty() ? null : texts.get(0);
    }

    private void finish(String text, String error) {
        main.removeCallbacks(timeout);
        PluginCall call = listening;
        listening = null;
        partial = null;
        if (recognizer != null) { recognizer.destroy(); recognizer = null; }
        if (call == null) return;
        if (text != null) call.resolve(new JSObject().put("text", text));
        else if (error == null) call.resolve(new JSObject());
        else call.reject("Speech recognition failed", error);
    }

    @PluginMethod public void stop(PluginCall call) {
        main.post(() -> {
            if (call.getBoolean("cancel", true)) finish(null, null);
            else if (recognizer != null) {
                main.removeCallbacks(timeout);
                main.postDelayed(timeout, 4000);
                recognizer.stopListening();
            }
            call.resolve();
        });
    }

    // Only invoked after the user chooses the separate system dictation option.
    @PluginMethod public void systemVoice(PluginCall call) {
        main.post(() -> {
            try {
                startActivityForResult(call, speechIntent(), "onSystemVoice");
            } catch (RuntimeException e) {
                call.reject("No dictation app", "SYSTEM_UNAVAILABLE");
            }
        });
    }

    @ActivityCallback private void onSystemVoice(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.resolve(new JSObject());
            return;
        }
        var texts = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (texts == null || texts.isEmpty() || texts.get(0).trim().isEmpty()) call.reject("No speech", "SILENCE");
        else call.resolve(new JSObject().put("text", texts.get(0)));
    }

    @PluginMethod public void microphoneSettings(PluginCall call) {
        main.post(() -> {
            try {
                getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", getContext().getPackageName(), null)));
                call.resolve();
            } catch (RuntimeException e) { call.reject("Settings unavailable"); }
        });
    }

    @Override protected void handleOnPause() { finish(null, null); }
    @Override protected void handleOnDestroy() { finish(null, null); }
}
