package com.naufal.financialapp;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Selects and pads masks in the pixel coordinate space of an upright receipt. */
final class ReceiptMaskPolicy {
    private static final Pattern LABEL = Pattern.compile(
        "^(?:"
            + "nama (?:pelanggan|customer|pembeli|penerima|pengirim|pemegang kartu|pemilik rekening)|"
            + "(?:customer|member|buyer|cardholder|account holder) name|"
            + "penerima|pengirim|ke|nama|kasir|cashier|operator|pelanggan|customer|"
            + "alamat(?: pengiriman| pelanggan)?|(?:shipping |billing |customer )?address|"
            + "(?:(?:no|nomor) )?(?:telepon|telp|hp|ponsel|wa|whatsapp)|"
            + "(?:phone|mobile|telephone)(?: number| no)?|e ?mail|"
            + "(?:no |nomor |id )?(?:rekening|rek|kartu|anggota|pelanggan|member|referensi|ref|"
            + "transaksi|struk|faktur|pesanan|invoice)(?: (?:number|no|id))?|"
            + "(?:no |nomor )?(?:npwp|nik|ktp|kk)|"
            + "(?:account|card|member|customer|reference|transaction|receipt|invoice|order|tax|loyalty)"
            + " (?:number|no|id)|"
            + "(?:kode |nomor |no )?(?:otorisasi|approval|auth|rrn|trace|stan)(?: code| number| no)?"
            + ")(?= |$)"
    );
    private static final Pattern SENSITIVE_VALUE = Pattern.compile(
        "[\\p{L}\\p{N}.!#$%&'*+/=?^_{}|~-]+@[\\p{L}\\p{N}-]+(?:\\.[\\p{L}\\p{N}-]+)+|"
            + "(?<![\\p{L}\\p{N}])(?:\\+62|62|0)[ .-]?8(?:[ .-]?\\d){8,11}(?!\\d)|"
            + "(?<![\\p{L}\\p{N}])\\+\\d{1,3}[ .-]?\\(?\\d{2,4}\\)?(?:[ .-]?\\d){6,11}(?!\\d)|"
            + "(?:[*xX•●][ .-]*){3,}\\d{3,}|"
            + "(?<![\\p{L}\\p{N}])\\d{12,}(?![\\p{L}\\p{N}])|"
            + "(?<!\\d)(?:\\d{4}[ -]){2,4}\\d{4}(?!\\d)"
    );
    private static final Pattern DIACRITICS_AND_APOSTROPHES = Pattern.compile("[\\p{M}'’‘ʼ]");
    private static final Pattern NON_WORD = Pattern.compile("[^\\p{L}\\p{N}]+");

    private static final Pattern DIGITS = Pattern.compile("[0-9]+");
    private static final Pattern NUMERIC_TERM = Pattern.compile("[0-9]+(?: [0-9]+)*");

    private ReceiptMaskPolicy() {}

    static final class Box {
        final double left;
        final double top;
        final double right;
        final double bottom;

        Box(double left, double top, double right, double bottom) {
            this.left = left;
            this.top = top;
            this.right = right;
            this.bottom = bottom;
        }

        private void requireArea() {
            if (!Double.isFinite(left) || !Double.isFinite(top)
                || !Double.isFinite(right) || !Double.isFinite(bottom)
                || left >= right || top >= bottom) {
                throw new IllegalArgumentException("Mask needs a finite, positive area.");
            }
        }

        Box clippedWithin(int width, int height) {
            Box clipped = new Box(Math.max(0, left), Math.max(0, top),
                Math.min(width, right), Math.min(height, bottom));
            clipped.requireArea();
            return clipped;
        }

        private Box padded(int width, int height) {
            double pad = Math.max(4, Math.min(24, (bottom - top) * 0.15));
            return new Box(
                Math.max(0, Math.floor(left - pad)),
                Math.max(0, Math.floor(top - pad)),
                Math.min(width, Math.ceil(right + pad)),
                Math.min(height, Math.ceil(bottom + pad))
            );
        }
    }

