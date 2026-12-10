package com.naufal.financialapp;

import static org.junit.Assert.*;

import org.junit.Test;

public class ReceiptPaymentProofTest {
    @Test
    public void detectsTransferBankAndQrPaymentProofs() {
        assertTrue(ReceiptPaymentProof.matches("Bukti Transfer\nRp 50.000"));
        assertTrue(ReceiptPaymentProof.matches("Nominal\nTransfer\nRp 50.000"));
        assertTrue(ReceiptPaymentProof.matches("ｋｏｐｒａ\nBANK TUJUAN: BCA\nRekening Tujuan: 123456"));
        assertTrue(ReceiptPaymentProof.matches("QRIS\nStatus Pembayaran: Berhasil\nRp 50.000"));
        assertTrue(ReceiptPaymentProof.matches("Detail transaksi\nCustomer PAN: 111\nMerchant PAN: 222"));
        assertTrue(ReceiptPaymentProof.matches("Bank Statement\nOpening Balance\nClosing Balance"));
    }

    @Test
    public void allowsRetailReceiptsWithPaymentMethodAndReference() {
        assertFalse(ReceiptPaymentProof.matches(
            "STRUK BELANJA\nTEH 2 x 5000\nTOTAL 10000\nQRIS 10000\nNo. Referensi: 123456"
        ));
        assertFalse(ReceiptPaymentProof.matches("TOKO BCA\nBUKU 5000\nTOTAL 5000\nKARTU MANDIRI"));
        assertFalse(ReceiptPaymentProof.matches("KEDAI QRIS\nEs Kopi\nTOTAL 25000\nQR CODE"));
    }
}
