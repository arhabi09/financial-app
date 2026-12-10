package com.naufal.financialapp;

import java.util.UUID;
import java.util.function.Function;

/** Owns consent for the current rendered preview. All state changes happen on the main thread. */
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

    Preview publish(long renderedVersion, Encoded encoded, boolean eligible) {
        if (closed || version != renderedVersion) {
            return null;
        }
        if (eligible) {
            previewId = UUID.randomUUID().toString();
            jpeg = encoded.jpeg;
        }
        return new Preview(encoded.image, previewId);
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

    static final class Encoded {
        private final byte[] jpeg;
        private final String image;

        Encoded(byte[] jpeg, Function<byte[], String> encode) {
            this.jpeg = jpeg;
            image = encode.apply(jpeg);
        }
    }

    static final class Preview {
        final String image;
        final String id;

        Preview(String image, String id) {
            this.image = image;
            this.id = id;
        }
    }
}
