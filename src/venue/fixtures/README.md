Test vectors from the venue repository at d36488f: signing-vectors.json is its docs/signing-vectors.json, byte for byte, the summary with its outcomes_root (sha256 c5e1c709a72cbfaa7fdff9cb78c7ce3bce0e94b4f54e4755005af60ebb812f9e), and determinism.json its docs/engine/fixtures/determinism segments as hex; GPL-3.0-or-later, as that repository.

dry-run.json is the output of the venue repository's release venue-engine binary at bce9c5f, still the bytes at d36488f, where the order, cancel and withdrawal requests, their signing message and the client's dry run are as they were at bce9c5f; GPL-3.0-or-later, as that repository.

exit-proof-vectors.json is the venue repository's docs/exit-proof-vectors.json, byte for byte, the same at 738a2c5 and at d36488f (sha256 774ec73a70e139b0d5c163a5d11541a5822a1a12401985b51019be924ea50022); GPL-3.0-or-later, as that repository.

registration-vectors.json is the output of a test run in a copy of the venue repository at 738a2c5, not committed there, that calls the settlement pallet's own registration_message in its dev runtime, on a genesis hash of thirty-two bytes 5a and venue 0 (sha256 261ebe968688782a460978af88434efb23e5767e7e46e9256af6c76a5d6b3657); registration_message is the same at d36488f; GPL-3.0-or-later, as that repository.

outcomes-vectors.json is the venue's docs/outcomes-vectors.json at d36488f,
copied byte for byte (SHA-256 5c202bfa6f0fc07044abc278a306061e82489c612d754997d39ec5517026f59c).
It contains a full order outcomes window, its individual leaf hashes and the
root committed by the summary. GPL-3.0-or-later, as in the venue repository.
