// rubiks-cube-solver-01 entry: a 3x3x3 solver built on Herbert Kociemba's
// two-phase algorithm (the published method behind Cube Explorer, kociemba
// and min2phase, which the competition's rules name). Phase 1 brings the
// cube into the subgroup G1 (oriented corners/edges, slice edges in the
// slice) with an iterative-deepening search over the twist/flip/slice
// coordinates; phase 2 finishes inside G1 over the corner/edge/slice
// permutation coordinates. The driver finds a first solution of at most 22
// moves, then keeps searching for shorter ones until its node budget is
// spent. Everything here is written for this entry: the cube model follows
// the competition's own facelet specification (kit file
// program/generator/subject/cube.mjs, shared by the generator and the
// checker), the coordinates, tables and search are implemented from the
// algorithm's published description.
//
// Determinism: every budget is a NODE COUNT. The program never reads the
// wall clock, the environment, or any randomness, so two executions on the
// same set write the same bytes. The 60-second wall is budgeted by nodes,
// not by time.

export const FACES = 'URFDLB';

// Corners URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB; edges UR, UF, UL, UB, DR,
// DF, DL, DB, FR, FL, BL, BR.
const URF = 0, UFL = 1, ULB = 2, UBR = 3, DFR = 4, DLF = 5, DBL = 6, DRB = 7;
const UR = 0, UF = 1, UL = 2, UB = 3, DR = 4, DF = 5, DL = 6, DB = 7,
  FR = 8, FL = 9, BL = 10, BR = 11;

// The facelet string (cube.txt) is Kociemba's: 54 letters, faces in the
// order U, R, F, D, L, B, nine facelets each, read row by row as the face
// is seen from outside with U up for R, F, L and B, F at the bottom of U's
// picture and F at the top of D's. Each letter names the face whose centre
// colour the facelet has, so the solved cube is U*9 R*9 F*9 D*9 L*9 B*9.
const f = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [f('U', 9), f('R', 1), f('F', 3)], [f('U', 7), f('F', 1), f('L', 3)],
  [f('U', 1), f('L', 1), f('B', 3)], [f('U', 3), f('B', 1), f('R', 3)],
  [f('D', 3), f('F', 9), f('R', 7)], [f('D', 1), f('L', 9), f('F', 7)],
  [f('D', 7), f('B', 9), f('L', 7)], [f('D', 9), f('R', 9), f('B', 7)],
];
const EDGE_FACELET = [
  [f('U', 6), f('R', 2)], [f('U', 8), f('F', 2)], [f('U', 4), f('L', 2)], [f('U', 2), f('B', 2)],
  [f('D', 6), f('R', 8)], [f('D', 2), f('F', 8)], [f('D', 4), f('L', 8)], [f('D', 8), f('B', 8)],
  [f('F', 6), f('R', 4)], [f('F', 4), f('L', 6)], [f('B', 6), f('L', 4)], [f('B', 4), f('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// The six face turns as cubie permutations and orientation changes. A move
// number is face*3 + power: power 0 a quarter turn, 1 a half turn, 2 a
// counter-clockwise quarter turn. Each entry says, for every cubie slot,
// which cubie moves there and what orientation it gains.
const BASIC = [
  { cp: [UBR, URF, UFL, ULB, DFR, DLF, DBL, DRB], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UB, UR, UF, UL, DR, DF, DL, DB, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [DFR, UFL, ULB, URF, DRB, DLF, DBL, UBR], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [FR, UF, UL, UB, BR, DF, DL, DB, DR, FL, BL, UR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [UFL, DLF, ULB, UBR, URF, DFR, DBL, DRB], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [UR, FL, UL, UB, DR, FR, DL, DB, UF, DF, BL, BR], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [URF, UFL, ULB, UBR, DLF, DBL, DRB, DFR], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UR, UF, UL, UB, DF, DL, DB, DR, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, ULB, DBL, UBR, DFR, UFL, DLF, DRB], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [UR, UF, BL, UB, DR, DF, FL, DB, FR, UL, DL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, UFL, UBR, DRB, DFR, DLF, ULB, DBL], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [UR, UF, UL, BR, DR, DF, DL, BL, FR, FL, UB, DB], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

export const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

export function parseMoves(text) {
  const out = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}

// A cube in cubie form: cp/co (8 corners), ep/eo (12 edges). A slot holds
// the cubie currently there; the orientation is the twist of that cubie
// relative to its slot.
export function solvedCube() {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
}

export function cloneCube(c) {
  return { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() };
}

// Multiply the cube by one basic face turn, in place: new[slot] =
// old[move[slot]] with the move's orientation added.
function multiplyBasic(c, face) {
  const b = BASIC[face];
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let to = 0; to < 8; to++) {
    const from = b.cp[to];
    cp[to] = c.cp[from];
    co[to] = (c.co[from] + b.co[to]) % 3;
  }
  for (let to = 0; to < 12; to++) {
    const from = b.ep[to];
    ep[to] = c.ep[from];
    eo[to] = (c.eo[from] + b.eo[to]) % 2;
  }
  c.cp = cp; c.co = co; c.ep = ep; c.eo = eo;
}

export function applyMove(c, m) {
  const face = (m / 3) | 0;
  const times = (m % 3) + 1;
  for (let k = 0; k < times; k++) multiplyBasic(c, face);
}

export function applyMoves(c, moves) {
  for (const m of moves) applyMove(c, m);
  return c;
}

export function isSolved(c) {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

export function toFacelets(c) {
  const out = new Array(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++)
    out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++)
    out[EDGE_FACELET[i][(n + c.eo[i]) % 2]] = EDGE_COLOR[c.ep[i]][n];
  return out.join('');
}

export function fromFacelets(s) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = solvedCube();
  const seenC = new Set();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j;
    c.co[i] = ori;
  }
  const seenE = new Set();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) {
      j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
      o = 1;
    }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j;
    c.eo[i] = o;
  }
  if (toFacelets(c) !== s) return null;
  return c;
}

