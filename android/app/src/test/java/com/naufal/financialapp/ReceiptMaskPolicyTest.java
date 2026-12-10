package com.naufal.financialapp;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import org.junit.Test;

public class ReceiptMaskPolicyTest {
    @Test
    public void masksBothColumnsOfSensitiveVisualRow() {
        List<ReceiptMaskPolicy.Box> masks = masks(Arrays.asList(
            line("No. Rekening", 10, 20, 70, 30),
            line("1234", 120, 20, 150, 30),
            line("Total", 10, 44, 70, 54)
        ));

        assertEquals(1, masks.size());
        assertCovers(masks.get(0), 10, 20, 150, 30);
    }

    @Test
    public void masksFollowingValueForStandaloneSensitiveLabel() {
        List<ReceiptMaskPolicy.Box> masks = masks(Arrays.asList(
            line("Nama Pelanggan:", 10, 10, 100, 20),
            line("Budi Santoso", 10, 32, 100, 42),
            line("Subtotal", 10, 54, 100, 64)
        ));

        assertEquals(2, masks.size());
        assertCovers(masks.get(1), 10, 32, 100, 42);
    }

    @Test
    public void leavesFollowingRowVisibleWhenLabelHasAnInlineValue() {
        List<ReceiptMaskPolicy.Box> masks = masks(Arrays.asList(
            line("Kasir: Budi", 10, 10, 100, 20),
            line("Total Rp 1.234.567", 10, 32, 150, 42)
        ));

        assertEquals(1, masks.size());
        assertCovers(masks.get(0), 10, 10, 100, 20);
    }

    @Test
    public void masksRecipientSenderAndKeLabels() {
        for (String label : Arrays.asList("Penerima", "Pengirim", "Ke")) {
            List<ReceiptMaskPolicy.Box> inline = masks(Arrays.asList(
                line(label + ": Budi", 10, 10, 100, 20),
                line("Total", 10, 32, 100, 42)
            ));
            assertEquals(label, 1, inline.size());
            assertCovers(inline.get(0), 10, 10, 100, 20);

            List<ReceiptMaskPolicy.Box> nextLine = masks(Arrays.asList(
                line(label + ":", 10, 10, 100, 20),
                line("Budi", 10, 32, 100, 42)
            ));
            assertEquals(label, 2, nextLine.size());
            assertCovers(nextLine.get(1), 10, 32, 100, 42);
        }
    }

    @Test
    public void masksSensitiveLabelsInLaterColumnsAndTheirFollowingValues() {
        List<ReceiptMaskPolicy.Box> masks = masks(Arrays.asList(
            line("Transfer", 10, 10, 70, 20),
            line("Nama Penerima:", 90, 10, 180, 20),
            line("Budi", 90, 32, 160, 42),
            line("Total", 10, 54, 70, 64)
        ));

        assertEquals(2, masks.size());
        assertCovers(masks.get(0), 10, 10, 180, 20);
        assertCovers(masks.get(1), 90, 32, 160, 42);
    }

    @Test
    public void matchesPrivateNumbersAcrossSeparatorsAndPreservesLeadingZeros() {
        List<ReceiptMaskPolicy.Box> masks = ReceiptMaskPolicy.masks(Arrays.asList(
            line("000-123-456", 10, 10, 100, 20),
            line("000 123.456", 10, 30, 100, 40),
            line("000123456", 10, 50, 100, 60),
            line("123456", 10, 70, 100, 80),
            line("1000123456", 10, 90, 100, 100)
        ), 200, 120, Collections.singletonList("000123456"), Collections.emptyList());

        assertEquals(3, masks.size());
        assertCovers(masks.get(2), 10, 50, 100, 60);
    }

    @Test
    public void masksCommonSensitivePatternsWithoutLabels() {
        List<ReceiptMaskPolicy.Box> masks = masks(Arrays.asList(
            line("budi@example.test", 10, 10, 140, 20),
            line("+62 812-3456-7890", 10, 30, 140, 40),
            line("**** **** **** 1234", 10, 50, 140, 60),
            line("1234567890123456", 10, 70, 140, 80),
            line("Total Rp 1.234.567", 10, 90, 140, 100)
        ));

        assertEquals(4, masks.size());
    }

    @Test
    public void matchesNormalizedPrivatePhrasesAcrossColumnsWithoutMatchingPartialWords() {
        List<ReceiptMaskPolicy.Box> masks = ReceiptMaskPolicy.masks(Arrays.asList(
            line("JOSÉ", 10, 10, 42, 20),
            line("O’NEIL", 45, 10, 90, 20),
            line("Joseph O'Neil", 10, 30, 120, 40)
        ), 200, 120, Arrays.asList("  jose--o'neil  ", " "), Collections.emptyList());

        assertEquals(1, masks.size());
        assertCovers(masks.get(0), 10, 10, 90, 20);
    }

    @Test
    public void padsDetectedBarcodeBoundsInTheOriginalImageCoordinates() {
        ReceiptMaskPolicy.Box mask = ReceiptMaskPolicy.masks(Collections.emptyList(), 200, 120,
            Collections.emptyList(), Collections.singletonList(new ReceiptMaskPolicy.Box(0, 30, 50, 120))
        ).get(0);

        assertEquals(0, mask.left, 0);
        assertTrue(mask.top < 30);
        assertTrue(mask.right > 50);
        assertEquals(120, mask.bottom, 0);
    }

    @Test
    public void failsClosedWhenAnOcrLineHasNoGeometry() {
        assertThrows(IllegalArgumentException.class, () -> masks(Arrays.asList(
            line("Nama Pelanggan:", 10, 10, 100, 20), new ReceiptRows.Line("Budi Santoso")
        )));
    }

    @Test
    public void failsClosedWhenAnOcrLineHasDegenerateGeometry() {
        assertThrows(IllegalArgumentException.class, () -> masks(Collections.singletonList(
            line("budi@example.test", 10, 10, 10, 20)
        )));
    }

    @Test
    public void clipsDetectedBarcodeBoundsAndRejectsBoundsOutsideTheImage() {
        ReceiptMaskPolicy.Box bounds = new ReceiptMaskPolicy.Box(-10, 30, 50, 130);
        ReceiptMaskPolicy.Box mask = bounds.clippedWithin(200, 120);
        assertEquals(0, mask.left, 0);
        assertEquals(30, mask.top, 0);
        assertEquals(50, mask.right, 0);
        assertEquals(120, mask.bottom, 0);
        assertThrows(IllegalArgumentException.class,
            () -> new ReceiptMaskPolicy.Box(-50, 30, -10, 80).clippedWithin(200, 120));
    }

    private static List<ReceiptMaskPolicy.Box> masks(List<ReceiptRows.Line> lines) {
        return ReceiptMaskPolicy.masks(lines, 200, 120, Collections.emptyList(), Collections.emptyList());
    }

    private static ReceiptRows.Line line(String text, int left, int top, int right, int bottom) {
        return new ReceiptRows.Line(text, new double[] { left, right, right, left },
            new double[] { top, top, bottom, bottom });
    }

    private static void assertCovers(ReceiptMaskPolicy.Box mask, int left, int top, int right, int bottom) {
        assertTrue(mask.left < left);
        assertTrue(mask.top < top);
        assertTrue(mask.right > right);
        assertTrue(mask.bottom > bottom);
    }
}
