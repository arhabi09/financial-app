# Target Tabungan Implementation Plan

**Goal** — Add personal savings targets to Kantong.

**Architecture** — Use the linked wallet's ledger balance for progress. Store one goal per savings wallet, keyed by its wallet ID, and reuse the existing transfer and recurring editors for deposits.

**Tech stack** — React, Firestore, Capacitor, Vitest.

**Spec** — [Kantong — Spesifikasi Transaksi Berulang & Target Tabungan](https://claude.ai/artifact/PCbymBV8GT14JA4SfnqAGH).

- [x] Add savings wallet type, goal rules, and a repository that creates the goal and optional new wallet atomically. Test owner isolation, the required wallet type, concurrent duplicate creation, and stale mutations after recreation.
- [x] Calculate progress, schedule status, monthly suggestion, and projection from the ledger. Test future transactions, withdrawals, an elapsed deadline, and a flat or negative deposit trend.
- [x] Add the Anggaran/Target switch, goal forms and detail, and transfer and recurring prefills. Verify entry points and basic interactions on the existing router.
- [x] Run the application and Firestore test suites, lint, and build.
