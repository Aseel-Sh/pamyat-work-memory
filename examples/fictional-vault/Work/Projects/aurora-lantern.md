# Aurora Lantern

This fictional project maintains an internal request ledger. Its abbreviation
is ALN and its alternative name is Lantern Renewal.

## Architecture

The gateway validates signed envelopes before dispatching them to a ledger worker.
The Cedar Harbor project provides a queue router used by later migration work.

## Open questions

Unresolved: Which fictional team will own queue recovery drills?