// ---------------------------------------------------------------------------
// Coordinates (Kociemba's system). Each coordinate is a number naming one
// aspect of the cube; a move table maps (coordinate, move) to the new
// coordinate, and a pruning table maps a coordinate to a lower bound on the
// moves still needed. The solved cube has every coordinate 0, so every
// pruning BFS roots at 0. A `set` writes a coordinate into a cube (other
// cubies -1 where the coordinate does not track them); a `get` reads it
// back. set/get are inverses on each coordinate's range, which the tests
// check exhaustively.
// ---------------------------------------------------------------------------

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3991680, 479001600];
const CNK = [];
for (let n = 0; n <= 12; n++) {
  CNK.push([]);
  for (let k = 0; k <= 12; k++) CNK[n][k] = (k < 0 || k > n) ? 0 : (k === 0 || k === n ? 1 : CNK[n - 1][k - 1] + CNK[n - 1][k]);
}
const choose = (n, k) => (k < 0 || k > n || n < 0) ? 0 : CNK[n][k];

// Factorial-number-system rank of a permutation of 0..n-1.
function permRank(p) {
  let rank = 0;
  for (let i = 0; i < p.length; i++) {
    let c = 0;
    for (let j = i + 1; j < p.length; j++) if (p[j] < p[i]) c++;
    rank += c * FACT[p.length - 1 - i];
  }
  return rank;
}

function permUnrank(rank, n, out) {
  const avail = [];
  for (let i = 0; i < n; i++) avail.push(i);
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const idx = (rank / f) | 0;
    out[i] = avail[idx];
    avail.splice(idx, 1);
    rank %= f;
  }
  return out;
}

// Rank of the sorted positions p[0..k-1] of k tracked cubies among n slots:
// sum of C(p[i], i+1). The solved positions give 0.
function posRank(p) {
  let rank = 0;
  for (let i = 0; i < p.length; i++) rank += choose(p[i], i + 1);
  return rank;
}

