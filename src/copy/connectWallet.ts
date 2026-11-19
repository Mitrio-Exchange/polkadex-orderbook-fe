/**
 * Sentences in the connect flow that sprint 1 corrected. The rest of the
 * flow's words move here with story A2.
 */
export const CONNECT_WALLET = {
  /*
    It said file and Google Drive import were in "the account menu", which has
    no such entry (review 2026-11-18, 3.1 C7). Backup files are imported on the
    trading accounts page (WALLET.accounts), linked from Wallet as "Trading
    accounts and backups". Google Drive backup is being removed (story D3).
  */
  backupFile: "Have a backup file? Connect first, then open Wallet and choose backups.",
  startTrading: "Start trading",
} as const;
