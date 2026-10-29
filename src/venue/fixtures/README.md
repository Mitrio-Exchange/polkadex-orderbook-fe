Test vectors from the venue repository at bce9c5f: signing-vectors.json is its docs/signing-vectors.json, determinism.json its docs/engine/fixtures/determinism segments as hex, and dry-run.json the output of its release venue-engine binary; GPL-3.0-or-later, as that repository.

exit-proof-vectors.json is the venue repository's docs/exit-proof-vectors.json at 738a2c5, byte for byte (sha256 774ec73a70e139b0d5c163a5d11541a5822a1a12401985b51019be924ea50022); GPL-3.0-or-later, as that repository.

registration-vectors.json is the output of a test run in a copy of the venue repository at 738a2c5, not committed there, that calls the settlement pallet's own registration_message in its dev runtime, on a genesis hash of thirty-two bytes 5a and venue 0 (sha256 261ebe968688782a460978af88434efb23e5767e7e46e9256af6c76a5d6b3657); GPL-3.0-or-later, as that repository.
