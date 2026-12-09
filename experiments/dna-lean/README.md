# DNA × Lean pilot: the shell purchase

An **isolated experiment**. It is not part of the DNA core, touches no exporter and changes no existing file. It comes from a four-member roundtable (09/12/2026) and the owner's approval of its seven recommendations.

## What it does

One rule, written as data in a tiny typed fragment (`dna-expr/0`: naturals, named variables, `add`, truncated `sub`, `le`, `eq`):

> If `price ≤ balance`, then `remaining + price = balance`, where `remaining = balance - price`.

`verify.mjs` checks the file, generates Lean, runs **Lean** (when installed) and **Z3** (npm `z3-solver`, a dev dependency of this folder only) and writes a JSON report with the five statuses `PROVEN`, `DISPROVEN`, `UNKNOWN`, `UNSUPPORTED`, `ERROR`.

- `purchase.dna.yaml`: the correct model, with a boundary case (`balance = price`) and a free purchase.
- `purchase-wrong.dna.yaml`: the mutant (`remaining = balance`, the price is never debited). It **must** be rejected.

```
npm install        # inside experiments/dna-lean (afterwards, at the repo root: npm ci && npm run assets;
                   # the nested install prunes the root's generated links and the `.lib` of the tools)
npm test           # node --test verify.test.mjs
node verify.mjs    # report for both models
```

## The rules against cheating

- The theorem statement is generated from the DNA file and fixed by hash; a changed statement (weaker claim, extra premise) is refused.
- `sorry`, `admit`, `axiom`, `native_decide`, `unsafe`, `implemented_by`, `extern`, `set_option` and any import but `Init` are refused.
- `PROVEN` from Lean needs the kernel to accept the file **and** `#print axioms` to list only `propext`, `Classical.choice`, `Quot.sound` (Lean's own foundation: even `Nat.sub_add_cancel` and `omega` use `propext`, found by running it: an empty list is not reachable). Any other axiom (`sorryAx`, `*_native`, a custom one) is `ERROR`.
- `DISPROVEN` needs a counterexample **replayed by a concrete evaluator** that fails the property. A solver answer alone is not enough. When the search fails, the answer is `UNKNOWN`, never a verdict.
- A precondition nobody can satisfy (vacuous) is `UNKNOWN`, not a proof.

## What was actually run

- **Z3 and the generator: run** (`npm test`, 11 tests pass; `node verify.mjs` gives `PROVEN` for the correct model and `DISPROVEN` with `balance=1, price=1` for the mutant).
- **Lean: NOT run in this repository's environment.** `lean` was not installed and was not downloaded. The Lean files are generated, the policy and axiom handling are tested against a stand-in binary that prints what Lean prints, but **no Lean kernel has accepted these files yet.** Until someone runs `node verify.mjs` with `lean` v4.36.0 on the PATH (`lean-toolchain` pins it), the `lean` row of the report says `ERROR: lean-not-installed` and nothing here is a Lean proof.

## What is NOT claimed

- That any game is verified, or that the Luau code that spends shells follows this model. A Luau number is a double; Lean's `Nat` is not. The report says `implementationVerified: false`.
- That the rule is what the owner meant. A true theorem can describe the wrong rule; that stays a human review.
- That DNA «does formal verification». Nothing here is announced publicly.

## Limits

The fragment covers one transition. `INVENTORY.md` measured it against today's Kind rules: **0%** fit as it stands (25% with small extensions), so the grammar must change before any `rules:` field reaches the core.
