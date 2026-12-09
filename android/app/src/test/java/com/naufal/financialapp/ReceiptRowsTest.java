package com.naufal.financialapp;

import static org.junit.Assert.assertEquals;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.Test;

public class ReceiptRowsTest {
    private static final double LINE_HEIGHT = 30;

    /** A line whose top-left corner is at (left, top), tilted by the given slope. */
    private static ReceiptRows.Line line(String text, double left, double top, double width, double slope) {
        double rise = width * slope;
        double[] xs = { left, left + width, left + width - LINE_HEIGHT * slope, left - LINE_HEIGHT * slope };
        double[] ys = { top, top + rise, top + rise + LINE_HEIGHT, top + LINE_HEIGHT };
        return new ReceiptRows.Line(text, xs, ys);
    }

    /** Lays out label/amount rows of a receipt tilted by the slope, one OCR block per column. */
    private static List<ReceiptRows.Line> receipt(double slope, String[][] rows) {
        List<ReceiptRows.Line> labels = new ArrayList<>();
        List<ReceiptRows.Line> amounts = new ArrayList<>();
        for (int index = 0; index < rows.length; index++) {
            double top = 100 + index * 42;
            labels.add(line(rows[index][0], 40, top + 40 * slope, 320, slope));
            if (rows[index].length > 1) amounts.add(line(rows[index][1], 560, top + 560 * slope, 200, slope));
        }
        labels.addAll(amounts);
        return labels;
    }

    private static final String[][] MONEY = {
        { "Item(s) : 2", "Qty(s) : 2" },
        { "Total Incl. PPN", "Rp 120.000" },
        { "GO-MOBILE (E-WALLET)", "Rp 120.000" },
        { "PPN included in total", "Rp 11.892" },
    };

    private static final String EXPECTED = String.join("\n",
        "Item(s) : 2 Qty(s) : 2",
        "Total Incl. PPN Rp 120.000",
        "GO-MOBILE (E-WALLET) Rp 120.000",
        "PPN included in total Rp 11.892"
    );

    @Test
    public void keepsLabelsWithTheirAmountsOnAStraightReceipt() {
        assertEquals(EXPECTED, ReceiptRows.join(receipt(0, MONEY)));
    }

    @Test
    public void followsTheTiltWhenTheReceiptIsPhotographedAtAnAngle() {
        for (double slope : new double[] { 0.07, -0.07, 0.14, -0.14 }) {
            assertEquals("slope " + slope, EXPECTED, ReceiptRows.join(receipt(slope, MONEY)));
        }
    }

    @Test
    public void keepsStackedLinesOnSeparateRows() {
        List<ReceiptRows.Line> lines = Arrays.asList(
            line("MR.D.I.Y.", 300, 100, 160, 0),
            line("PT. DAYA INDAH CENDANI", 200, 118, 360, 0)
        );
        assertEquals("MR.D.I.Y.\nPT. DAYA INDAH CENDANI", ReceiptRows.join(lines));
    }
}
