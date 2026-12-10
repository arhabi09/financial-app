package com.naufal.financialapp;

import static org.junit.Assert.*;

import java.util.Base64;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.Test;

public class ReceiptPreviewConsentTest {
    @Test
    public void grantsOnlyTheExactBytesEncodedInTheCurrentPreview() {
        ReceiptPreviewConsent consent = new ReceiptPreviewConsent();
        byte[] jpeg = { (byte) 0xff, (byte) 0xd8, 42, (byte) 0xff, (byte) 0xd9 };
        long version = consent.beginRedaction();
        ReceiptPreviewConsent.Preview preview = consent.publish(version, new ReceiptPreviewConsent.Encoded(jpeg, bytes ->
            "data:image/jpeg;base64," + Base64.getEncoder().encodeToString(bytes)), true);

        Object request = new Object();
        assertArrayEquals(jpeg, Base64.getDecoder().decode(preview.image.split(",", 2)[1]));
        assertSame(jpeg, consent.beginAnalysis(preview.id, request));
        assertNull(consent.beginAnalysis(preview.id, new Object()));
        assertFalse(consent.finishAnalysis(new Object()));
        assertTrue(consent.finishAnalysis(request));
        assertSame(jpeg, consent.beginAnalysis(preview.id, new Object()));
    }

    @Test
    public void invalidatesBeforeReplacementRendersAndDiscardsLateResults() {
        ReceiptPreviewConsent consent = new ReceiptPreviewConsent();
        long firstVersion = consent.beginRedaction();
        ReceiptPreviewConsent.Preview first = consent.publish(firstVersion, new ReceiptPreviewConsent.Encoded(new byte[] { 1 }, bytes -> "first"), true);
        Object oldRequest = new Object();
        assertNotNull(consent.beginAnalysis(first.id, oldRequest));
        AtomicInteger cancellations = new AtomicInteger();
        consent.setCancellation(cancellations::incrementAndGet);

        long secondVersion = consent.beginRedaction();
        assertEquals(1, cancellations.get());
        assertNull(consent.beginAnalysis(first.id, new Object()));
        assertNull(consent.publish(firstVersion, new ReceiptPreviewConsent.Encoded(new byte[] { 1 }, bytes -> "late"), true));

        byte[] replacement = { 2 };
        ReceiptPreviewConsent.Preview second = consent.publish(secondVersion, new ReceiptPreviewConsent.Encoded(replacement, bytes -> "second"), true);
        assertNotEquals(first.id, second.id);
        Object currentRequest = new Object();
        assertSame(replacement, consent.beginAnalysis(second.id, currentRequest));
        assertFalse(consent.finishAnalysis(oldRequest));
        assertTrue(consent.finishAnalysis(currentRequest));
    }

    @Test
    public void ineligibleAndClosedReviewsCannotGrantConsent() {
        ReceiptPreviewConsent consent = new ReceiptPreviewConsent();
        long version = consent.beginRedaction();
        ReceiptPreviewConsent.Preview preview = consent.publish(version, new ReceiptPreviewConsent.Encoded(new byte[] { 1 }, bytes -> "local"), false);
        assertEquals("local", preview.image);
        assertNull(preview.id);
        assertNull(consent.beginAnalysis(null, new Object()));

        long nextVersion = consent.beginRedaction();
        ReceiptPreviewConsent.Preview next = consent.publish(nextVersion, new ReceiptPreviewConsent.Encoded(new byte[] { 2 }, bytes -> "new"), true);
        Object request = new Object();
        assertNotNull(consent.beginAnalysis(next.id, request));
        AtomicInteger cancellations = new AtomicInteger();
        consent.setCancellation(cancellations::incrementAndGet);
        consent.close();

        assertEquals(1, cancellations.get());
        assertNull(consent.beginAnalysis(next.id, new Object()));
        assertFalse(consent.finishAnalysis(request));
        assertNull(consent.publish(nextVersion, new ReceiptPreviewConsent.Encoded(new byte[] { 2 }, bytes -> "late"), true));
    }
}
