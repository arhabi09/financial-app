package com.naufal.financialapp;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AndroidGoogleAuthPlugin.class);
        registerPlugin(ReceiptScannerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
