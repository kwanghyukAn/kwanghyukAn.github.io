(() => {
  const board = document.querySelector('#game-board');
  const startForm = document.querySelector('#game-start-form');
  if (!board || !startForm) return;

  const ctx = board.getContext('2d');
  const nicknameInput = document.querySelector('#nickname');
  const message = document.querySelector('#game-message');
  const messageText = message;
  const help = document.querySelector('#nickname-help');
  const scoreEl = document.querySelector('#score');
  const levelEl = document.querySelector('#level');
  const bestEl = document.querySelector('#best-score');
  const pauseButton = document.querySelector('#pause-game');
  const restartButton = document.querySelector('#restart-game');
  const rankingList = document.querySelector('#ranking-list');
  const grid = { columns: 20, rows: 16, size: 32 };
  const directions = {
    up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 }
  };
  const rankingKey = 'khan-snake-ranking-v1';
  const namePattern = /^[A-Za-z가-힣]{1,10}$/u;
  let snake = [];
  let food = null;
  let enemies = [];
  let direction = directions.right;
  let queuedDirection = direction;
  let nickname = '';
  let score = 0;
  let level = 1;
  let paused = false;
  let running = false;
  let gameTimer = null;

  const sameCell = (a, b) => a && b && a.x === b.x && a.y === b.y;
  const inBounds = (cell) => cell.x >= 0 && cell.x < grid.columns && cell.y >= 0 && cell.y < grid.rows;
  const rightTurn = (vector) => ({ x: -vector.y, y: vector.x });
  const cellKey = (cell) => `${cell.x}:${cell.y}`;

  function getRanking() {
    try { return JSON.parse(localStorage.getItem(rankingKey) || '[]'); } catch { return []; }
  }

  function saveScore() {
    const ranking = getRanking().filter((entry) => entry && typeof entry.name === 'string' && Number.isFinite(entry.score));
    ranking.push({ name: nickname, score, date: Date.now() });
    ranking.sort((a, b) => b.score - a.score || a.date - b.date);
    try { localStorage.setItem(rankingKey, JSON.stringify(ranking.slice(0, 10))); } catch { /* Private browsing may block storage. */ }
    renderRanking();
  }

  function renderRanking() {
    const ranking = getRanking();
    rankingList.replaceChildren();
    if (!ranking.length) { rankingList.innerHTML = '<li>No scores yet.</li>'; return; }
    ranking.forEach((entry) => {
      const item = document.createElement('li');
      item.textContent = `${entry.name} — ${entry.score}`;
      rankingList.append(item);
    });
    const best = ranking[0]?.score || 0;
    bestEl.textContent = String(Math.max(best, score));
  }

  function setMessage(text, hidden = false) {
    messageText.textContent = text;
    message.classList.toggle('is-hidden', hidden);
  }

  function randomCell(blocked) {
    const available = [];
    for (let y = 0; y < grid.rows; y += 1) for (let x = 0; x < grid.columns; x += 1) {
      if (!blocked.has(`${x}:${y}`)) available.push({ x, y });
    }
    return available[Math.floor(Math.random() * available.length)] || { x: 1, y: 1 };
  }

  function placeFood() {
    const blocked = new Set(snake.concat(enemies).map(cellKey));
    food = randomCell(blocked);
  }

  function placeEnemies() {
    const count = Math.min(1 + Math.floor((level - 1) / 2), 4);
    const blocked = new Set(snake.map(cellKey));
    enemies = [];
    while (enemies.length < count) {
      const enemy = randomCell(blocked);
      blocked.add(cellKey(enemy));
      enemies.push(enemy);
    }
  }

  function drawCell(cell, color, inset = 3) {
    ctx.fillStyle = color;
    ctx.fillRect(cell.x * grid.size + inset, cell.y * grid.size + inset, grid.size - inset * 2, grid.size - inset * 2);
  }

  function draw() {
    ctx.fillStyle = '#05070b';
    ctx.fillRect(0, 0, board.width, board.height);
    ctx.strokeStyle = 'rgba(37, 50, 71, .35)';
    for (let x = 0; x <= grid.columns; x += 1) { ctx.beginPath(); ctx.moveTo(x * grid.size, 0); ctx.lineTo(x * grid.size, board.height); ctx.stroke(); }
    for (let y = 0; y <= grid.rows; y += 1) { ctx.beginPath(); ctx.moveTo(0, y * grid.size); ctx.lineTo(board.width, y * grid.size); ctx.stroke(); }
    if (food) drawCell(food, '#4ad8ff', 7);
    enemies.forEach((enemy) => drawCell(enemy, '#ff6b8a', 5));
    snake.forEach((segment, index) => drawCell(segment, index === 0 ? '#f2f6ff' : '#7cf4c2', 3));
  }

  function setTimer() {
    if (gameTimer !== null) clearInterval(gameTimer);
    gameTimer = setInterval(tick, Math.max(70, 180 - (level - 1) * 15));
  }

  function moveEnemies() {
    const occupied = new Set(snake.map(cellKey));
    enemies = enemies.map((enemy) => {
      const options = Object.values(directions).map((vector) => ({ x: enemy.x + vector.x, y: enemy.y + vector.y })).filter(inBounds);
      const available = options.filter((cell) => !occupied.has(cellKey(cell)));
      return (available.length ? available : options)[Math.floor(Math.random() * (available.length || options.length))] || enemy;
    });
  }

  function chooseDirection(next) {
    const vector = typeof next === 'string' ? directions[next] : next;
    if (!vector || vector.x === -direction.x && vector.y === -direction.y) return;
    queuedDirection = vector;
  }

  function nextHead() {
    direction = queuedDirection;
    let candidate = { x: snake[0].x + direction.x, y: snake[0].y + direction.y };
    let turns = 0;
    while (!inBounds(candidate) && turns < 4) {
      direction = rightTurn(direction);
      candidate = { x: snake[0].x + direction.x, y: snake[0].y + direction.y };
      turns += 1;
    }
    queuedDirection = direction;
    return candidate;
  }

  function endGame(reason) {
    running = false;
    paused = false;
    if (gameTimer !== null) { clearInterval(gameTimer); gameTimer = null; }
    pauseButton.disabled = true;
    restartButton.disabled = false;
    saveScore();
    setMessage(`${reason} Score: ${score}. Press Restart to play again.`);
  }

  function tick() {
    if (!running || paused) return;
    moveEnemies();
    const head = nextHead();
    const bodyCollision = snake.some((segment, index) => index > 0 && sameCell(segment, head));
    const enemyCollision = enemies.some((enemy) => sameCell(enemy, head));
    if (bodyCollision || enemyCollision) { endGame(enemyCollision ? 'Signal interference detected.' : 'Your trail crossed itself.'); return; }
    snake.unshift(head);
    if (sameCell(head, food)) {
      score += 10;
      if (score % 50 === 0) { level += 1; placeEnemies(); setTimer(); }
      scoreEl.textContent = String(score);
      levelEl.textContent = String(level);
      placeFood();
    } else snake.pop();
    draw();
  }

  function startGame(event) {
    event.preventDefault();
    const value = nicknameInput.value.trim();
    if (!namePattern.test(value)) { help.textContent = 'Use 1–10 Korean or English letters only.'; help.classList.add('is-error'); nicknameInput.focus(); return; }
    help.textContent = 'Controls: Arrow keys, WASD, or the touch pad.';
    help.classList.remove('is-error');
    nickname = value;
    snake = [{ x: 8, y: 8 }, { x: 7, y: 8 }, { x: 6, y: 8 }];
    direction = directions.right;
    queuedDirection = direction;
    score = 0;
    level = 1;
    paused = false;
    running = true;
    scoreEl.textContent = '0';
    levelEl.textContent = '1';
    pauseButton.disabled = false;
    restartButton.disabled = false;
    placeEnemies();
    placeFood();
    setMessage('', true);
    setTimer();
    draw();
  }

  function togglePause() {
    if (!running) return;
    paused = !paused;
    pauseButton.textContent = paused ? 'Resume' : 'Pause';
    setMessage(paused ? 'Paused' : '', !paused);
  }

  startForm.addEventListener('submit', startGame);
  pauseButton.addEventListener('click', togglePause);
  restartButton.addEventListener('click', () => startGame({ preventDefault() {} }));
  document.addEventListener('keydown', (event) => {
    const keys = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
    if (keys[event.key]) { event.preventDefault(); chooseDirection(keys[event.key]); }
    if (event.key === ' ') { event.preventDefault(); togglePause(); }
  });
  document.querySelectorAll('[data-direction]').forEach((button) => button.addEventListener('click', () => chooseDirection(button.dataset.direction)));
  renderRanking();
  draw();
})();