// Inverse of posRank: the positions whose rank is `rank`.
function posUnrank(rank, k, n, out) {
  for (let i = k - 1; i >= 0; i--) {
    let p = i;
    while (choose(p + 1, i + 1) <= rank) p++;
    out[i] = p;
    rank -= choose(p, i + 1);
  }
  return out;
}

// Corner orientation as a base-3 number over the first 7 corners (0..2186).
function twistOf(co) {
  let t = 0;
  for (let i = 0; i <= 6; i++) t = 3 * t + co[i];
  return t;
}
function setTwist(t, co) {
  let sum = 0;
  for (let i = 6; i >= 0; i--) { co[i] = t % 3; sum += co[i]; t = (t / 3) | 0; }
  co[7] = (3 - (sum % 3)) % 3;
}

// Edge orientation as a base-2 number over the first 11 edges (0..2047).
function flipOf(eo) {
  let t = 0;
  for (let i = 0; i <= 10; i++) t = 2 * t + eo[i];
  return t;
}
function setFlip(t, eo) {
  let sum = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = t & 1; sum += eo[i]; t >>= 1; }
  eo[11] = sum % 2;
}

// Slice: the positions of the four middle-slice edges (values 8..11) among
// the 12 edge slots, ranked 0..494 with the rank counted from the far end
// so the solved cube (slice edges in slots 8..11) has rank 0; plus the
// order of those four edges inside their slots (0..23). Index = rank*24 +
// order, 0..11879.
function sliceOf(ep) {
  const p = [];
  for (let i = 0; i < 12; i++) if (ep[i] >= 8) p.push(i);
  // Count positions from the far end: q[i] = 11 - p[3-i], ascending.
  const q = [11 - p[3], 11 - p[2], 11 - p[1], 11 - p[0]];
  const rank = posRank(q);
  const order = permRank([ep[p[0]] - 8, ep[p[1]] - 8, ep[p[2]] - 8, ep[p[3]] - 8]);
  return rank * 24 + order;
}
function setSlice(idx, ep) {
  const rank = (idx / 24) | 0;
  const order = idx % 24;
  const q = [0, 0, 0, 0];
  posUnrank(rank, 4, 12, q);
  const p = [11 - q[3], 11 - q[2], 11 - q[1], 11 - q[0]];
  const v = [0, 0, 0, 0];
  permUnrank(order, 4, v);
  let next = 0;
  for (let i = 0; i < 12; i++) {
    const k = p.indexOf(i);
    ep[i] = k >= 0 ? 8 + v[k] : next++;
  }
}

// Corner permutation of URF..DLF (values 0..5) among the 8 corner slots:
// rank of their positions (0..27) times 720 plus the factorial rank of
// their order (0..719). Index 0..20159.
function corner6Of(cp) {
  const p = [];
  for (let i = 0; i < 8; i++) if (cp[i] < 6) p.push(i);
  const order = permRank(p.map((slot) => cp[slot]));
  return posRank(p) * 720 + order;
}
function setCorner6(idx, cp) {
  const rank = (idx / 720) | 0;
  const order = idx % 720;
  const p = [0, 0, 0, 0, 0, 0];
  posUnrank(rank, 6, 8, p);
  const v = [0, 0, 0, 0, 0, 0];
  permUnrank(order, 6, v);
  for (let i = 0; i < 8; i++) cp[i] = -1;
  for (let k = 0; k < 6; k++) cp[p[k]] = v[k];
  let next = 6;
  for (let i = 0; i < 8; i++) if (cp[i] === -1) cp[i] = next++;
}

