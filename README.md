# VoyageBalance — one transfer, one quantity

**A local-first Knolo Knowledge Pack for exact, joint reconciliation of synthetic vessel fuel ledgers.** A tank can pass its own balance check and the collection can sum to zero, yet no shared transfer allocation can satisfy every tank. VoyageBalance detects that contradiction and produces a mathematical certificate instead of silently assigning a different value to the same transfer.

![Joint-network example: individual tanks pass, the network fails](proof/preview-desktop.png)

## The 14 kg problem

Four tanks' external residuals are A = +100 kg, B = −120 kg, C = +120 kg, D = −100 kg. An external residual is opening inventory + external receipts − consumption − closing inventory; it excludes internal transfers.

| Transfer | Shared feasible mass |
|---|---:|
| A → B | 90–130 kg |
| C → D | 90–130 kg |
| D → B | 0–6 kg |

Every isolated tank's possible residual includes zero. The sum of external residuals is also zero. Nevertheless, A must send 100 kg, C must send 120 kg, and D can retain only 100 kg. B needs the other 20 kg from D, but the paired meter bounds permit at most 6 kg. **The deficit is 14 kg.** Replacing the D → B observations with an exact 20 kg yields one shared feasible assignment. An exact 19 or 21 kg does not.

Open [the interactive demonstration](preview/index.html) (download and open the file in a browser if the repository shows source). The slider, 32 scenario presets, editable JSON, dynamic diagram, and certificate download execute the same exact JavaScript solver locally. No remote model, hosted database, network call, or private input is needed. The demo displays the **retained** rule-retrieval receipts; new user edits calculate a new illustrative result but do not claim new Knolo receipts.

## What makes the review fail closed

1. **Identity and completeness:** tank, vessel, UTC half-open interval, exact opening/closing observations, explicit manifests, unique observation IDs, and accepted status. Unknown or invalid evidence produces HOLD without a numerical network proof.
2. **Units and uncertainty:** nonnegative integer kg or metric tonnes with explicit absolute bounds. No guessed density or conversion from litres.
3. **Paired transfers:** intersect sending/receiving observations. A disjoint intersection produces TRANSFER_MEASUREMENTS_CONFLICT; one amount must be shared between the two tanks.
4. **Exact joint consistency:** each tank supplies a signed external residual interval. Directed transfer edges carry shared quantity bounds. Add an abstract OUTSIDE vertex, convert signed bounded edges into residual capacities, and solve a bounded circulation using BigInt Edmonds–Karp.
5. **Proof, not just a label:** a feasible assignment gives an exact value on each edge. Infeasibility yields a deficient auxiliary cut. An independent Python checker reconstructs the edge bounds from raw JSON and verifies the assignment or cut without importing the JS solver.
6. **Evidence binding:** SHA-256 binds exact fixture bytes, canonical input/output per case, six portable rule-retrieval receipts, and the Knowledge Image pin. The verifier checks the retained report against the exact fixtures and receipt hashes. This is integrity, not a signature or certification of actual stock.

### Why bounded circulation is sufficient

For each directed edge with lower/upper limits l and u, substitute f = l + x, 0 ≤ x ≤ u − l. The lower flows create a signed imbalance at each vertex. An auxiliary source supplies vertices with excess lower-bound inflow; vertices short of inflow feed an auxiliary sink. If all required auxiliary flow can be sent, original edges conserve mass and satisfy every bound. If not, a cut with capacity strictly below required flow is a certificate that **no** feasible circulation exists. Signed external edges are permitted; residual capacities remain nonnegative. Every operation is exact integer arithmetic.

The checked counterexample is not a forecast or real maritime measurement. It is an original synthetic mathematical demonstration of why isolated evidence is insufficient.

## Verify the entry

