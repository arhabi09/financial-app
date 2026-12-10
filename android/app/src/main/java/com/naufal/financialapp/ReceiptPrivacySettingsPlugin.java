package com.naufal.financialapp;

import android.util.AtomicFile;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

@CapacitorPlugin(name = "ReceiptPrivacySettings")
public class ReceiptPrivacySettingsPlugin extends Plugin {
    private static final int MAX_WORDS_LENGTH = 2000;

    @PluginMethod
    public void read(PluginCall call) {
        AtomicFile file = fileFor(call);
        if (file == null) return;

        try {
            JSObject response = new JSObject();
            response.put("value", file.getBaseFile().exists() ? new String(file.readFully(), StandardCharsets.UTF_8) : "");
            call.resolve(response);
        } catch (IOException error) {
            call.reject("Could not read the on-device private words.");
        }
    }

    @PluginMethod
    public void save(PluginCall call) {
        AtomicFile file = fileFor(call);
        if (file == null) return;

        String value = call.getString("value");
        if (value == null || value.length() > MAX_WORDS_LENGTH) {
            call.reject("Invalid private words.");
            return;
        }
        FileOutputStream stream = null;
        try {
            stream = file.startWrite();
            stream.write(value.getBytes(StandardCharsets.UTF_8));
            file.finishWrite(stream);
            call.resolve();
        } catch (IOException error) {
            if (stream != null) file.failWrite(stream);
            call.reject("Could not save the on-device private words.");
        }
    }

    private AtomicFile fileFor(PluginCall call) {
        String uid = call.getString("uid");
        if (uid == null || uid.isEmpty() || uid.length() > 128) {
            call.reject("An account is required.");
            return null;
        }
        UUID key = UUID.nameUUIDFromBytes(uid.getBytes(StandardCharsets.UTF_8));
        return new AtomicFile(new File(getContext().getNoBackupFilesDir(), "receipt-private-words-" + key));
    }
}
