// rubiks-cube-solver-01 entry: read every cube.txt under the input dir,
// solve each cube, write solution.txt under the output dir.
//
// Run by the grader as: node /bot/main.ts  (Node 22, no network, 60 s for
// the whole set). Input/output dirs come from MAKEFUN_INPUT_DIR /
// MAKEFUN_OUTPUT_DIR, defaulting to /input and /output as the kit's starter
// does. Every instance is always answered (an empty solution on any failure)
// so one bad cube can never sink the other nine, and the program never
// throws: a run that crashes writes nothing at all.
//
// The solver is deterministic (node-count budgets only, no clock, no
// randomness), so two executions write the same bytes. The whole set
// shares one node budget (see solver.mjs); at the measured rate of about
// 20M nodes a second that is roughly 20 seconds of the 60-second wall,
// table build included.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { moveName, solveAll } from './solver.mjs';

// Total node budget for the whole set of 10 cubes. The solver shares it
// deterministically between the cubes; see solver.mjs and README.md.
const TOTAL_NODE_BUDGET = 400000000;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const ids = readdirSync(I).sort();
const cubes = [];
for (const id of ids) {
  let facelets = '';
  try {
    facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  } catch (e) {
    facelets = '';
  }
  cubes.push({ id, facelets });
}

let solutions = null;
try {
  solutions = solveAll(cubes, TOTAL_NODE_BUDGET);
} catch (e) {
  solutions = null;
}

for (let i = 0; i < cubes.length; i++) {
  const moves = solutions !== null && solutions[i] !== null ? solutions[i] : [];
  mkdirSync(join(O, cubes[i].id), { recursive: true });
  writeFileSync(join(O, cubes[i].id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
