/* Reversi engine: rules, evaluation and computer player.
   No DOM access, so it can be tested outside the browser. */
var Reversi = (function () {
  'use strict';

  var EMPTY = 0, BLACK = 1, WHITE = -1;
  var INF = 1e9;
  var DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

  // Square values: corners are gold, squares next to an empty corner are poison.
  var WEIGHTS = [
    100, -20, 10,  5,  5, 10, -20, 100,
    -20, -50, -2, -2, -2, -2, -50, -20,
     10,  -2, -1, -1, -1, -1,  -2,  10,
      5,  -2, -1, -1, -1, -1,  -2,   5,
      5,  -2, -1, -1, -1, -1,  -2,   5,
     10,  -2, -1, -1, -1, -1,  -2,  10,
    -20, -50, -2, -2, -2, -2, -50, -20,
    100, -20, 10,  5,  5, 10, -20, 100
  ];

  // Squares touching a corner, mapped to that corner.
  var CORNER_OF = {
    1: 0, 8: 0, 9: 0,
    6: 7, 14: 7, 15: 7,
    48: 56, 49: 56, 57: 56,
    54: 63, 55: 63, 62: 63
  };

  function newBoard() {
    var b = [];
    for (var i = 0; i < 64; i++) b.push(EMPTY);
    b[27] = WHITE; b[28] = BLACK;
    b[35] = BLACK; b[36] = WHITE;
    return b;
  }

  // Squares that would be flipped if colour c played at idx.
  function flipsFor(b, idx, c) {
    if (b[idx] !== EMPTY) return [];
    var r0 = idx >> 3, c0 = idx & 7, out = [];
    for (var d = 0; d < 8; d++) {
      var dr = DIRS[d][0], dc = DIRS[d][1];
      var r = r0 + dr, col = c0 + dc, line = [];
      while (r >= 0 && r < 8 && col >= 0 && col < 8 && b[r * 8 + col] === -c) {
        line.push(r * 8 + col);
        r += dr; col += dc;
      }
      if (line.length && r >= 0 && r < 8 && col >= 0 && col < 8 && b[r * 8 + col] === c) {
        for (var k = 0; k < line.length; k++) out.push(line[k]);
      }
    }
    return out;
  }

  function canFlip(b, idx, c) {
    if (b[idx] !== EMPTY) return false;
    var r0 = idx >> 3, c0 = idx & 7;
    for (var d = 0; d < 8; d++) {
      var dr = DIRS[d][0], dc = DIRS[d][1];
      var r = r0 + dr, col = c0 + dc, n = 0;
      while (r >= 0 && r < 8 && col >= 0 && col < 8 && b[r * 8 + col] === -c) {
        n++; r += dr; col += dc;
      }
      if (n && r >= 0 && r < 8 && col >= 0 && col < 8 && b[r * 8 + col] === c) return true;
    }
    return false;
  }

  function legalMoves(b, c) {
    var moves = [];
    for (var i = 0; i < 64; i++) {
      if (b[i] !== EMPTY) continue;
      var f = flipsFor(b, i, c);
      if (f.length) moves.push({ idx: i, flips: f });
    }
    return moves;
  }

  function countMoves(b, c) {
    var n = 0;
    for (var i = 0; i < 64; i++) if (canFlip(b, i, c)) n++;
    return n;
  }

  // Returns a new board; the original is never modified.
  function apply(b, idx, c, flips) {
    var nb = b.slice();
    nb[idx] = c;
    for (var i = 0; i < flips.length; i++) nb[flips[i]] = c;
    return nb;
  }

  function count(b) {
    var black = 0, white = 0;
    for (var i = 0; i < 64; i++) {
      if (b[i] === BLACK) black++;
      else if (b[i] === WHITE) white++;
    }
    return { black: black, white: white, empty: 64 - black - white };
  }

  // Heuristic score from colour c's point of view.
  function evaluate(b, c) {
    var pos = 0, mine = 0, theirs = 0;
    for (var i = 0; i < 64; i++) {
      var v = b[i];
      if (v === EMPTY) continue;
      var w = WEIGHTS[i];
      var corner = CORNER_OF[i];
      if (corner !== undefined && b[corner] !== EMPTY) w = 3; // corner is taken, no longer dangerous
      if (v === c) { pos += w; mine++; } else { pos -= w; theirs++; }
    }
    var score = pos + 8 * (countMoves(b, c) - countMoves(b, -c));
    if (64 - mine - theirs <= 16) score += 4 * (mine - theirs);
    return score;
  }

  function finalScore(b, c) {
    var n = count(b);
    var diff = c === BLACK ? n.black - n.white : n.white - n.black;
    return diff * 1000;
  }

  function byWeight(a, b) { return WEIGHTS[b.idx] - WEIGHTS[a.idx]; }

  // Negamax with alpha-beta pruning. Score is from the point of view of c, who is to move.
  function negamax(b, c, depth, alpha, beta, passed) {
    var moves = legalMoves(b, c);
    if (moves.length === 0) {
      if (passed) return finalScore(b, c);
      return -negamax(b, -c, depth, -beta, -alpha, true);
    }
    if (depth <= 0) return evaluate(b, c);
    moves.sort(byWeight);
    var best = -INF;
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var s = -negamax(apply(b, m.idx, c, m.flips), -c, depth - 1, -beta, -alpha, false);
      if (s > best) best = s;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  // level: 'easy' | 'medium' | 'hard'. Returns {idx, flips} or null if no move.
  function chooseMove(b, c, level) {
    var moves = legalMoves(b, c);
    if (!moves.length) return null;
    if (moves.length === 1) return moves[0];

    var empties = count(b).empty;
    var depth, exactAt = 0, noise = 0;
    if (level === 'easy') { depth = 1; noise = 90; }
    else if (level === 'medium') { depth = 3; exactAt = 6; }
    else { depth = 5; exactAt = 8; }
    if (empties <= exactAt) depth = empties; // solve the endgame perfectly

    moves.sort(byWeight);
    var best = -INF, pool = [];
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var s = -negamax(apply(b, m.idx, c, m.flips), -c, depth - 1, -INF, INF, false);
      if (noise) s += Math.random() * noise;
      if (s > best + 1e-9) { best = s; pool = [m]; }
      else if (Math.abs(s - best) <= 1e-9) pool.push(m);
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  return {
    EMPTY: EMPTY, BLACK: BLACK, WHITE: WHITE,
    newBoard: newBoard, flipsFor: flipsFor, legalMoves: legalMoves,
    apply: apply, count: count, chooseMove: chooseMove, evaluate: evaluate
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Reversi;
