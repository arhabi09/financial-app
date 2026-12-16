package com.naufal.financialapp;

import android.os.Handler;
import android.os.Looper;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;

/** Accepts bounded transaction text, recorded audio or the redacted JPEG. */
final class ReceiptAi {
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final ExecutorService IO = Executors.newFixedThreadPool(2);

    static boolean isAvailable() {
        return !BuildConfig.AI_ORIGIN.isEmpty();
    }

    static void initialize(MainActivity activity) {
        if (isAvailable()) activity.registerPlugin(GeminiVoicePlugin.class);
    }

    static Runnable analyze(byte[] jpeg, Set<String> fields, String token, ReceiptAiCallback callback) {
        return request("/receipt", "image/jpeg", jpeg, fields, token, callback);
    }

    static Runnable transcribe(byte[] wav, String token, ReceiptAiCallback callback) {
        return request("/voice", "audio/wav", wav, null, token, callback);
    }

    static void parseText(String text, String token, ReceiptAiCallback callback) {
        request("/text", "text/plain", text.getBytes(StandardCharsets.UTF_8), null, token, callback);
    }

    private static Runnable request(String path, String mime, byte[] bytes, Set<String> fields, String token, ReceiptAiCallback callback) {
        Pending pending = new Pending(callback);
        IO.execute(() -> pending.post(path, mime, bytes, fields, token));
        return pending::cancel;
    }

    private static final class Pending {
        private volatile HttpsURLConnection connection;
        private volatile boolean cancelled;
        private final ReceiptAiCallback callback;

        Pending(ReceiptAiCallback callback) { this.callback = callback; }

        void cancel() {
            if (cancelled) return;
            cancelled = true;
            callback.complete(null, "AI_UNAVAILABLE");
            HttpsURLConnection active = connection;
            if (active != null) new Thread(active::disconnect).start();
        }

        void finish(String json, String error) {
            MAIN.post(() -> {
                if (!cancelled) callback.complete(json, error);
            });
        }

        void post(String path, String mime, byte[] bytes, Set<String> fields, String token) {
            if (token == null || token.isEmpty()) {
                finish(null, "AI_AUTH");
                return;
            }
            try {
                URL url = new URL(BuildConfig.AI_ORIGIN + path);
                HttpsURLConnection http = (HttpsURLConnection) url.openConnection();
                connection = http;
                if (cancelled) return;
                http.setInstanceFollowRedirects(false);
                http.setUseCaches(false);
                http.setConnectTimeout(6000);
                http.setReadTimeout(30000);
                http.setRequestMethod("POST");
                http.setDoOutput(true);
                http.setFixedLengthStreamingMode(bytes.length);
                http.setRequestProperty("Authorization", "Bearer " + token);
                http.setRequestProperty("Content-Type", mime);
                if (fields != null) http.setRequestProperty("X-Fields", String.join(",", fields));
                try (OutputStream out = http.getOutputStream()) {
                    if (cancelled) return;
                    out.write(bytes);
                }
                int status = http.getResponseCode();
                if (status != 200) {
                    finish(null, switch (status) {
                        case 401, 403 -> "AI_AUTH";
                        case 429 -> "AI_QUOTA";
                        default -> "AI_UNAVAILABLE";
                    });
                    return;
                }
                try (InputStream in = http.getInputStream()) {
                    ByteArrayOutputStream result = new ByteArrayOutputStream();
                    byte[] buffer = new byte[4096];
                    int count;
                    while ((count = in.read(buffer)) != -1) {
                        if (result.size() + count > 65536) {
                            finish(null, "AI_FAILED");
                            return;
                        }
                        result.write(buffer, 0, count);
                    }
                    finish(new String(result.toByteArray(), StandardCharsets.UTF_8), null);
                }
            } catch (Exception e) {
                finish(null, "AI_UNAVAILABLE");
            } finally {
                if (connection != null) connection.disconnect();
                connection = null;
            }
        }
    }
}
