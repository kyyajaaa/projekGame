// ===== Data level =====
const LEVELS = {
  easy:   { name: "Mudah",  time: 60 },
  medium: { name: "Sedang", time: 45 },
  hard:   { name: "Sulit",  time: 25 },
  nightmare: { name: "Nightmare", time: 15 },
};
const LEVEL_ORDER = ["easy", "medium", "hard", "nightmare"];
const WIN_LENGTH = 3;
const MAX_BOARD_SIZE = 12;
const MAX_CELL_COUNT = MAX_BOARD_SIZE * MAX_BOARD_SIZE;
function makeWinLines(size) {
  const lines = [];
  const directions = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      for (const [dr, dc] of directions) {
        const endRow = row + (WIN_LENGTH - 1) * dr;
        const endCol = col + (WIN_LENGTH - 1) * dc;
        if (endRow < 0 || endRow >= size || endCol < 0 || endCol >= size) continue;
        lines.push(Array.from({ length: WIN_LENGTH }, (_, step) =>
          (row + step * dr) * size + col + step * dc
        ));
      }
    }
  }
  return lines;
}

// ===== Elemen =====
const $ = (id) => document.getElementById(id);
const pageLogin = $("page-login");
const pageGame  = $("page-game");
const cells     = Array.from(document.querySelectorAll(".cell"));
while (cells.length < MAX_CELL_COUNT) {
  const cell = document.createElement("button");
  cell.type = "button";
  cell.className = "cell";
  cell.dataset.i = cells.length;
  $("board").append(cell);
  cells.push(cell);
}

$("toggle-password").addEventListener("click", () => {
  const password = $("password");
  const toggle = $("toggle-password");
  const showing = password.type === "password";
  password.type = showing ? "text" : "password";
  toggle.textContent = showing ? "Sembunyikan" : "Tampilkan";
  toggle.setAttribute("aria-label", showing ? "Sembunyikan password" : "Tampilkan password");
  toggle.setAttribute("aria-pressed", String(showing));
});

// ===== State =====
let user = { name: "", level: "easy" };
let board, boardSize, winLines, gameActive, timeLeft, timerId, startTime, turn;
let pendingNextLevel = null;

// ===== Login =====
$("login-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const name  = $("username").value.trim();
  const pass  = $("password").value;
  const level = $("level").value;
  const mode  = $("mode").value;
  const friend = $("friend").value.trim();
  const err   = $("login-error");

  if (!name || !pass) return (err.textContent = "Username dan password wajib diisi.");
  if (pass.length < 4) return (err.textContent = "Password minimal 4 karakter.");

  if (mode === "friend" && !friend) return (err.textContent = "Nama teman wajib diisi.");

  err.textContent = "";
  user = { name, level, mode, friend };
  $("show-username").textContent = mode === "friend" ? `${name} (X) vs ${friend} (O)` : name;
  $("show-level").textContent = LEVELS[level].name;
  showPage(pageGame);
  startGame();
});

$("mode").addEventListener("change", () => {
  $("friend-box").hidden = $("mode").value !== "friend";
});

function showPage(p) {
  document.querySelectorAll(".page").forEach((x) => x.classList.remove("active"));
  p.classList.add("active");
}

function logout() {
  stopTimer();
  pendingNextLevel = null;
  $("modal-again").textContent = "Main Lagi";
  $("overlay").classList.remove("show");
  $("password").value = "";
  showPage(pageLogin);
}

// ===== Game =====
function startGame() {
  boardSize = { easy: 3, medium: 4, hard: 6, nightmare: 12 }[user.level];
  winLines = makeWinLines(boardSize);
  board = Array(boardSize * boardSize).fill(null);
  gameActive = true;
  turn = "X";
  timeLeft = LEVELS[user.level].time;
  startTime = Date.now();

  cells.forEach((c) => {
    c.hidden = Number(c.dataset.i) >= board.length;
    c.textContent = "";
    c.className = "cell";
    c.disabled = false;
  });
  for (const size of [3, 4, 6, 12]) {
    $("board").classList.toggle(`size-${size}`, boardSize === size);
  }
  pageGame.classList.toggle("wide", boardSize >= 6);
  $("overlay").classList.remove("show");
  setStatus(turnText());
  renderTimer();
  stopTimer();
  timerId = setInterval(tick, 1000);
}

