---
name: interval-balance
description: VoyageBalance bounded fuel reconciliation
---
# VB-BALANCE-03
After completeness, identity and units pass, compute residual R = opening + received - consumed - closing. Sum the four categories' absolute uncertainty bounds into U; rounding is not needed with integer kilograms. The possible residual lies within [R-U,R+U]. If zero falls inside this closed interval, including exactly at an endpoint, label CONSISTENT_WITH_BOUNDS; otherwise DISCREPANCY. Neither label proves actual inventory, accuracy, negligence, or compliance. Do not average or cancel bounds without justified dependence information.
