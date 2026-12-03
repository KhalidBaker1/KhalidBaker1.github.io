// Tic Tac Toe voor twee spelers op hetzelfde apparaat
(() => {
  'use strict';

  const WIN_LINES = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8], // rijen
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8], // kolommen
    [0, 4, 8],
    [2, 4, 6], // diagonalen
  ];

  const boardEl = document.querySelector('#board');
  const statusEl = document.querySelector('#status');
  const restartBtn = document.querySelector('#restart');

  let board = [];
  let currentPlayer = 'X';
  let gameOver = false;

  function createBoard() {
    boardEl.replaceChildren();
    for (let i = 0; i < 9; i++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell';
      cell.dataset.index = String(i);
      cell.setAttribute('aria-label', `Vak ${i + 1}, leeg`);
      boardEl.appendChild(cell);
    }
  }

  function findWinningLine() {
    return WIN_LINES.find(([a, b, c]) => board[a] && board[a] === board[b] && board[a] === board[c]);
  }

  function play(index) {
    if (gameOver || board[index]) return;

    board[index] = currentPlayer;
    const cell = boardEl.children[index];
    cell.textContent = currentPlayer;
    cell.classList.add(currentPlayer === 'X' ? 'is-x' : 'is-o');
    cell.setAttribute('aria-label', `Vak ${index + 1}, ${currentPlayer}`);
    cell.disabled = true;

    const winningLine = findWinningLine();
    if (winningLine) {
      gameOver = true;
      winningLine.forEach((i) => boardEl.children[i].classList.add('is-win'));
      statusEl.textContent = `Speler ${currentPlayer} wint! 🎉`;
      return;
    }

    if (board.every(Boolean)) {
      gameOver = true;
      statusEl.textContent = 'Gelijkspel!';
      return;
    }

    currentPlayer = currentPlayer === 'X' ? 'O' : 'X';
    statusEl.textContent = `Speler ${currentPlayer} is aan de beurt`;
  }

  function reset() {
    board = Array(9).fill('');
    currentPlayer = 'X';
    gameOver = false;
    createBoard();
    statusEl.textContent = 'Speler X is aan de beurt';
  }

  boardEl.addEventListener('click', (event) => {
    const cell = event.target.closest('.cell');
    if (cell) play(Number(cell.dataset.index));
  });
  restartBtn.addEventListener('click', reset);

  reset();
})();
