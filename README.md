# Rubik's Cube solver — make.fun bounty rubiks-cube-solver-01-run-20261129

A 3x3x3 solver built on Herbert Kociemba's two-phase algorithm (the
published method behind Cube Explorer, kociemba and min2phase, which the
competition's rules name). One program answers all 10 instances of a set
in a single run.

## Files

- `main.ts` — entrypoint: reads every `cube.txt` under the input dir,
  solves each cube, writes `solution.txt` under the output dir. Never
  throws; an instance that fails gets an empty answer so one bad cube
  cannot sink the other nine.
- `solver.mjs` — the whole solver: cubie model, Kociemba coordinates,
  move + pruning tables, two-phase search, node-budget driver.
- `LICENSE` — MIT (the kit starter's licence text).
- `.makefun/owner.json` — claim file naming the payout wallet.

## Method

Phase 1 brings the cube into the subgroup G1 (oriented corners/edges,
slice edges in the slice) with an iterative-deepening search over the
twist (2187), flip (2048) and slice (495) coordinates, pruned by the
combined slice+twist and slice+flip tables. Phase 2 finishes inside G1
over the corner-permutation (20160), edge-permutation (20160) and slice
permutation (24) coordinates with the corner-parity bit, pruned by the
combined tables. The driver finds a first solution of at most 22 moves,
then keeps searching for shorter ones until its node budget is spent.

The 60-second wall is budgeted by NODE COUNT, never by the clock: the
program reads no clock, no environment value and no randomness, so two
executions on the same set write the same bytes. The whole set shares
one budget of 400,000,000 nodes (40M per cube on average), with
unspent shares flowing to the cubes after them and a second round
spending what is left on the longest solutions.

## Practice-set results (kit's scorer, 10 cubes, par 14–16)

| instance | moves | par | points |
|----------|-------|-----|--------|
| i001 | 16 | 14 | 812.5 |
| i002 | 20 | 15 | 650.0 |
| i003 | 19 | 14 | 634.3 |
| i004 | 21 | 14 | 555.6 |
| i005 | 19 | 16 | 767.3 |
| i006 | 20 | 14 | 592.0 |
| i007 | 20 | 14 | 592.0 |
| i008 | 19 | 15 | 698.6 |
| i009 | 20 | 16 | 712.0 |
| i010 | 20 | 15 | 650.0 |

Score **666,433** of 1,000,000, all 10 answered, in about 20 seconds of
CPU (roughly 30 seconds wall on this shared VM) — against the house
baseline's 564,967 (21–22 moves per cube). The scored set is drawn after the
deadline, so these numbers are a practice-set measurement only.

## Local run

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

or with the kit's grader:

```sh
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot <this repo> --driver docker
```