// Edge permutation of UR..DF (values 0..5) among the 12 edge slots: same
// shape as corner6, index 0..20159 on the states the solver reaches (the
// six edges in the U/D slots, which is exactly the G1 states; the rank's
// full range is 0..923, so a general cube's index can be larger, but the
// solver only ever reads this coordinate on G1 states, where it is
// 0..20159).
function edge6Of(ep) {
  const p = [];
  for (let i = 0; i < 12; i++) if (ep[i] >= 0 && ep[i] < 6) p.push(i);
  const order = permRank(p.map((slot) => ep[slot]));
  return posRank(p) * 720 + order;
}
function setEdge6(idx, ep) {
  const rank = (idx / 720) | 0;
  const order = idx % 720;
  const p = [0, 0, 0, 0, 0, 0];
  posUnrank(rank, 6, 12, p);
  const v = [0, 0, 0, 0, 0, 0];
  permUnrank(order, 6, v);
  for (let i = 0; i < 12; i++) ep[i] = -1;
  for (let k = 0; k < 6; k++) ep[p[k]] = v[k];
}

// Edge permutation of UR..UL (values 0..2) among the 12 slots: rank of
// their positions (0..219) times 6 plus the factorial rank of their order
// (0..5). Index 0..1319.
function edge3Of(ep, lo) {
  const p = [];
  for (let i = 0; i < 12; i++) if (ep[i] >= lo && ep[i] < lo + 3) p.push(i);
  const order = permRank(p.map((slot) => ep[slot] - lo));
  return posRank(p) * 6 + order;
}
function setEdge3(idx, ep, lo) {
  const rank = (idx / 6) | 0;
  const order = idx % 6;
  const p = [0, 0, 0];
  posUnrank(rank, 3, 12, p);
  const v = [0, 0, 0];
  permUnrank(order, 3, v);
  for (let i = 0; i < 12; i++) ep[i] = -1;
  for (let k = 0; k < 3; k++) ep[p[k]] = lo + v[k];
}

// Corner parity: a quarter turn is a 4-cycle of corners (odd), a half turn
// is even, so the parity bit flips exactly on quarter turns.
const parityAfter = (parity, m) => (m % 3 === 1 ? parity : parity ^ 1);

// ---------------------------------------------------------------------------
// Move tables + pruning tables (built once, at first use).
// ---------------------------------------------------------------------------

// The 18 moves as composed cubie transforms, built by applying the basic
// face turn the right number of times to an identity cube.
const MOVE = [];
for (let m = 0; m < 18; m++) {
  const c = solvedCube();
  const face = (m / 3) | 0;
  const times = (m % 3) + 1;
  for (let k = 0; k < times; k++) multiplyBasic(c, face);
  MOVE.push({ cp: c.cp, co: c.co, ep: c.ep, eo: c.eo });
}

// Apply composed move m to a cube, in place (same shape as multiplyBasic,
// but for a quarter/half/counter turn in one step).
function applyComposed(c, m) {
  const mv = MOVE[m];
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let to = 0; to < 8; to++) {
    const from = mv.cp[to];
    cp[to] = from < 0 ? -1 : c.cp[from];
    co[to] = from < 0 ? 0 : (c.co[from] + mv.co[to]) % 3;
  }
  for (let to = 0; to < 12; to++) {
    const from = mv.ep[to];
    ep[to] = from < 0 ? -1 : c.ep[from];
    eo[to] = from < 0 ? 0 : (c.eo[from] + mv.eo[to]) % 2;
  }
  c.cp = cp; c.co = co; c.ep = ep; c.eo = eo;
}

// Phase-2 moves: quarter turns of U and D, half turns of R, L, F, B.
// These are exactly the moves that keep a G1 cube in G1.
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];

let TABLES = null;

function buildMoveTable(size, setFn, getFn, numMoves, moves) {
  const table = new Int32Array(size * numMoves);
  const c = solvedCube();
  for (let i = 0; i < size; i++) {
    setFn(i, c);
    for (let j = 0; j < numMoves; j++) {
      const d = cloneCube(c);
      applyComposed(d, moves[j]);
      table[i * numMoves + j] = getFn(d);
    }
  }
  return table;
}

