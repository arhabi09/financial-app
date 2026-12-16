package com.naufal.financialapp;

import static org.junit.Assert.*;

import java.util.concurrent.atomic.AtomicInteger;
import org.junit.Test;

public class ReceiptPreviewConsentTest {
    @Test
    public void grantsOnlyTheExactBytesOfTheCurrentRedactedImage() {
        ReceiptPreviewConsent consent = new ReceiptPreviewConsent();
        byte[] jpeg = { (byte) 0xff, (byte) 0xd8, 42, (byte) 0xff, (byte) 0xd9 };
        long version = consent.beginRedaction();
        String preview = consent.publish(version, jpeg, true);

        Object request = new Object();
        assertSame(jpeg, consent.beginAnalysis(preview, request));
        assertNull(consent.beginAnalysis(preview, new Object()));
        assertFalse(consent.finishAnalysis(new Object()));
        assertTrue(consent.finishAnalysis(request));
        assertSame(jpeg, consent.beginAnalysis(preview, new Object()));
    }

    @Test
    public void invalidatesBeforeReplacementRendersAndDiscardsLateResults() {
        ReceiptPreviewConsent consent = new ReceiptPreviewConsent();
        long firstVersion = consent.beginRedaction();
        String first = consent.publish(firstVersion, new byte[] { 1 }, true);
        Object oldRequest = new Object();
        assertNotNull(consent.beginAnalysis(first, oldRequest));
        AtomicInteger cancellations = new AtomicInteger();
        consent.setCancellation(cancellations::incrementAndGet);

        long secondVersion = consent.beginRedaction();
        assertEquals(1, cancellations.get());
        assertNull(consent.beginAnalysis(first, new Object()));
        assertNull(consent.publish(firstVersion, new byte[] { 1 }, true));

        byte[] replacement = { 2 };
        String second = consent.publish(secondVersion, replacement, true);
        assertNotEquals(first, second);
        Object currentRequest = new Object();
        assertSame(replacement, consent.beginAnalysis(second, currentRequest));
        assertFalse(consent.finishAnalysis(oldRequest));
        assertTrue(consent.finishAnalysis(currentRequest));
    }

    @Test
    public void ineligibleAndClosedReviewsCannotGrantConsent() {
        ReceiptPreviewConsent consent = new ReceiptPreviewConsent();
        long version = consent.beginRedaction();
        String preview = consent.publish(version, new byte[] { 1 }, false);
        assertNull(preview);
        assertNull(consent.beginAnalysis(null, new Object()));

        long nextVersion = consent.beginRedaction();
        String next = consent.publish(nextVersion, new byte[] { 2 }, true);
        Object request = new Object();
        assertNotNull(consent.beginAnalysis(next, request));
        AtomicInteger cancellations = new AtomicInteger();
        consent.setCancellation(cancellations::incrementAndGet);
        consent.close();

        assertEquals(1, cancellations.get());
        assertNull(consent.beginAnalysis(next, new Object()));
        assertFalse(consent.finishAnalysis(request));
        assertNull(consent.publish(nextVersion, new byte[] { 2 }, true));
    }
}
