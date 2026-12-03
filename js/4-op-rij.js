// Vier op een rij voor twee spelers (muis, touch of toetsenbord)
(() => {
  'use strict';

  const ROWS = 6;
  const COLS = 7;
  const PLAYERS = {
    red: { name: 'Rood', className: 'text-red' },
    yellow: { name: 'Geel', className: 'text-yellow' },
  };
  const DIRECTIONS = [
    [0, 1], // horizontaal
    [1, 0], // verticaal
    [1, 1], // diagonaal naar rechtsonder
    [1, -1], // diagonaal naar linksonder
  ];

  const $ = (selector) => document.querySelector(selector);
  const boardEl = $('#board');
  const currentPlayerEl = $('#current-player');
  const currentDiscEl = $('#current-disc');
  const statusEl = $('#game-status');
  const scoreEls = { red: $('#score-red'), yellow: $('#score-yellow') };
  const soundToggle = $('#sound-toggle');
  const modal = $('#win-modal');
  const modalTitle = $('#win-title');
  const modalPlayer = $('#win-player');
  const columnButtons = Array.from(document.querySelectorAll('.column-indicator'));
  const sounds = { drop: $('#drop-sound'), win: $('#win-sound'), draw: $('#draw-sound') };

  let board = [];
  let currentPlayer = 'red';
  let gameActive = true;
  let soundEnabled = true;
  let highlightedCol = -1;
  let statusTimer = null;
  const scores = { red: 0, yellow: 0 };

  /* ---------- Weergave ---------- */

  function createBoard() {
    boardEl.replaceChildren();
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.dataset.row = String(row);
        cell.dataset.col = String(col);
        boardEl.appendChild(cell);
      }
    }
  }

  const cellAt = (row, col) => boardEl.querySelector(`.cell[data-row="${row}"][data-col="${col}"]`);

  function setStatus(text, className) {
    statusEl.textContent = text;
    statusEl.className = `game-status ${className}`;
  }

  function updateUI() {
    const player = PLAYERS[currentPlayer];
    currentPlayerEl.textContent = player.name;
    currentPlayerEl.className = player.className;
    currentDiscEl.className = `disc-indicator ${currentPlayer}`;
    scoreEls.red.textContent = String(scores.red);
    scoreEls.yellow.textContent = String(scores.yellow);
    if (gameActive) setStatus(`Speler ${player.name} is aan de beurt`, player.className);
  }

  function playSound(name) {
    const sound = sounds[name];
    if (!soundEnabled || !sound) return;
    sound.currentTime = 0;
    sound.play().catch(() => {}); // geluid is extra: geen probleem als het niet laadt
  }

  function showModal(title, discs) {
    modalTitle.textContent = title;
    modalPlayer.replaceChildren(
      ...discs.map((color) => {
        const disc = document.createElement('div');
        disc.className = `disc-indicator ${color} big`;
        return disc;
      }),
    );
    modal.classList.add('is-open');
    $('#play-again-btn').focus();
  }

  /* ---------- Spelregels ---------- */

  function findAvailableRow(col) {
    for (let row = ROWS - 1; row >= 0; row--) {
      if (!board[row][col]) return row;
    }
    return -1;
  }

  function countDirection(row, col, dRow, dCol) {
    let count = 0;
    let r = row + dRow;
    let c = col + dCol;
    while (r >= 0 && r < ROWS && c >= 0 && c < COLS && board[r][c] === currentPlayer) {
      count++;
      r += dRow;
      c += dCol;
    }
    return count;
  }

  function highlightLine(row, col, dRow, dCol) {
    let r = row;
    let c = col;
    while (r >= 0 && r < ROWS && c >= 0 && c < COLS && board[r][c] === currentPlayer) {
      cellAt(r, c).querySelector('.disc').classList.add('winning');
      r += dRow;
      c += dCol;
    }
  }

  function checkWin(row, col) {
    for (const [dRow, dCol] of DIRECTIONS) {
      const count = 1 + countDirection(row, col, dRow, dCol) + countDirection(row, col, -dRow, -dCol);
      if (count >= 4) {
        highlightLine(row, col, dRow, dCol);
        highlightLine(row, col, -dRow, -dCol);
        return true;
      }
    }
    return false;
  }

  const isBoardFull = () => board.every((row) => row.every(Boolean));

  function dropDisc(col) {
    if (!gameActive) return;

    const row = findAvailableRow(col);
    if (row === -1) {
      setStatus('Deze kolom is vol! Kies een andere kolom.', 'text-warning');
      clearTimeout(statusTimer);
      statusTimer = setTimeout(updateUI, 1500);
      return;
    }

    board[row][col] = currentPlayer;
    const disc = document.createElement('div');
    disc.className = `disc ${currentPlayer}`;
    cellAt(row, col).appendChild(disc);
    playSound('drop');

    if (checkWin(row, col)) {
      gameActive = false;
      scores[currentPlayer]++;
      updateUI();
      playSound('win');
      showModal(`${PLAYERS[currentPlayer].name} wint!`, [currentPlayer]);
    } else if (isBoardFull()) {
      gameActive = false;
      playSound('draw');
      showModal('Gelijkspel!', ['red', 'yellow']);
    } else {
      currentPlayer = currentPlayer === 'red' ? 'yellow' : 'red';
      updateUI();
    }
  }

  /* ---------- Bediening ---------- */

  function highlightColumn(col) {
    columnButtons.forEach((button, i) => button.classList.toggle('highlighted', i === col));
    highlightedCol = col;
  }

  function handleKey(event) {
    if (!gameActive || modal.classList.contains('is-open')) return;

    if (/^[1-7]$/.test(event.key)) {
      dropDisc(Number(event.key) - 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const step = event.key === 'ArrowLeft' ? -1 : 1;
      const start = highlightedCol === -1 ? (step === 1 ? -1 : 0) : highlightedCol;
      highlightColumn((start + step + COLS) % COLS);
    } else if ((event.key === 'Enter' || event.key === ' ') && highlightedCol !== -1) {
      if (event.target.closest('button, a')) return; // knoppen doen zelf al iets met Enter/spatie
      event.preventDefault();
      dropDisc(highlightedCol);
    }
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    soundToggle.classList.toggle('sound-on', soundEnabled);
    soundToggle.classList.toggle('sound-off', !soundEnabled);
    soundToggle.innerHTML = soundEnabled
      ? '<i class="fas fa-volume-up"></i> Geluid aan'
      : '<i class="fas fa-volume-mute"></i> Geluid uit';
  }

  function resetGame() {
    board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    currentPlayer = 'red';
    gameActive = true;
    modal.classList.remove('is-open');
    createBoard();
    updateUI();
  }

  boardEl.addEventListener('click', (event) => {
    const cell = event.target.closest('.cell');
    if (cell) dropDisc(Number(cell.dataset.col));
  });
  columnButtons.forEach((button) => {
    button.addEventListener('click', () => dropDisc(Number(button.dataset.col)));
  });
  document.addEventListener('keydown', handleKey);
  $('#reset-btn').addEventListener('click', resetGame);
  $('#play-again-btn').addEventListener('click', resetGame);
  $('#close-modal-btn').addEventListener('click', () => {
    window.location.href = '../index.html#projects';
  });
  soundToggle.addEventListener('click', toggleSound);

  resetGame();
})();