    static void requireGeometry(List<ReceiptRows.Line> lines, int width, int height) {
        // Even an unselected line can contain a split label or a private word.
        for (ReceiptRows.Line line : lines) {
            if (!line.hasGeometry || line.right <= 0 || line.bottom <= 0
                || line.left >= width || line.top >= height) {
                throw new IllegalArgumentException("Receipt text geometry is unavailable.");
            }
        }
    }

    static List<Box> masks(
        List<ReceiptRows.Line> lines, int width, int height, List<String> privateWords, List<Box> barcodeBounds
    ) {
        requireGeometry(lines, width, height);
        List<String> terms = new ArrayList<>();
        List<String> numbers = new ArrayList<>();
        for (String word : privateWords) {
            String term = normalize(word);
            if (NUMERIC_TERM.matcher(term).matches()) {
                numbers.add(term.replace(" ", ""));
            } else if (!term.isEmpty()) {
                terms.add(" " + term + " ");
            }
        }

        List<Box> masks = new ArrayList<>();
        boolean valueOnNextRow = false;
        for (List<ReceiptRows.Line> row : ReceiptRows.group(lines)) {
            String text = ReceiptRows.rowText(row);
            String normalized = normalize(text);
            Matcher label = LABEL.matcher(normalized);
            boolean hasLabel = label.find();
            boolean standaloneLabel = hasLabel && label.end() == normalized.length();
            if (row.size() > 1) {
                // Other columns can precede a label. Later text in its row counts as an inline value.
                for (int index = 1; index < row.size(); index++) {
                    String column = normalize(row.get(index).text);
                    Matcher columnLabel = LABEL.matcher(column);
                    if (columnLabel.find()) {
                        hasLabel = true;
                        standaloneLabel |= index == row.size() - 1 && columnLabel.end() == column.length();
                    }
                }
            }
            if (valueOnNextRow || hasLabel
                || SENSITIVE_VALUE.matcher(Normalizer.normalize(text, Normalizer.Form.NFKC)).find()
                || containsPrivateTerm(normalized, terms)
                || (!numbers.isEmpty() && containsPrivateNumber(normalized, numbers))) {
                masks.add(rowBox(row).padded(width, height));
            }
            valueOnNextRow = standaloneLabel;
        }

        for (Box bounds : barcodeBounds) {
            masks.add(bounds.padded(width, height));
        }
        return masks;
    }

    private static Box rowBox(List<ReceiptRows.Line> row) {
        ReceiptRows.Line first = row.get(0);
        double left = first.left;
        double top = first.top;
        double right = first.right;
        double bottom = first.bottom;
        for (ReceiptRows.Line line : row) {
            left = Math.min(left, line.left);
            top = Math.min(top, line.top);
            right = Math.max(right, line.right);
            bottom = Math.max(bottom, line.bottom);
        }
        return new Box(left, top, right, bottom);
    }

    private static boolean containsPrivateTerm(String normalizedRow, List<String> terms) {
        String row = " " + normalizedRow + " ";
        for (String term : terms) {
            if (row.contains(term)) {
                return true;
            }
        }
        return false;
    }

    private static boolean containsPrivateNumber(String normalized, List<String> numbers) {
        String[] tokens = normalized.split(" ");
        for (int start = 0; start < tokens.length; start++) {
            if (!DIGITS.matcher(tokens[start]).matches()) {
                continue;
            }
            for (String number : numbers) {
                int offset = 0;
                for (int index = start; index < tokens.length; index++) {
                    String token = tokens[index];
                    if (!number.startsWith(token, offset)) {
                        break;
                    }
                    offset += token.length();
                    if (offset == number.length()) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    private static String normalize(String text) {
        String decomposed = Normalizer.normalize(text, Normalizer.Form.NFKD).toLowerCase(Locale.ROOT);
        String stripped = DIACRITICS_AND_APOSTROPHES.matcher(decomposed).replaceAll("");
        return NON_WORD.matcher(stripped).replaceAll(" ").trim();
    }
}
