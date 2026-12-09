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

## Z3 over the real «if A then B» rules (rules-z3.mjs)

The pilot above proves a hand-made model. `rules-z3.mjs` reads the rules the core already runs (`when`/`then` of DNA 2.29, the same objects, no copy) and asks Z3 three questions about a **set** of rules:

- **conflict**: can one row satisfy all of them? `UNSAT` is a hard fact; Z3's core names the rules that contradict each other.
- **redundant**: is a rule already implied by the others (so it can go)?
- **neverFires**: can a rule's `when` ever be true while the others hold? If not, the rule is dead.

It sees the rules, **not the schema**: `OK` means only that the rules do not contradict each other, not that a valid file exists. Anything that is not `when`/`then` (`ref`, `reachable`, `sum`, `unique`) is `UNSUPPORTED`, never guessed.

Run on the 11 Kinds of the games pack that declare a `ruleSet` (keepforge 0.233.0): **26 rules read, 4 `UNSUPPORTED` (`ref`), no conflict, nothing redundant, nothing dead.** A clean bill of health, not a bug found. `rules-z3.test.mjs` (6 tests) covers the three questions, a forced contradiction, the same pair without the forcing rule (no false alarm), and `isNot`/`in`/`nonEmpty`/`atLeastOne`.

Not claimed: that the rules are the owner's intention, or that the schema leaves any valid file. Lean is untouched by this step.

## EconomyRule: the original idea, back (economy-z3.mjs)

A rule of the game's economy as DATA: parameters, preconditions, an effect and **claims** to prove, plus **mutants**
(wrong effects that a claim must reject, or the proof is vacuous). Z3 proves each claim for every natural number;
a mutant that survives makes `ok` false. First case: Mar Sem Fim's `Pier.sellTotal`
(`pier-sell-total.economy.dna.yaml`): «the bonus never lowers the price» and «selling in two parts never pays more»
are PROVEN; rounding up and an 85% rate are REJECTED with a counterexample.

Claim: the MODEL (exact integers). Not the Luau (doubles). Lean for this fragment: not yet (the shell-purchase pilot
above runs Lean 4 and Z3; Lean is installed on the author's machine, so the older note «Lean not run» no longer holds).
