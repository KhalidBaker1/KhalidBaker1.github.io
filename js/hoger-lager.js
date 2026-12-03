// Hoger / Lager: raad of de volgende worp met twee dobbelstenen hoger of lager is
(() => {
  'use strict';

  const START_CREDITS = 10;
  const POINTS_PER_HIT = 5;
  const HITS_FOR_SPIN = 5;
  const SPIN_VALUES = [5, 10, 15, 20, 25];
  const SPIN_MULTIPLIER = 5;
  const LEADERBOARD_KEY = 'hogerLagerRanglijst';
  const LEADERBOARD_SIZE = 10;

  const $ = (selector) => document.querySelector(selector);
  const el = {
    dice1: $('#dice1'),
    dice2: $('#dice2'),
    result: $('#result'),
    credits: $('#credits'),
    score: $('#score'),
    spinBtn: $('#spin-btn'),
    spinResult: $('#spin-result'),
    leaderboard: $('#leaderboard-list'),
    gameArea: $('#game-area'),
    scoreboard: $('#scoreboard'),
    gameOver: $('#game-over'),
    finalScore: $('#final-score'),
    form: $('#leaderboard-form'),
    playerName: $('#player-name'),
  };

  let credits = START_CREDITS;
  let score = 0;
  let hitsInARow = 0;
  let previousTotal = 0;
  let leaderboard = loadLeaderboard();

  const rollDie = () => Math.floor(Math.random() * 6) + 1;

  // Gooit twee dobbelstenen, laat ze zien en geeft het totaal terug
  function roll() {
    const first = rollDie();
    const second = rollDie();
    el.dice1.textContent = `🎲${first}`;
    el.dice2.textContent = `🎲${second}`;
    el.dice1.setAttribute('aria-label', `Dobbelsteen 1: ${first}`);
    el.dice2.setAttribute('aria-label', `Dobbelsteen 2: ${second}`);
    return { first, second, total: first + second };
  }

  function updateDisplay() {
    el.credits.textContent = `Credits: ${credits}`;
    el.score.textContent = `Score: ${score}`;
  }

  function handleGuess(guess) {
    if (credits <= 0) return;

    const { first, second, total } = roll();
    const isCorrect = guess === 'higher' ? total >= previousTotal : total <= previousTotal;

    if (isCorrect) {
      score += POINTS_PER_HIT;
      hitsInARow += 1;
      el.result.textContent = `Goed geraden! ${first} + ${second} = ${total}. Hoger of lager?`;
      if (hitsInARow >= HITS_FOR_SPIN) el.spinBtn.disabled = false;
    } else {
      credits -= 1;
      hitsInARow = 0;
      el.result.textContent = `Fout geraden! ${first} + ${second} = ${total}. Hoger of lager?`;
    }

    previousTotal = total;
    updateDisplay();
    if (credits <= 0) endGame();
  }

  function spin() {
    const value = SPIN_VALUES[Math.floor(Math.random() * SPIN_VALUES.length)];
    score += value * SPIN_MULTIPLIER;
    hitsInARow = 0;
    el.spinResult.textContent = `Resultaat: ${value} × ${SPIN_MULTIPLIER} = ${value * SPIN_MULTIPLIER} punten`;
    el.spinBtn.disabled = true;
    updateDisplay();
  }

  function endGame() {
    el.finalScore.textContent = String(score);
    el.gameArea.classList.add('hidden');
    el.scoreboard.classList.add('hidden');
    el.gameOver.classList.remove('hidden');
    el.spinBtn.disabled = true;
    el.playerName.focus();
  }

  /* ---------- Ranglijst (blijft bewaard in de browser) ---------- */

  function loadLeaderboard() {
    try {
      const saved = JSON.parse(localStorage.getItem(LEADERBOARD_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch (error) {
      return [];
    }
  }

  function saveLeaderboard() {
    try {
      localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(leaderboard));
    } catch (error) {
      // Opslaan lukt niet (bijv. privévenster): de ranglijst blijft dan alleen deze sessie
    }
  }

  function renderLeaderboard() {
    el.leaderboard.replaceChildren(
      ...leaderboard.map((player) => {
        const item = document.createElement('li');
        item.textContent = `${player.name}: ${player.score} punten`;
        return item;
      }),
    );
  }

  function addToLeaderboard(event) {
    event.preventDefault();
    const name = el.playerName.value.trim();
    if (!name) return;

    leaderboard.push({ name, score });
    leaderboard.sort((a, b) => b.score - a.score);
    leaderboard = leaderboard.slice(0, LEADERBOARD_SIZE);
    saveLeaderboard();
    renderLeaderboard();
    el.form.reset();
    startGame();
  }

  /* ---------- Start ---------- */

  function startGame() {
    credits = START_CREDITS;
    score = 0;
    hitsInARow = 0;
    previousTotal = roll().total;
    el.spinBtn.disabled = true;
    el.spinResult.textContent = 'Resultaat: -';
    el.result.textContent = `De eerste worp is ${previousTotal}. Wordt de volgende hoger of lager?`;
    el.gameArea.classList.remove('hidden');
    el.scoreboard.classList.remove('hidden');
    el.gameOver.classList.add('hidden');
    updateDisplay();
  }

  $('#higher').addEventListener('click', () => handleGuess('higher'));
  $('#lower').addEventListener('click', () => handleGuess('lower'));
  el.spinBtn.addEventListener('click', spin);
  el.form.addEventListener('submit', addToLeaderboard);

  renderLeaderboard();
  startGame();
})();
