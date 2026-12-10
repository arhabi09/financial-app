package com.naufal.financialapp;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/** A local backstop for recognizable financial proofs, even when called directly from the bridge. */
final class ReceiptPaymentProof {
    private static final Pattern PROOF = Pattern.compile(
        "\\b(?:bukti\\s+(?:transfer|pembayaran|bayar|transaksi|qris)|struk\\s+(?:atm|transfer|qris)|"
        + "m[- ]transfer|transfer\\s+(?:berhasil|sukses|gagal|pending|antar\\s?bank|successful|completed|failed)|"
        + "(?:jumlah|nominal)\\s+(?:yang\\s+ditransfer|transfer)|transfer amount|"
        + "(?:bank|account) statement|mutasi rekening|rekening koran|"
        + "payment proof|proof of (?:transfer|payment)|(?:qris|qr payment) receipt)\\b"
    );
    private static final Pattern BANK_DESTINATION = Pattern.compile(
        "\\b(?:bank tujuan|bank penerima|recipient bank|beneficiary bank)\\b"
    );
    private static final Pattern ACCOUNT = Pattern.compile(
        "\\b(?:rekening tujuan|rekening penerima|no\\.? rekening|sumber dana|account number)\\b"
    );
    private static final Pattern QR_PAYMENT = Pattern.compile("\\b(?:qris|qr payment|pembayaran qr)\\b");
    private static final Pattern PAYMENT_STATUS = Pattern.compile(
        "\\b(?:(?:status (?:transaksi|pembayaran)|payment status)\\s*[:=-]?\\s*"
        + "(?:berhasil|sukses|gagal|pending|success(?:ful)?|completed|failed)|"
        + "(?:pembayaran|transaksi|payment|transaction)\\s+(?:berhasil|sukses|successful|completed))\\b"
    );
    private static final Pattern CUSTOMER_PAN = Pattern.compile("\\b(?:customer|issuer) pan\\b");
    private static final Pattern MERCHANT_PAN = Pattern.compile("\\b(?:merchant|acquirer) pan\\b");

    private ReceiptPaymentProof() {}

    static boolean matches(String ocr) {
        String text = Normalizer.normalize(ocr, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT)
            .replaceAll("\\s+", " ");
        return PROOF.matcher(text).find()
            || (BANK_DESTINATION.matcher(text).find() && ACCOUNT.matcher(text).find())
            || (QR_PAYMENT.matcher(text).find() && PAYMENT_STATUS.matcher(text).find())
            || (CUSTOMER_PAN.matcher(text).find() && MERCHANT_PAN.matcher(text).find());
    }
}
