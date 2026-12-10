package com.naufal.financialapp;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

/** Owns the upright bitmap and OCR geometry for one review. */
final class ReceiptReviewSession {
    // The decoder also caps the source bitmap at 5 megapixels.
    private static final int MAX_LINES = 2048;
    private static final int MAX_TEXT_LENGTH = 64 * 1024;
    private static final int MAX_DATA_URL_LENGTH = 1536 * 1024;
    private static final String JPEG_DATA_URL_PREFIX = "data:image/jpeg;base64,";

    final String id = UUID.randomUUID().toString();
    final ReceiptPreviewConsent consent = new ReceiptPreviewConsent();
    final boolean aiEligible;
    private final int width;
    private final int height;
    private final List<ReceiptRows.Line> lines;
    private Bitmap original;
    private List<ReceiptMaskPolicy.Box> barcodeMasks = Collections.emptyList();

    ReceiptReviewSession(Bitmap bitmap, List<ReceiptRows.Line> lines, boolean aiEligible) {
        this.aiEligible = aiEligible;
        width = bitmap.getWidth();
        height = bitmap.getHeight();
        if (lines.size() > MAX_LINES || lines.stream().mapToLong(line -> line.text.length()).sum() > MAX_TEXT_LENGTH) {
            throw new IllegalArgumentException("Receipt exceeds the review text limit.");
        }
        ReceiptMaskPolicy.requireGeometry(lines, width, height);
        this.lines = lines;
        original = bitmap;
    }

    void setBarcodeBounds(List<Rect> bounds) {
        List<ReceiptMaskPolicy.Box> masks = new ArrayList<>(bounds.size());
        for (Rect rect : bounds) {
            if (rect == null) {
                throw new IllegalArgumentException("Barcode location is missing.");
            }
            masks.add(new ReceiptMaskPolicy.Box(rect.left, rect.top, rect.right, rect.bottom)
                .clippedWithin(width, height));
        }
        barcodeMasks = masks;
    }

    ReceiptPreviewConsent.Encoded render(List<String> privateWords) throws IOException {
        List<ReceiptMaskPolicy.Box> masks = ReceiptMaskPolicy.masks(lines, width, height, privateWords, barcodeMasks);
        Bitmap image = copyOriginal();
        try {
            Canvas canvas = new Canvas(image);
            Paint paint = new Paint();
            paint.setColor(Color.BLACK);
            paint.setAntiAlias(false);
            for (ReceiptMaskPolicy.Box mask : masks) {
                canvas.drawRect((float) mask.left, (float) mask.top, (float) mask.right, (float) mask.bottom, paint);
            }

            ByteArrayOutputStream jpeg = new ByteArrayOutputStream();
            if (!image.compress(Bitmap.CompressFormat.JPEG, 90, jpeg)) {
                throw new IOException("Could not encode the redacted receipt.");
            }
            long base64Length = ((jpeg.size() + 2L) / 3) * 4;
            if (JPEG_DATA_URL_PREFIX.length() + base64Length > MAX_DATA_URL_LENGTH) {
                throw new ImageTooLargeException();
            }
            return new ReceiptPreviewConsent.Encoded(jpeg.toByteArray(),
                bytes -> JPEG_DATA_URL_PREFIX + Base64.encodeToString(bytes, Base64.NO_WRAP));
        } finally {
            image.recycle();
        }
    }

    private synchronized Bitmap copyOriginal() {
        if (original == null) {
            throw new IllegalStateException("Receipt review expired.");
        }
        Bitmap copy = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        try {
            Canvas canvas = new Canvas(copy);
            canvas.drawColor(Color.WHITE);
            canvas.drawBitmap(original, null, new Rect(0, 0, width, height), null);
            return copy;
        } catch (RuntimeException | OutOfMemoryError error) {
            copy.recycle();
            throw error;
        }
    }

    static final class ImageTooLargeException extends IOException {}

    synchronized void close() {
        consent.close();
        if (original != null) {
            original.recycle();
            original = null;
        }
    }
}
