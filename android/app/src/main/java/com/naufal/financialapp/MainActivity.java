package com.naufal.financialapp;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        ReceiptAi.initialize(this);
        registerPlugin(AndroidGoogleAuthPlugin.class);
        registerPlugin(ReceiptScannerPlugin.class);
        registerPlugin(ReceiptPrivacySettingsPlugin.class);
        registerPlugin(QuickEntryPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
