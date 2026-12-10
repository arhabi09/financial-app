package com.naufal.financialapp;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

/**
 * Rebuilds the printed rows of a receipt from OCR lines. ML Kit returns each column as its own
 * block, so a label and its amount arrive separately. A hand-held photo also tilts or skews every
 * row, which breaks grouping by plain vertical position. Each line is therefore matched along the
 * slope of its own baseline.
 */
final class ReceiptRows {
    /** One OCR line, described by its four corners: top-left, top-right, bottom-right, bottom-left. */
    static final class Line {
        final String text;
        final double centerX;
        final double centerY;
        final double height;
        final double width;
        final double slope;
        final boolean hasGeometry;
        final double left;
        final double top;
        final double right;
        final double bottom;

        Line(String text) {
            this(text, new double[4], new double[4]);
        }

        Line(String text, double[] xs, double[] ys) {
            this.text = text;
            left = Arrays.stream(xs).min().getAsDouble();
            top = Arrays.stream(ys).min().getAsDouble();
            right = Arrays.stream(xs).max().getAsDouble();
            bottom = Arrays.stream(ys).max().getAsDouble();
            hasGeometry = right > left && bottom > top
                && Double.isFinite(left) && Double.isFinite(top)
                && Double.isFinite(right) && Double.isFinite(bottom);
            centerX = (xs[0] + xs[1] + xs[2] + xs[3]) / 4;
            centerY = (ys[0] + ys[1] + ys[2] + ys[3]) / 4;
            height = Math.max(1, (Math.hypot(xs[3] - xs[0], ys[3] - ys[0]) + Math.hypot(xs[2] - xs[1], ys[2] - ys[1])) / 2);
            width = Math.max(1, Math.hypot(xs[1] - xs[0], ys[1] - ys[0]));
            double run = xs[1] - xs[0];
            slope = Math.abs(run) < 1 ? 0 : Math.max(-0.5, Math.min(0.5, (ys[1] - ys[0]) / run));
        }
    }

    private static final class Row {
        final Line anchor;
        final List<Line> lines = new ArrayList<>();

        Row(Line anchor) {
            this.anchor = anchor;
            lines.add(anchor);
        }

        /** Vertical distance from the anchor's baseline, extended to the other line, in line heights. */
        double offset(Line line) {
            double expected = anchor.centerY + anchor.slope * (line.centerX - anchor.centerX);
            return Math.abs(line.centerY - expected) / Math.min(anchor.height, line.height);
        }
    }

    private ReceiptRows() {}

    static String join(List<Line> input) {
        StringBuilder result = new StringBuilder();
        for (List<Line> row : group(input)) {
            if (result.length() > 0) result.append('\n');
            result.append(rowText(row));
        }
        return result.toString();
    }

    static List<List<Line>> group(List<Line> input) {
        if (input.isEmpty()) return new ArrayList<>();
        double slope = medianSlope(input);
        // Order lines by their position perpendicular to the receipt's overall tilt.
        List<Line> lines = new ArrayList<>(input);
        lines.sort(Comparator.comparingDouble(line -> line.centerY - slope * line.centerX));

        List<Row> rows = new ArrayList<>();
        for (Line line : lines) {
            Row best = null;
            double bestOffset = 0.55;
            // Only nearby rows can share a line; older rows are already above it.
            for (int index = Math.max(0, rows.size() - 4); index < rows.size(); index++) {
                Row row = rows.get(index);
                double offset = row.offset(line);
                if (offset < bestOffset && !overlaps(row, line)) {
                    best = row;
                    bestOffset = offset;
                }
            }
            if (best == null) rows.add(new Row(line));
            else best.lines.add(line);
        }

        List<List<Line>> grouped = new ArrayList<>(rows.size());
        for (Row row : rows) {
            row.lines.sort(Comparator.comparingDouble(line -> line.centerX + slope * line.centerY));
            grouped.add(row.lines);
        }
        return grouped;
    }

    static String rowText(List<Line> row) {
        StringBuilder result = new StringBuilder();
        for (int index = 0; index < row.size(); index++) {
            if (index > 0) result.append(' ');
            result.append(row.get(index).text);
        }
        return result.toString();
    }

    private static double medianSlope(List<Line> lines) {
        List<Double> slopes = new ArrayList<>();
        for (Line line : lines) slopes.add(line.slope);
        slopes.sort(Double::compare);
        return slopes.get(slopes.size() / 2);
    }

    /** Two lines of one row sit side by side; a line stacked under another belongs to the next row. */
    private static boolean overlaps(Row row, Line line) {
        for (Line other : row.lines) {
            if (Math.abs(other.centerX - line.centerX) < (other.width + line.width) * 0.45) return true;
        }
        return false;
    }
}
