/* Reversi UI: draws the board, handles clicks, turns, passes, undo and settings. */
(function () {
  'use strict';

  var R = Reversi;
  var BLACK = R.BLACK, WHITE = R.WHITE, EMPTY = R.EMPTY;
  var COLS = 'abcdefgh';

  function $(id) { return document.getElementById(id); }

  var boardEl = $('board'), statusEl = $('status'), recordEl = $('record');
  var undoBtn = $('btn-undo'), newBtn = $('btn-new'), hintsEl = $('hints');
  var sideYou = $('side-you'), sideCpu = $('side-cpu');
  var chipYou = $('chip-you'), chipCpu = $('chip-cpu');
  var countYou = $('count-you'), countCpu = $('count-cpu');

  // ---------- Saved settings and record ----------
  function load(key, defaults) {
    var out = {}, saved = null, k;
    for (k in defaults) out[k] = defaults[k];
    try { saved = JSON.parse(localStorage.getItem(key)); } catch (e) { saved = null; }
    if (saved && typeof saved === 'object') for (k in defaults) if (k in saved) out[k] = saved[k];
    return out;
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode: ignore */ }
  }

  var settings = load('reversi.settings.v1', { colour: 'black', level: 'medium', hints: true });
  var stats = load('reversi.stats.v1', { won: 0, lost: 0, drawn: 0 });

  // ---------- Game state ----------
  var board, turn, human, ai, last, history, over, busy, notice, finalText;
  var gen = 0; // bumped on new game / undo so stale timers do nothing

  // ---------- Board elements ----------
  var cells = [], discs = [];
  for (var i = 0; i < 64; i++) {
    var cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';
    cell.setAttribute('data-i', i);
    boardEl.appendChild(cell);
    cells.push(cell);
    discs.push(null);
  }

  function makeDisc(white) {
    var disc = document.createElement('span');
    disc.className = 'disc drop';
    var coin = document.createElement('span');
    coin.className = 'coin' + (white ? ' is-white' : '');
    var fb = document.createElement('span'); fb.className = 'face f-black';
    var fw = document.createElement('span'); fw.className = 'face f-white';
    coin.appendChild(fb); coin.appendChild(fw);
    disc.appendChild(coin);
    return disc;
  }

  function clearDiscs() {
    for (var i = 0; i < 64; i++) {
      if (discs[i]) { cells[i].removeChild(discs[i]); discs[i] = null; }
    }
  }

  // ---------- Drawing ----------
  function squareName(i) { return COLS.charAt(i & 7) + ((i >> 3) + 1); }

  function render() {
    var legal = {};
    if (!over && !busy && turn === human) {
      R.legalMoves(board, human).forEach(function (m) { legal[m.idx] = true; });
    }
    var showHints = settings.hints;

    for (var i = 0; i < 64; i++) {
      var v = board[i], cell = cells[i];
      if (v === EMPTY) {
        if (discs[i]) { cell.removeChild(discs[i]); discs[i] = null; }
      } else if (!discs[i]) {
        discs[i] = makeDisc(v === WHITE);
        cell.appendChild(discs[i]);
      } else {
        var coin = discs[i].firstChild;
        if (v === WHITE) coin.classList.add('is-white'); else coin.classList.remove('is-white');
      }
      var isLegal = !!legal[i];
      if (isLegal && showHints) cell.classList.add('legal'); else cell.classList.remove('legal');
      if (i === last) cell.classList.add('last'); else cell.classList.remove('last');

      var state = v === BLACK ? 'black disc' : v === WHITE ? 'white disc' : 'empty';
      cell.setAttribute('aria-label', squareName(i) + ', ' + state + (isLegal ? ', legal move' : ''));
    }

    var n = R.count(board);
    var you = human === BLACK ? n.black : n.white;
    var cpu = human === BLACK ? n.white : n.black;
    countYou.textContent = you;
    countCpu.textContent = cpu;
    chipYou.className = 'chip ' + (human === BLACK ? 'black' : 'white');
    chipCpu.className = 'chip ' + (human === BLACK ? 'white' : 'black');

    if (over) {
      sideYou.classList.remove('active'); sideCpu.classList.remove('active');
    } else {
      if (turn === human) sideYou.classList.add('active'); else sideYou.classList.remove('active');
      if (turn === ai) sideCpu.classList.add('active'); else sideCpu.classList.remove('active');
    }

    var text;
    if (over) text = finalText;
    else if (notice) text = notice;
    else if (turn === human) text = 'Your move';
    else text = 'Computer is thinking\u2026';
    statusEl.textContent = text;
    if (over) statusEl.classList.add('final'); else statusEl.classList.remove('final');

    undoBtn.disabled = !history.length || busy || over;
    recordEl.textContent = 'Won ' + stats.won + ', lost ' + stats.lost + ', drawn ' + stats.drawn;
  }

  // ---------- Game flow ----------
  function play(move, colour) {
    board = R.apply(board, move.idx, colour, move.flips);
    last = move.idx;
    turn = -colour;
  }

  function finish() {
    var n = R.count(board);
    var you = human === BLACK ? n.black : n.white;
    var cpu = human === BLACK ? n.white : n.black;
    over = true;
    busy = false;
    if (you > cpu) { stats.won++; finalText = 'You win, ' + you + ' to ' + cpu; }
    else if (cpu > you) { stats.lost++; finalText = 'Computer wins, ' + cpu + ' to ' + you; }
    else { stats.drawn++; finalText = 'A draw, ' + you + ' each'; }
    save('reversi.stats.v1', stats);
    render();
  }

  function nextTurn() {
    var myGen = gen;
    var moves = R.legalMoves(board, turn);

    if (moves.length === 0) {
      if (R.legalMoves(board, -turn).length === 0) { finish(); return; }
      notice = turn === human
        ? 'You have no legal move, so your turn passes'
        : 'Computer has no legal move and passes';
      busy = true;
      render();
      setTimeout(function () {
        if (myGen !== gen) return;
        notice = '';
        busy = false;
        turn = -turn;
        nextTurn();
      }, 1400);
      return;
    }

    if (turn === ai) {
      busy = true;
      render();
      setTimeout(function () {
        if (myGen !== gen) return;
        var move = R.chooseMove(board, ai, settings.level);
        play(move, ai);
        busy = false;
        nextTurn();
      }, 500);
      return;
    }

    busy = false;
    render();
  }

  function startGame() {
    gen++;
    board = R.newBoard();
    turn = BLACK;
    human = settings.colour === 'white' ? WHITE : BLACK;
    ai = -human;
    last = -1;
    history = [];
    over = false;
    busy = false;
    notice = '';
    finalText = '';
    clearDiscs();
    nextTurn();
  }

  function undo() {
    if (!history.length || busy || over) return;
    var h = history.pop();
    gen++;
    board = h.board;
    turn = h.turn;
    last = h.last;
    notice = '';
    nextTurn();
  }

  // ---------- Input ----------
  boardEl.addEventListener('click', function (e) {
    var el = e.target;
    while (el && el !== boardEl && !(el.classList && el.classList.contains('cell'))) el = el.parentNode;
    if (!el || el === boardEl) return;
    if (over || busy || turn !== human) return;

    var idx = parseInt(el.getAttribute('data-i'), 10);
    var flips = R.flipsFor(board, idx, human);
    if (!flips.length) {
      el.classList.add('nope');
      setTimeout(function () { el.classList.remove('nope'); }, 320);
      return;
    }
    history.push({ board: board, turn: turn, last: last });
    play({ idx: idx, flips: flips }, human);
    nextTurn();
  });

  newBtn.addEventListener('click', startGame);
  undoBtn.addEventListener('click', undo);

  hintsEl.checked = !!settings.hints;
  hintsEl.addEventListener('change', function () {
    settings.hints = hintsEl.checked;
    save('reversi.settings.v1', settings);
    render();
  });

  function bindRadios(name, onChange) {
    var radios = document.getElementsByName(name);
    for (var i = 0; i < radios.length; i++) {
      radios[i].checked = radios[i].value === settings[name === 'colour' ? 'colour' : 'level'];
      radios[i].addEventListener('change', function (e) {
        if (e.target.checked) onChange(e.target.value);
      });
    }
  }

  bindRadios('colour', function (value) {
    settings.colour = value;
    save('reversi.settings.v1', settings);
    startGame(); // switching sides means a fresh game
  });
  bindRadios('level', function (value) {
    settings.level = value;
    save('reversi.settings.v1', settings);
  });

  startGame();
})();
