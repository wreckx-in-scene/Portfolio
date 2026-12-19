const board = document.querySelector("#board");
const status = document.querySelector("#chess-status");
const moveList = document.querySelector("#moves");
const reset = document.querySelector("#new-game");
const flip = document.querySelector("#flip-board");
const promotion = document.querySelector("#promotion");

const symbols = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" };
const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const values = { p: 1, n: 3, b: 3.2, r: 5, q: 9, k: 0 };

async function start() {
  const { Chess } = await import("https://cdn.jsdelivr.net/npm/chess.js@1.4.0/dist/esm/chess.js");
  const game = new Chess();
  let selected = null;
  let promotionMoves = [];
  let flipped = false;
  let botTimer;

  function render(focusedSquare) {
    const files = flipped ? "hgfedcba" : "abcdefgh";
    const ranks = flipped ? "12345678" : "87654321";
    const legal = selected ? game.moves({ square: selected, verbose: true }) : [];
    const targets = new Set(legal.map(move => move.to));
    const cells = [];
    for (const rank of ranks) {
      for (const file of files) {
        const square = file + rank;
        const piece = game.get(square);
        const cell = document.createElement("button");
        cell.type = "button";
        cell.dataset.square = square;
        cell.className = (file.charCodeAt(0) + Number(rank)) % 2 ? "light-square" : "dark-square";
        cell.classList.toggle("selected", square === selected);
        cell.classList.toggle("legal-move", targets.has(square));
        cell.setAttribute("aria-label", piece ? square + " " + (piece.color === "w" ? "white " : "black ") + names[piece.type] : square);
        cell.setAttribute("aria-pressed", String(square === selected));
        if (piece) {
          cell.textContent = symbols[piece.type];
          cell.classList.add(piece.color === "w" ? "white-piece" : "black-piece");
        }
        cells.push(cell);
      }
    }
    board.replaceChildren(...cells);
    if (focusedSquare) cells.find(cell => cell.dataset.square === focusedSquare)?.focus();
    moveList.replaceChildren(...game.history().map(move => {
      const item = document.createElement("li");
      item.textContent = move;
      return item;
    }));
    status.textContent = game.isCheckmate()
      ? (game.turn() === "b" ? "You win by checkmate." : "Computer wins by checkmate.")
      : game.isDraw() ? "Draw."
      : (game.turn() === "w" ? "Your turn." : "Computer’s turn.") + (game.isCheck() ? " Check." : "");
    promotion.hidden = !promotionMoves.length;
  }

  function playMove(move) {
    game.move(move);
    selected = null;
    promotionMoves = [];
    render(move.to);
    if (game.isGameOver()) return;
    botTimer = setTimeout(() => {
      const options = game.moves({ verbose: true });
      const scores = options.map(option =>
        (option.san.includes("#") ? 100 : 0)
        + (values[option.captured] ?? 0)
        + (values[option.promotion] ?? 0)
        + (option.san.includes("+") ? 0.25 : 0)
        + Math.random() * 0.36
      );
      game.move(options[scores.indexOf(Math.max(...scores))]);
      render(board.contains(document.activeElement) ? document.activeElement.dataset.square : null);
    }, 300);
  }

  board.addEventListener("click", event => {
    const square = event.target.closest("[data-square]")?.dataset.square;
    if (!square || game.turn() !== "w" || game.isGameOver() || promotionMoves.length) return;
    const legal = selected ? game.moves({ square: selected, verbose: true }) : [];
    const moves = legal.filter(move => move.to === square);
    if (moves.length > 1) {
      promotionMoves = moves;
      render();
      promotion.querySelector("button").focus();
    } else if (moves.length === 1) {
      playMove(moves[0]);
    } else {
      selected = game.get(square)?.color === "w" && selected !== square ? square : null;
      render(square);
    }
  });
  promotion.addEventListener("click", event => {
    const move = promotionMoves.find(option => option.promotion === event.target.dataset.promote);
    if (move) playMove(move);
  });
  reset.addEventListener("click", () => {
    clearTimeout(botTimer);
    game.reset();
    selected = null;
    promotionMoves = [];
    render();
  });
  flip.addEventListener("click", () => {
    flipped = !flipped;
    render();
  });
  reset.disabled = flip.disabled = false;
  render();
}

start().catch(() => {
  status.textContent = "The chess engine could not load. Reload this page to try again.";
});
