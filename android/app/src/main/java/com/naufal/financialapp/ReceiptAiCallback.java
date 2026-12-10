package com.naufal.financialapp;

/** Receives one terminal result on the main thread. */
interface ReceiptAiCallback {
    void complete(String json, String errorCode);
}
