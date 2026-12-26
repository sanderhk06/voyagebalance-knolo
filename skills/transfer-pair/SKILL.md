---
name: transfer-pair
description: VoyageBalance shared internal-transfer evidence
---
# VB-TRANSFER-05
An internal transfer has one ID, one time within the review period, distinct sending and receiving tanks, and one independently identified accepted observation from each side. Apply the mass-unit rule to both observations. Intersect their closed uncertainty intervals; if they do not overlap, label TRANSFER_MEASUREMENTS_CONFLICT and stop network computation. A missing, duplicate, undeclared or contradictory record yields HOLD. Every transfer must use one common feasible amount in both tanks: never select an independent quantity per tank.
