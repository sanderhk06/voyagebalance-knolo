---
name: network-feasibility
description: VoyageBalance joint conservation across tank network
---
# VB-NETWORK-06
For each tank, derive interval [L,U] for the external residual from opening, external receipts, consumption and closing; internal transfers are excluded from those external rows. A single transfer amount must belong to its paired observation intersection. The same amount leaves its source and enters its destination. Find one integer-kilogram assignment with outgoing minus incoming within [L,U] at every tank simultaneously. Use bounded circulation or an equivalent exact solver; if no assignment exists, report NETWORK_DISCREPANCY even if isolated tank checks pass. A feasible witness establishes consistency with the declared bounds, not actual measurements. Report all declared limits, matched transfer bounds, feasible assignment or unmet-flow certificate, and evidence limitations.