cells.forEach((c) =>
  c.addEventListener("click", () => {
    const i = +c.dataset.i;
    if (!gameActive || board[i]) return;
    const mover = user.mode === "friend" ? turn : "X";
    if (!isLegalMove(board, i, mover)) {
      setStatus("Maksimal 3 tanda berderet. Pilih kotak lain.");
      return;
    }

    // Mode 2 pemain: bergantian X dan O
    if (user.mode === "friend") {
      place(i, turn);
      if (checkEnd(turn)) return;
      turn = turn === "X" ? "O" : "X";
      setStatus(turnText());
      return;
    }

    place(i, "X");
    if (checkEnd("X")) return;

    gameActive = false;               // kunci papan saat komputer "berpikir"
    setStatus("Komputer berpikir...");
    setTimeout(() => {
      if (timeLeft <= 0 || !board) return;
      place(computerMove(), "O");
      if (checkEnd("O")) return;
      gameActive = true;
      setStatus(turnText());
    }, 400);
  })
);

function place(i, who) {
  board[i] = who;
  cells[i].textContent = who;
  cells[i].classList.add(who.toLowerCase());
  cells[i].disabled = true;
}

function getWinLines(b, who) {
  return winLines.filter((line) => line.every((i) => b[i] === who));
}

function checkEnd(who) {
  const lines = getWinLines(board, who);
  const linesToWin = user.level === "nightmare" ? 3 : user.level === "hard" ? 2 : 1;
  if (lines.length >= linesToWin) {
    lines.flat().forEach((i) => cells[i].classList.add("win"));
    return endGame(user.mode === "friend" || who === "X" ? "finish" : "lose", who);
  }
  const nextPlayer = who === "X" ? "O" : "X";
  if (board.every(Boolean) || !hasLegalMove(board, nextPlayer)) return endGame("draw");
  return false;
}

// ===== Timer =====
function tick() {
  timeLeft--;
  renderTimer();
  if (timeLeft <= 0) endGame("timeout");
}
function renderTimer() {
  const m = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const s = String(timeLeft % 60).padStart(2, "0");
  const t = $("timer");
  t.textContent = `${m}:${s}`;
  t.classList.toggle("warn", timeLeft <= 10);
}
function stopTimer() { clearInterval(timerId); }

// ===== Finish / Game Over =====
function endGame(result, who) {
  gameActive = false;
  stopTimer();
  cells.forEach((c) => (c.disabled = true));
  const used = Math.round((Date.now() - startTime) / 1000);

  const winner = who === "O" ? user.friend : user.name;
  const currentLevelIndex = LEVEL_ORDER.indexOf(user.level);
  pendingNextLevel = result === "finish" && user.mode !== "friend"
    ? LEVEL_ORDER[currentLevelIndex + 1] || null
    : null;
  $("modal-again").textContent = pendingNextLevel ? "Level selanjutnya" : "Main Lagi";
  const msg = {
    finish:  ["FINISH! 🎉", `bagus ${winner}, kamu menang dalam ${used} detik.`, "finish"],
    lose:    ["GAME OVER", "masak di kalahin komputer.", "gameover"],
    draw:    ["GAME OVER", "Papan nya penuh, seri seri seri.", "gameover"],
    timeout: ["GAME OVER", "Waktu mu habis!", "gameover"],
  }[result];
  $("modal-title").textContent = msg[0];
  $("modal-title").className = msg[2];
  $("modal-text").textContent = msg[1];
  setTimeout(() => $("overlay").classList.add("show"), 600);
  return true;
}

function turnText() {
  const currentTurn = user.mode !== "friend"
    ? "Giliranmu (X)"
    : `Giliran ${turn === "X" ? user.name : user.friend} (${turn})`;
  if (user.level !== "hard" && user.level !== "nightmare") return currentTurn;
  const linesToWin = user.level === "nightmare" ? 3 : 2;
  return `${currentTurn} · X ${getWinLines(board, "X").length}/${linesToWin} — O ${getWinLines(board, "O").length}/${linesToWin}`;
}
function setStatus(t) { $("status").textContent = t; }

