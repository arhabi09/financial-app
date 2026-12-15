package com.naufal.financialapp;

import android.Manifest;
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
    private final Runnable timeout = () -> finish(null, false);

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

    @PluginMethod public void listen(PluginCall call) {
        if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {
            call.reject("Unavailable");
        } else if (getPermissionState("mic") != PermissionState.GRANTED) {
            requestPermissionForAlias("mic",call,"microphone");
        } else microphone(call);
    }

    @PermissionCallback private void microphone(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) { call.reject("Denied"); return; }
        main.post(() -> {
            if (listening != null || Build.VERSION.SDK_INT < 31) { call.reject("Unavailable"); return; }
            listening = call;
            try {
                recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
                recognizer.setRecognitionListener(new RecognitionListener() {
                    public void onReadyForSpeech(Bundle b) {}
                    public void onBeginningOfSpeech() {}
                    public void onRmsChanged(float f) {}
                    public void onBufferReceived(byte[] b) {}
                    public void onEndOfSpeech() {}
                    public void onPartialResults(Bundle b) {}
                    public void onEvent(int i, Bundle b) {}
                    public void onError(int code) { if (listening == call) finish(null,false); }
                    public void onResults(Bundle b) {
                        var texts = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (listening == call) finish(texts == null || texts.isEmpty() ? null : texts.get(0),false);
                    }
                });
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE,"id-ID")
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true);
                main.postDelayed(timeout,30000);
                recognizer.startListening(intent);
            } catch (RuntimeException ex) { finish(null,false); }
        });
    }

    private void finish(String text, boolean cancelled) {
        main.removeCallbacks(timeout);
        PluginCall call = listening;
        listening = null;
        if (recognizer != null) { recognizer.destroy(); recognizer = null; }
        if (call == null) return;
        if (cancelled) call.resolve(new JSObject());
        else if (text == null || text.trim().isEmpty()) call.reject("Unavailable");
        else call.resolve(new JSObject().put("text",text));
    }

    @PluginMethod public void stop(PluginCall call) {
        main.post(() -> {
            if (call.getBoolean("cancel",true)) finish(null,true);
            else if (recognizer != null) recognizer.stopListening();
            call.resolve();
        });
    }
    @Override protected void handleOnPause() { finish(null,true); }
    @Override protected void handleOnDestroy() { finish(null,true); }
}