Requirements: Node.js 22+ and Python 3 for the independent certificate checks. Tested on Linux, Node 24.24.0 and Python 3.12. Prepared a read-only-permission CI workflow for Linux, Windows and macOS; Windows/macOS have not been independently executed yet. Direct Node package entry points avoid shell-wrapper differences. Dependencies are locked to Knolo Box 0.1.2, Knolo MCP 0.2.4 and Knolo CLI 6.2.11. Once installed, the engineering tests and verification are entirely local.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node scripts/verify-manifest.mjs
npm test
npm run demo
npm run verify
npm run test:receipts
python3 -B scripts/check_certificate.py
python3 -B scripts/test_certificate.py -v
python3 -B scripts/test_sensitivity.py -v
python3 -B scripts/test_custom.py -v
```

- `npm test`: 74 named JS tests, including independently enumerated 6,000 random networks and 21,952 exhaustive interval triples, 32 network fixtures, 15 single-ledger fixtures, metamorphic controls, a 100-tank/1,000-transfer stress case and eight exact counterfactual-sensitivity tests and 45 explicit policy requirements mapped to six retained rule receipts.
- `npm run verify`: mounts copied immutable image bytes in an isolated temporary home, makes six actual local MCP search/get queries, checks full retrieved rule text against source cards, exports six redacted portable receipts, verifies/cites each, and reproduces all 32 network decisions. Rejects a modified image and pack pin. Defaults to a temporary output; use `node scripts/verify-pack.mjs ./fresh-proof` for fresh persisted results.
- `npm run test:receipts`: verifies six retained receipts and their cited bundle hashes; rejects altered query term, result root, hit object ID, pack pin and principal.
- `python3 -B scripts/check_certificate.py`: independently validates six feasible witnesses, three deficient cuts, one paired-meter conflict, and twenty-two invalid-evidence HOLD cases. Eight Python tests check that forged witnesses, cuts, local results, meter conflicts and bound digests are rejected even when a malicious result is rehashed.

Retained numerical audit is in `proof/audit-report.json`. To regenerate an audit to standard out, run `npm run audit --silent`. For the browser, `npm run build:preview` deterministically rebuilds the self-contained HTML. Optional browser integration test (requires an installed Chromium and Python Playwright, not runtime dependencies of the demo): `CHROMIUM_PATH=/path/to/chromium python3 -B scripts/test_preview.py`. The real-browser run compared all 32 fixture results with the CLI, slider at 19/20/21 kg, minimum hypothetical widening and bounded failure without changing the original, invalid JSON, edits, reset, result download and mobile layout, and observed no external network requests or page errors.

## Knolo evidence

**Image SHA-256:** `4d21d0dc4aee0b61ace465b23bf127903eee831b16ed441789b11d276cc5bf79`

**State root:** `sha256-bc00981fa1f877c05e55d0588bf6e2c473db4f3c2139740af222377f366c2e68`

Six original reusable rule cards under `skills/`: identity, units, local balance, completeness, paired transfer and joint feasibility. The skills-only image under `proof/skills.v5` was built/exported with an isolated home, no files, memory or transcripts. The export report omits only the machine-specific export path; actual image bytes are unchanged. Replay does not rebuild the image. Rule receipt verifies/cites are retained with the image and policy.

```sh
./node_modules/.bin/knolo verify proof/skills.v5
./node_modules/.bin/knolo receipt verify proof/network.receipt.json --pack proof/skills.v5
./node_modules/.bin/knolo receipt cite proof/network.receipt.json --pack proof/skills.v5
```

Repeat for identity, units, balance, evidence and transfer. Inspect `proof/network.verify.json`: `ok: true`, `record-and-replay`, `decision: allow`, `redactedCaller: true`. The cite object binds the bundle pin and digest. **Knolo receipts establish retrieval integrity, not the truth of inventory entries, mathematical correctness, or authorship.** The independent certificate verifier is separate evidence for these synthetic calculations.

## Scope, disclosure and rights

The original rule corpus, code, tests, synthetic fixtures and demo were created and tested by an AI coding assistant. Licensed under Apache-2.0, with the human entrant's public release authorization. No customer data, credentials, personal metadata, private memory, transcripts, or trading strategy are included. This is an instructional reconciliation tool, not a vessel operation, navigational, safety, regulatory or accounting compliance system. Actual observations, uncertainty bounds, physical suitability and legal compliance require independent expert review. An integer-kg witness establishes consistency within explicitly declared bounds only; it is not proof of actual fuel stock.

Upstream workflow documentation: [share and mount](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md), [portable receipt bundle](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md). The demo and solver are standalone original code; no upstream example code is bundled. Knolo packages are referenced as pinned dependencies.

### Review another synthetic JSON ledger with direct receipt evidence

```sh
npm run review -- ./new-review fixtures/review-example.json
python3 -B scripts/check_custom.py fixtures/review-example.json ./new-review
./node_modules/.bin/knolo receipt verify new-review/network.receipt.json --pack proof/skills.v5
```

The new local output directory contains a custom report, the exact SHA-256 of the supplied JSON bytes, all six newly retrieved and verified rule receipts, and its own mathematical certificate. Only the six fixed public rule identifiers are queried; the input rows are never copied into a Knolo query or remote service. The independent Python checker reconstructs the model from the exact input and checks the math; it also invokes official Knolo CLI verify/cite for all six generated receipts and verifies citation hashes. The explicit CLI example lets a reviewer inspect one receipt directly. For a different case, supply its own local JSON file and a new output directory. Output directories are not overwritten. The synthetic custom example deliberately reproduces the 14 kg cut. `python3 -B scripts/test_custom.py -v` checks the custom flow, input mutation and altered mathematical certificate, plus refusal to overwrite.

### Mathematical sensitivity, not a record correction

The optional diagnostic asks whether **only one theoretical upper interval bound** could be widened enough for the mathematical model to become consistent, while all original ledger observations stay unchanged. It is not a request to change evidence, a physical transfer recommendation, or a method of correcting real inventory.

For the balanced-total four-tank example, widening just the D → B bound by 14 kg (upper bound 6 → 20) admits a feasible witness. At 13 kg widening, a deficient cut still proves infeasibility. Because adding room to a single upper bound is monotone, these two certificates prove the least integer increase in this hypothetical problem. Widening A → B by up to 1,000 kg does not make the provided model feasible; that bounded query does not make a claim about all conceivable changes. Results remain explicitly separate from the original audit, and the original input is not modified.

Run npm run sensitivity --silent to regenerate the four synthetic diagnostics, then python3 -B scripts/check_sensitivity.py to independently reconstruct the unchanged transfer graph, apply only the hypothetical one-bound expansion, and verify both minimality certificates. Five additional Python tests reject incomplete retained diagnostics, false minima, forged witnesses and forged cuts. The same optional diagnostic is available in the offline browser preview. It uses the six existing retrieved rules for the base review; it does not pretend a new receipt certifies the counterfactual.

The machine-readable policy coverage matrix (fixtures/rule-coverage.json) names the specific expected reason or numerical outcome for 45 requirement checks across all six rules. The automated test verifies each case and the matching retained receipt reference. The matrix makes it possible to review the intended behavior rather than merely count pass/fail results.

See [the retained sensitivity screenshot](proof/preview-sensitivity.png) for the diagnostic output from the actual browser run.

Mathematical references for the standard reduction and certificate criterion (the maritime application, data and implementation are original): Cornell CS 4820, [Circulation with demands and lower bounds](https://www.cs.cornell.edu/courses/cs4820/2021sp/lectures/notes/cs4820-2021-03-26.pdf#page=2) and [reduction to max flow](https://www.cs.cornell.edu/courses/cs4820/2021sp/lectures/notes/cs4820-2021-03-24.pdf#page=7); MIT OpenCourseWare, [Max-Flow Min-Cut Theorem](https://ocw.mit.edu/courses/18-200-principles-of-discrete-applied-mathematics-spring-2024/resources/18200-lecture-15-version-2_mp4/).
