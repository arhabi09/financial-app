package com.naufal.financialapp;

import android.content.Context;
import java.util.Set;

final class ReceiptAi {
    private ReceiptAi() {}

    static void initialize(Context context) {}

    static boolean isAvailable() {
        return false;
    }

    static Runnable analyze(byte[] jpeg, Set<String> fields, String idToken, ReceiptAiCallback callback) {
        throw new IllegalStateException("Receipt AI is unavailable in this build.");
    }
}
