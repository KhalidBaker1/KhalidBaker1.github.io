// Whack-a-Game: klik op Sonic, vermijd Eggman
(() => {
  'use strict';

  const GAME_SECONDS = 60;
  const FAST_FROM_SECOND = 20; // laatste 20 seconden dubbele snelheid
  const NORMAL_SPEED = 1000;
  const FAST_SPEED = 500;
  const VISIBLE_MS = 800;
  const SONIC_CHANCE = 0.7;
  const POINTS = 10;
  const HIGH_SCORE_KEY = 'whackHighScore';

  const $ = (selector) => document.querySelector(selector);
  const holes = Array.from(document.querySelectorAll('.hole'));
  const el = {
    score: $('.score-display'),
    timer: $('.timer-display'),
    speed: $('.speed-display'),
    status: $('#game-status'),
    highScore: $('#high-score'),
    gameOverModal: $('#game-over-modal'),
    winModal: $('#win-modal'),
    finalScore: $('#final-score'),
    winScore: $('#win-score'),
    startBtn: $('#start-btn'),
    pauseBtn: $('#pause-btn'),
    soundBtn: $('#sound-toggle'),
  };
  const sounds = {
    click: $('#click-sound'),
    sonic: $('#sonic-sound'),
    eggman: $('#eggman-sound'),
    gameOver: $('#game-over-sound'),
    timer: $('#timer-sound'),
  };

  let score = 0;
  let highScore = loadHighScore();
  let timeLeft = GAME_SECONDS;
  let speed = NORMAL_SPEED;
  let gameActive = false;
  let gamePaused = false;
  let soundEnabled = true;
  let activeHole = null;
  let characterTimer = null;
  let countdownTimer = null;

  /* ---------- Hulpjes ---------- */

  function loadHighScore() {
    try {
      return Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0;
    } catch (error) {
      return 0;
    }
  }

  function saveHighScore() {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
    } catch (error) {
      // Opslaan lukt niet (bijv. privévenster): de high score geldt dan alleen nu
    }
  }

  function playSound(name) {
    const sound = sounds[name];
    if (!soundEnabled || !sound) return;
    sound.currentTime = 0;
    sound.play().catch(() => {}); // geluid is extra: geen probleem als het niet laadt
  }

  function setStatus(text, color) {
    el.status.textContent = text;
    el.status.style.color = color;
  }

  function flash(element, className, ms) {
    element.classList.add(className);
    setTimeout(() => element.classList.remove(className), ms);
  }

  const clearHoles = () =>
    holes.forEach((hole) => hole.classList.remove('active', 'sonic', 'eggman', 'pulse', 'shake'));

  function stopTimers() {
    clearInterval(characterTimer);
    clearInterval(countdownTimer);
  }

  function startTimers() {
    characterTimer = setInterval(showCharacter, speed);
    countdownTimer = setInterval(tick, 1000);
  }

  /* ---------- Spel ---------- */

  function showCharacter() {
    if (activeHole) activeHole.classList.remove('active', 'sonic', 'eggman');

    let hole;
    do {
      hole = holes[Math.floor(Math.random() * holes.length)];
    } while (hole === activeHole && holes.length > 1);

    activeHole = hole;
    hole.classList.add('active', Math.random() < SONIC_CHANCE ? 'sonic' : 'eggman');

    // Verberg precies dit karakter weer (niet een nieuwer karakter in een ander gat)
    setTimeout(() => hole.classList.remove('active'), VISIBLE_MS);
  }

  function tick() {
    timeLeft -= 1;
    el.timer.textContent = String(timeLeft);

    if (timeLeft === FAST_FROM_SECOND) {
      speed = FAST_SPEED;
      el.speed.textContent = '2x';
      clearInterval(characterTimer);
      characterTimer = setInterval(showCharacter, speed);
      flash(el.speed.parentElement, 'pulse', 1000);
      playSound('timer');
    }

    if (timeLeft <= 10) el.timer.parentElement.classList.add('pulse');
    if (timeLeft <= 0) endGame('time');
  }

  function whack(hole) {
    if (!gameActive || gamePaused) return;
    playSound('click');
    if (!hole.classList.contains('active')) return;

    if (hole.classList.contains('sonic')) {
      score += POINTS;
      el.score.textContent = String(score);
      hole.classList.remove('active');
      flash(hole, 'pulse', 300);
      playSound('sonic');
    } else {
      flash(hole, 'shake', 500);
      playSound('eggman');
      endGame('eggman');
    }
  }

  function resetGame() {
    stopTimers();
    score = 0;
    timeLeft = GAME_SECONDS;
    speed = NORMAL_SPEED;
    activeHole = null;
    el.score.textContent = '0';
    el.timer.textContent = String(GAME_SECONDS);
    el.speed.textContent = '1x';
    el.timer.parentElement.classList.remove('pulse');
    el.speed.parentElement.classList.remove('pulse');
    clearHoles();
    setStatus('Klik op START om te beginnen!', '#00ffff');
  }

  function startGame() {
    if (gameActive) return;
    el.gameOverModal.classList.remove('is-open');
    el.winModal.classList.remove('is-open');
    resetGame();
    gameActive = true;
    gamePaused = false;
    el.startBtn.disabled = true;
    el.pauseBtn.innerHTML = '<i class="fas fa-pause"></i> Pauze';
    setStatus('Spel bezig! Klik op Sonic, vermijd Eggman!', '#00ff88');
    startTimers();
    playSound('click');
  }

  function togglePause() {
    if (!gameActive) return;
    gamePaused = !gamePaused;

    if (gamePaused) {
      stopTimers();
      el.pauseBtn.innerHTML = '<i class="fas fa-play"></i> Verder';
      setStatus('SPEL GEPAUZEERD', '#ffaa00');
    } else {
      startTimers();
      el.pauseBtn.innerHTML = '<i class="fas fa-pause"></i> Pauze';
      setStatus('Spel bezig! Klik op Sonic, vermijd Eggman!', '#00ff88');
    }
    playSound('click');
  }

  function endGame(reason) {
    gameActive = false;
    gamePaused = false;
    stopTimers();
    el.startBtn.disabled = false;

    if (score > highScore) {
      highScore = score;
      saveHighScore();
      el.highScore.textContent = String(highScore);
    }

    if (reason === 'eggman') {
      el.finalScore.textContent = String(score);
      playSound('gameOver');
      el.gameOverModal.classList.add('is-open');
    } else {
      el.winScore.textContent = String(score);
      playSound('sonic');
      el.winModal.classList.add('is-open');
    }
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    el.soundBtn.classList.toggle('sound-on', soundEnabled);
    el.soundBtn.classList.toggle('sound-off', !soundEnabled);
    el.soundBtn.innerHTML = soundEnabled
      ? '<i class="fas fa-volume-up"></i> Geluid aan'
      : '<i class="fas fa-volume-mute"></i> Geluid uit';
    playSound('click');
  }

  /* ---------- Bediening ---------- */

  function handleKey(event) {
    if (event.target.closest('input, textarea')) return;
    const key = event.key.toLowerCase();

    if (key === ' ') {
      if (event.target.closest('button, a')) return; // een knop met focus reageert zelf al op spatie
      if (gameActive) {
        event.preventDefault();
        togglePause();
      }
    } else if (key === 's') {
      startGame();
    } else if (key === 'm') {
      toggleSound();
    } else if (/^[1-9]$/.test(key) && holes[Number(key) - 1]) {
      whack(holes[Number(key) - 1]);
    }
  }

  const goToMenu = () => {
    window.location.href = '../index.html#projects';
  };

  holes.forEach((hole) => hole.addEventListener('click', () => whack(hole)));
  el.startBtn.addEventListener('click', startGame);
  el.pauseBtn.addEventListener('click', togglePause);
  el.soundBtn.addEventListener('click', toggleSound);
  $('#restart-btn').addEventListener('click', startGame);
  $('#play-again-btn').addEventListener('click', startGame);
  $('#menu-btn').addEventListener('click', goToMenu);
  $('#back-to-menu-btn').addEventListener('click', goToMenu);
  document.addEventListener('keydown', handleKey);

  el.highScore.textContent = String(highScore);
  resetGame();
})();
