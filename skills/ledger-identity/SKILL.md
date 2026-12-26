---
name: ledger-identity
description: VoyageBalance ledger identity and period eligibility
---
# VB-IDENTITY-01
For an offline illustrative fuel ledger, require one vessel label, one tank label, a UTC half-open interval [start,end), one opening inventory at start and one closing inventory at end. Movement timestamps must fall inside that interval. Unique nonempty record IDs apply across all records; duplicate IDs are a HOLD even if the quantities agree. Do not silently deduplicate or extrapolate outside the period. Missing or contradictory identity, status, or time evidence requires HOLD.