function buildTables() {
  if (TABLES) return TABLES;
  const ALL18 = Array.from({ length: 18 }, (_, m) => m);

  // Coordinate move tables. The get/set closures adapt each coordinate to
  // the (index, cube) shape buildMoveTable expects.
  const twistMove = buildMoveTable(2187,
    (i, c) => { c.cp = [0, 1, 2, 3, 4, 5, 6, 7]; setTwist(i, c.co); },
    (c) => twistOf(c.co), 18, ALL18);
  const flipMove = buildMoveTable(2048,
    (i, c) => { c.ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; setFlip(i, c.eo); },
    (c) => flipOf(c.eo), 18, ALL18);
  const sliceMove = buildMoveTable(11880,
    (i, c) => { setSlice(i, c.ep); c.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; },
    (c) => sliceOf(c.ep), 18, ALL18);
  const corner6Move = buildMoveTable(20160,
    (i, c) => { setCorner6(i, c.cp); c.co = [0, 0, 0, 0, 0, 0, 0, 0]; },
    (c) => corner6Of(c.cp), 18, ALL18);
  const edge6Move = buildMoveTable(20160,
    (i, c) => { setEdge6(i, c.ep); c.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; },
    (c) => edge6Of(c.ep), 18, ALL18);
  const edge3aMove = buildMoveTable(1320,
    (i, c) => { setEdge3(i, c.ep, 0); c.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; },
    (c) => edge3Of(c.ep, 0), 18, ALL18);
  const edge3bMove = buildMoveTable(1320,
    (i, c) => { setEdge3(i, c.ep, 3); c.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; },
    (c) => edge3Of(c.ep, 3), 18, ALL18);

  // Phase-2 move tables (10 moves) for the permutation coordinates: the
  // phase-2 search only ever applies these moves to G1 states, where the
  // coordinates stay inside their ranges.
  const corner6Move2 = buildMoveTable(20160,
    (i, c) => { setCorner6(i, c.cp); c.co = [0, 0, 0, 0, 0, 0, 0, 0]; },
    (c) => corner6Of(c.cp), 10, MOVES2);
  const edge6Move2 = buildMoveTable(20160,
    (i, c) => { setEdge6(i, c.ep); c.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; },
    (c) => edge6Of(c.ep), 10, MOVES2);
  const sliceMove2 = buildMoveTable(11880,
    (i, c) => { setSlice(i, c.ep); c.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; },
    (c) => sliceOf(c.ep), 10, MOVES2);

  // Merge: the UR..DF coordinate of a G1 cube from its UR..UL and UB..DF
  // coordinates. On a G1 cube the six UR..DF edges all sit in the U/D
  // slots (0..7), so both three-edge coordinates are under 336 and the
  // merge only has to look at slots 0..7. Pairs that cannot occur on a
  // G1 cube stay -1.
  const merge = new Int32Array(336 * 336).fill(-1);
  {
    const a = solvedCube();
    const b = solvedCube();
    for (let x = 0; x < 336; x++) {
      for (let y = 0; y < 336; y++) {
        setEdge3(x, a.ep, 0);
        setEdge3(y, b.ep, 3);
        let bad = false;
        for (let i = 0; i < 8; i++) {
          if (a.ep[i] !== -1) {
            if (b.ep[i] !== -1) { bad = true; break; }
            b.ep[i] = a.ep[i];
          }
        }
        if (!bad) merge[x * 336 + y] = edge6Of(b.ep);
      }
    }
  }

  // Pruning tables. The phase-1 tables combine the slice with the twist
  // and the flip, which prunes far harder than either coordinate alone.
  // The phase-2 tables combine the slice permutation with the corner and
  // edge permutations, each with the corner-parity bit (a quarter turn
  // flips it, a half turn does not). A combined transition is a function
  // of (index, move), so the BFS below takes one.
  //
  // Note the representatives: the slice positions after a move depend
  // only on the slice positions, not on the slice edges' order, so the
  // phase-1 transition reads the slice move table at permutation 0; and
  // a phase-2 move keeps the slice edges in the slice, so a G1 state's
  // slice coordinate stays 0 and the phase-2 transition reads the slice
  // move table at slice 0.
  const sliceOfMove = (slice, m) => (sliceMove[(slice * 24) * 18 + m] / 24) | 0;
  const sliceTwistPrun = buildCombinedPruning(495 * 2187, (i, m) => {
    const slice = i % 495;
    const twist = (i / 495) | 0;
    return twistMove[twist * 18 + m] * 495 + sliceOfMove(slice, m);
  }, ALL18);
  const sliceFlipPrun = buildCombinedPruning(495 * 2048, (i, m) => {
    const slice = i % 495;
    const flip = (i / 495) | 0;
    return flipMove[flip * 18 + m] * 495 + sliceOfMove(slice, m);
  }, ALL18);
  const slicePermOfMove2 = (sperm, j) => sliceMove2[sperm * 10 + j] % 24;
  const sliceCornerParityPrun = buildCombinedPruning(24 * 20160 * 2, (i, j) => {
    const parity = i % 2;
    const sperm = ((i / 2) | 0) % 24;
    const corner6 = ((i / 2 / 24) | 0);
    const m = MOVES2[j];
    return (corner6Move2[corner6 * 10 + j] * 24 + slicePermOfMove2(sperm, j)) * 2 + parityAfter(parity, m);
  }, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const sliceEdgeParityPrun = buildCombinedPruning(24 * 20160 * 2, (i, j) => {
    const parity = i % 2;
    const sperm = ((i / 2) | 0) % 24;
    const edge6 = ((i / 2 / 24) | 0);
    const m = MOVES2[j];
    return (edge6Move2[edge6 * 10 + j] * 24 + slicePermOfMove2(sperm, j)) * 2 + parityAfter(parity, m);
  }, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

  TABLES = {
    twistMove, flipMove, sliceMove, corner6Move, edge6Move, edge3aMove, edge3bMove,
    corner6Move2, edge6Move2, sliceMove2, merge,
    sliceTwistPrun, sliceFlipPrun, sliceCornerParityPrun, sliceEdgeParityPrun,
  };
  return TABLES;
}

// Queue BFS over a combined coordinate: `next(index, move)` gives the
// successor index, `moves` lists the move slots to try. Unreachable
// entries stay -1 (the searches treat -1 as "no bound", never as 0).
function buildCombinedPruning(size, next, moves) {
  const prun = new Int8Array(size).fill(-1);
  const queue = new Int32Array(size);
  prun[0] = 0;
  queue[0] = 0;
  let head = 0, tail = 1;
  while (head < tail) {
    const cur = queue[head++];
    const d = prun[cur] + 1;
    for (let j = 0; j < moves.length; j++) {
      const nxt = next(cur, moves[j]);
      if (nxt >= 0 && nxt < size && prun[nxt] < 0) {
        prun[nxt] = d;
        queue[tail++] = nxt;
      }
    }
  }
  return prun;
}

export function tablesForTest() { return buildTables(); }

// ---------------------------------------------------------------------------
// The search. Budgets are NODE COUNTS only (never the clock).
// ---------------------------------------------------------------------------

// Opposite face of each face (U<->D, R<->L, F<->B).
const OPPOSITE = [3, 4, 5, 0, 1, 2];
// A phase-2 move is one of the 10 G1 moves; IN2 marks them by move number.
const IN2 = new Uint8Array(18);
for (const m of MOVES2) IN2[m] = 1;

// The moves allowed after a move of face `last` (6 = no previous move):
// never the same face twice running, and opposite faces only in the order
// U D, R L, F B, so the same pair of moves is never tried both ways round.
const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++) {
    if (last === 6 || (face !== last && !(last >= 3 && face === last - 3))) {
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
    }
  }
  return Int8Array.from(out);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let j = 0; j < MOVES2.length; j++) {
    const face = (MOVES2[j] / 3) | 0;
    if (last === 6 || (face !== last && !(last >= 3 && face === last - 3))) out.push(j);
  }
  return Int8Array.from(out);
});