// ===== Komputer (O) =====
function emptyCells(b) {
  return b.map((v, i) => (v ? null : i)).filter((v) => v !== null);
}
function isLegalMove(position, index, who) {
  if (position[index]) return false;
  position[index] = who;
  const row = Math.floor(index / boardSize);
  const col = index % boardSize;
  let legal = true;

  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    let count = 1;
    for (const direction of [-1, 1]) {
      let r = row + dr * direction;
      let c = col + dc * direction;
      while (r >= 0 && r < boardSize && c >= 0 && c < boardSize && position[r * boardSize + c] === who) {
        count++;
        r += dr * direction;
        c += dc * direction;
      }
    }
    if (count > WIN_LENGTH) legal = false;
  }

  position[index] = null;
  return legal;
}
function getLegalMoves(position, who) {
  return emptyCells(position).filter((i) => isLegalMove(position, i, who));
}
function hasLegalMove(position, who) {
  return getLegalMoves(position, who).length > 0;
}
function randomMove() {
  const e = getLegalMoves(board, "O");
  return e[Math.floor(Math.random() * e.length)];
}
function computerMove() {
  if (user.level === "easy") return randomMove();

  return bestMove();
}
function bestMove() {
  let bestScore = -Infinity;
  let bestMoves = [];
  const depth = user.level === "nightmare" ? 6 : user.level === "hard" ? 5 : 3;
  const limit = user.level === "nightmare" ? 5 : user.level === "hard" ? 7 : 8;
  const candidates = getSearchMoves(board, "O", limit);

  for (const i of candidates) {
    board[i] = "O";
    const score = searchPosition(board, depth - 1, -Infinity, Infinity, false, 1);
    board[i] = null;
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [i];
    } else if (score === bestScore) {
      bestMoves.push(i);
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

function searchPosition(position, depth, alpha, beta, maximizing, ply) {
  const oWins = getWinLines(position, "O").length;
  const xWins = getWinLines(position, "X").length;
  const needed = user.level === "nightmare" ? 3 : user.level === "hard" ? 2 : 1;
  if (oWins >= needed) return 100000 - ply;
  if (xWins >= needed) return -100000 + ply;
  if (depth <= 0 || position.every(Boolean)) return evaluatePosition(position);

  const who = maximizing ? "O" : "X";
  const limit = user.level === "nightmare" ? 5 : user.level === "hard" ? 7 : 8;
  const moves = getSearchMoves(position, who, limit);
  if (!moves.length) return evaluatePosition(position);

  if (maximizing) {
    let best = -Infinity;
    for (const i of moves) {
      position[i] = "O";
      best = Math.max(best, searchPosition(position, depth - 1, alpha, beta, false, ply + 1));
      position[i] = null;
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = Infinity;
  for (const i of moves) {
    position[i] = "X";
    best = Math.min(best, searchPosition(position, depth - 1, alpha, beta, true, ply + 1));
    position[i] = null;
    beta = Math.min(beta, best);
    if (beta <= alpha) break;
  }
  return best;
}

function evaluatePosition(position) {
  const weights = [0, 3, 30, 180];
  let score = 0;
  for (const line of winLines) {
    let oCount = 0;
    let xCount = 0;
    for (const i of line) {
      if (position[i] === "O") oCount++;
      else if (position[i] === "X") xCount++;
    }
    if (!xCount) score += weights[oCount];
    if (!oCount) score -= weights[xCount];
  }
  return score;
}

function getSearchMoves(position, who, limit) {
  const available = getLegalMoves(position, who);
  const occupied = position.map((mark, i) => mark ? i : -1).filter((i) => i >= 0);
  if (!occupied.length) {
    const center = (boardSize - 1) / 2;
    return available
      .sort((a, b) => centerDistance(a) - centerDistance(b))
      .slice(0, limit);
  }

  const nearMoves = available.filter((i) => occupied.some((j) => {
    const rowGap = Math.abs(Math.floor(i / boardSize) - Math.floor(j / boardSize));
    const colGap = Math.abs((i % boardSize) - (j % boardSize));
    return Math.max(rowGap, colGap) <= 2;
  }));
  const moves = nearMoves.length ? nearMoves : available;
  return moves
    .map((i) => {
      position[i] = who;
      const score = evaluatePosition(position) - centerDistance(i) * 0.1;
      position[i] = null;
      return { i, score };
    })
    .sort((a, b) => who === "O" ? b.score - a.score : a.score - b.score)
    .slice(0, limit)
    .map(({ i }) => i);
}

function centerDistance(i) {
  const center = (boardSize - 1) / 2;
  const row = Math.floor(i / boardSize);
  const col = i % boardSize;
  return Math.abs(row - center) + Math.abs(col - center);
}

// ===== Tombol =====
$("btn-restart").addEventListener("click", startGame);
$("modal-again").addEventListener("click", () => {
  if (pendingNextLevel) {
    user.level = pendingNextLevel;
    $("show-level").textContent = LEVELS[user.level].name;
    pendingNextLevel = null;
  }
  $("modal-again").textContent = "Main Lagi";
  startGame();
});
$("btn-logout").addEventListener("click", logout);
$("modal-logout").addEventListener("click", logout);
