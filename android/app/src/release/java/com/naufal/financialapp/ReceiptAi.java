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

/** Only receives an approved recording or the exact redacted JPEG from the preview. */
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
        return request(jpeg, fields, token, callback);
    }

    static Runnable transcribe(byte[] wav, String token, ReceiptAiCallback callback) {
        return request(wav, null, token, callback);
    }

    private static Runnable request(byte[] bytes, Set<String> fields, String token, ReceiptAiCallback callback) {
        Pending pending = new Pending(callback);
        IO.execute(() -> pending.post(bytes, fields, token));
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

        void post(byte[] bytes, Set<String> fields, String token) {
            if (token == null || token.isEmpty()) {
                finish(null, "AI_AUTH");
                return;
            }
            boolean voice = fields == null;
            try {
                URL url = new URL(BuildConfig.AI_ORIGIN + (voice ? "/voice" : "/receipt"));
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
                http.setRequestProperty("Content-Type", voice ? "audio/wav" : "image/jpeg");
                if (!voice) http.setRequestProperty("X-Fields", String.join(",", fields));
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