const cornerParity = (cube) => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
};

// The shortest solution of `cube` the search finds within `maxLength`
// moves and `nodes` search nodes. With `first` it stops at its first
// solution (as a plain two-phase solver does); otherwise it goes on for
// shorter ones until the nodes are spent or the search space is
// exhausted. {moves, nodes, completed}: moves null when none fits, and
// completed true when the search ran to its end without hitting the cap
// (so no shorter solution exists within maxLength).
export function solve(cube, { maxLength = 22, nodes = Infinity, first = false } = {}) {
  const T = buildTables();
  const flip0 = flipOf(cube.eo);
  const twist0 = twistOf(cube.co);
  const frtobr0 = sliceOf(cube.ep);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const corner60 = corner6Of(cube.cp);
  const edge3a0 = edge3Of(cube.ep, 0);
  const edge3b0 = edge3Of(cube.ep, 3);

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  // A lower bound is 0 when its table has no entry (unreachable states
  // never arise in the search; 0 only ever weakens the bound, never
  // breaks it, and solved states are checked by coordinates directly).
  const lb1 = (flip, twist, slice) => {
    const a = T.sliceFlipPrun[flip * 495 + slice];
    const b = T.sliceTwistPrun[twist * 495 + slice];
    return Math.max(a < 0 ? 0 : a, b < 0 ? 0 : b);
  };
  const lb2 = (edge6, corner6, frtobr, parity) => {
    const sperm = frtobr % 24;
    const a = T.sliceEdgeParityPrun[(edge6 * 24 + sperm) * 2 + parity];
    const b = T.sliceCornerParityPrun[(corner6 * 24 + sperm) * 2 + parity];
    return Math.max(a < 0 ? 0 : a, b < 0 ? 0 : b);
  };

  function phase2(depth, togo, edge6, corner6, frtobr, parity, last) {
    if (++spent > nodes) { stop = true; return false; }
    if (togo === 0) return edge6 === 0 && corner6 === 0 && frtobr === 0;
    if (lb2(edge6, corner6, frtobr, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const j = next[k];
      const m = MOVES2[j];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1,
        T.edge6Move2[edge6 * 10 + j], T.corner6Move2[corner6 * 10 + j],
        T.sliceMove2[frtobr * 10 + j], parityAfter(parity, m), (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let corner6 = corner60;
    let frtobr = frtobr0;
    let parity = parity0;
    let edge3a = edge3a0;
    let edge3b = edge3b0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      corner6 = T.corner6Move[corner6 * 18 + m];
      frtobr = T.sliceMove[frtobr * 18 + m];
      parity = parityAfter(parity, m);
      edge3a = T.edge3aMove[edge3a * 18 + m];
      edge3b = T.edge3bMove[edge3b * 18 + m];
    }
    const edge6 = T.merge[edge3a * 336 + edge3b];
    if (edge6 < 0) return;
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = lb2(edge6, corner6, frtobr, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, edge6, corner6, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (first) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodes) { stop = true; return; }
    if (togo === 0) {
      // In G1 only when every phase-1 coordinate is 0; and the last
      // phase-1 move must not itself be a phase-2 move, so the same
      // solution is never split two ways.
      if (flip === 0 && twist === 0 && slice === 0 &&
          (depth === 0 || !IN2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (lb1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1,
        T.flipMove[flip * 18 + m], T.twistMove[twist * 18 + m],
        (T.sliceMove[(slice * 24) * 18 + m] / 24) | 0, (m / 3) | 0);
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodes), completed: !stop };
}

// Merge adjacent same-face moves (a safety net; the search's move order
// never produces them). Returns a new move list.
export function simplifyMoves(moves) {
  const stack = []; // [face, quarterTurns mod 4]
  for (const m of moves) {
    const face = (m / 3) | 0;
    const pow = (m % 3) + 1;
    if (stack.length && stack[stack.length - 1][0] === face) {
      const top = stack[stack.length - 1];
      top[1] = (top[1] + pow) % 4;
      if (top[1] === 0) stack.pop();
    } else {
      stack.push([face, pow]);
    }
  }
  return stack.map(([face, pow]) => face * 3 + (pow - 1));
}

function verifyMoves(cube, moves) {
  const c = cloneCube(cube);
  applyMoves(c, moves);
  return isSolved(c);
}

// Solve one cube. Returns {moves, length, nodes, completed} or
// {moves: null, ...} when no solution was found inside the budget.
export function solveCube(facelets, cubeBudget) {
  const cube = fromFacelets(facelets);
  if (cube === null) return { moves: null, length: 0, nodes: 0, completed: false };
  if (isSolved(cube)) return { moves: [], length: 0, nodes: 0, completed: true };
  buildTables();
  const r = solve(cube, { maxLength: 22, nodes: cubeBudget, first: false });
  if (r.moves === null) return { moves: null, length: 0, nodes: r.nodes, completed: r.completed };
  const simple = simplifyMoves(r.moves);
  const moves = verifyMoves(cube, simple) ? simple : (verifyMoves(cube, r.moves) ? r.moves : null);
  if (moves === null) return { moves: null, length: 0, nodes: r.nodes, completed: r.completed };
  return { moves, length: moves.length, nodes: r.nodes, completed: r.completed };
}

// Solve a whole set (cubes in sorted-id order), sharing one total node
// budget deterministically: each cube gets an equal share of what is left,
// and a cube whose search completes early leaves its unspent share for
// the cubes after it. A second round spends whatever is left on the
// longest solutions, one move shorter at a time. Returns an array of move
// lists (or null per cube) in input order.
export function solveAll(cubes, totalBudget) {
  buildTables();
  const out = new Array(cubes.length).fill(null);
  const lens = new Array(cubes.length).fill(0);
  let remaining = totalBudget;
  for (let i = 0; i < cubes.length; i++) {
    const share = Math.max(1, Math.floor(remaining / (cubes.length - i)));
    let result = null;
    try {
      result = solveCube(cubes[i].facelets, share);
    } catch (e) {
      result = null;
    }
    if (result !== null && result.moves !== null) {
      remaining -= result.nodes;
      out[i] = result.moves;
      lens[i] = result.length;
    } else {
      remaining -= share;
      // Fallback: a first-solution search with a small fixed budget, so
      // one hard cube never leaves an instance unanswered.
      try {
        const cube = fromFacelets(cubes[i].facelets);
        if (cube !== null && !isSolved(cube)) {
          const r2 = solve(cube, { maxLength: 22, nodes: 2000000, first: true });
          if (r2.moves !== null && verifyMoves(cube, r2.moves)) {
            out[i] = r2.moves;
            lens[i] = r2.moves.length;
          }
        } else if (cube !== null) {
          out[i] = [];
          lens[i] = 0;
        }
      } catch (e) { /* leave unanswered; main.ts writes an empty answer */ }
    }
    if (remaining < 0) remaining = 0;
  }
  // Second round: spend what is left shortening the longest solutions.
  if (remaining > 0) {
    const order = cubes.map((_, i) => i).sort((a, b) => lens[b] - lens[a] || a - b);
    for (const i of order) {
      if (remaining <= 0 || out[i] === null || lens[i] <= 0) continue;
      const share = Math.max(1, Math.floor(remaining / 2));
      let r = null;
      try {
        const cube = fromFacelets(cubes[i].facelets);
        if (cube !== null) r = solve(cube, { maxLength: lens[i] - 1, nodes: share, first: false });
      } catch (e) { r = null; }
      remaining -= r !== null ? r.nodes : share;
      if (r !== null && r.moves !== null) {
        const simple = simplifyMoves(r.moves);
        const cube = fromFacelets(cubes[i].facelets);
        if (verifyMoves(cube, simple)) { out[i] = simple; lens[i] = simple.length; }
        else if (verifyMoves(cube, r.moves)) { out[i] = r.moves; lens[i] = r.moves.length; }
      }
      if (remaining < 0) remaining = 0;
    }
  }
  return out;
}
