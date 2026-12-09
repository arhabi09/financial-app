package com.naufal.financialapp;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class ReceiptImageDecoderTest {
    @Test
    public void ordinaryReceiptKeepsItsResolution() {
        assertEquals(1.0, ReceiptImageDecoder.targetScale(1080, 3000), 0.0);
        assertEquals(1, ReceiptImageDecoder.sampleSize(1080, 3000));
    }

    @Test
    public void veryTallReceiptUsesTheSameLimitInEitherOrientation() {
        assertEquals(0.5, ReceiptImageDecoder.targetScale(1100, 8192), 0.0);
        assertEquals(0.5, ReceiptImageDecoder.targetScale(8192, 1100), 0.0);
        assertEquals(2, ReceiptImageDecoder.sampleSize(1100, 8192));
        assertEquals(4, ReceiptImageDecoder.sampleSize(1100, 8193));
    }

    @Test
    public void largeSquareIsLimitedByPixelCount() {
        double scale = ReceiptImageDecoder.targetScale(4000, 4000);
        assertTrue(scale > 0.5);
        assertTrue(Math.pow(Math.floor(4000 * scale), 2) <= 5_000_000);
        assertEquals(2, ReceiptImageDecoder.sampleSize(4000, 4000));
    }
}
