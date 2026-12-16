package com.naufal.financialapp;

import java.util.UUID;

/** Binds a single redacted JPEG to its current scan. All state changes happen on the main thread. */
final class ReceiptPreviewConsent {
    private long version;
    private boolean closed;
    private String previewId;
    private byte[] jpeg;
    private Object activeRequest;
    private Runnable cancelRequest;

    long beginRedaction() {
        clearPreview();
        return ++version;
    }

    String publish(long renderedVersion, byte[] encoded, boolean eligible) {
        if (closed || version != renderedVersion) {
            return null;
        }
        if (eligible) {
            previewId = UUID.randomUUID().toString();
            jpeg = encoded;
        }
        return previewId;
    }

    boolean isAnalyzing(String id) {
        return previewId != null && previewId.equals(id) && activeRequest != null;
    }

    byte[] beginAnalysis(String id, Object request) {
        if (previewId == null || !previewId.equals(id) || activeRequest != null) {
            return null;
        }
        activeRequest = request;
        return jpeg;
    }

    void setCancellation(Runnable cancel) {
        cancelRequest = cancel;
    }

    boolean finishAnalysis(Object request) {
        if (activeRequest != request) {
            return false;
        }
        activeRequest = null;
        cancelRequest = null;
        return true;
    }

    void close() {
        closed = true;
        clearPreview();
    }

    private void clearPreview() {
        previewId = null;
        jpeg = null;
        Runnable cancel = cancelRequest;
        activeRequest = null;
        cancelRequest = null;
        if (cancel != null) {
            cancel.run();
        }
    }
}
