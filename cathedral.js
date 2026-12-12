/* Cathedral generation and navigation. The tile map is also the source of
   the Matter.js statics, targeting tests and placement previews. */
(function (root, build) {
  if (typeof module !== "undefined" && module.exports) module.exports = build(require("./balance.js"));
  else root.Cathedral = build(root.GRIM);
})(globalThis, function (G) {
  "use strict";
  const { COLS, ROWS, TILE, WORLD } = G;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
  const col = x => clamp(Math.floor(x / TILE), 0, COLS - 1);
  const row = y => clamp(Math.floor(y / TILE), 0, ROWS - 1);
  const index = (c, r) => c + r * COLS;
  const inBounds = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS;
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  function connected(grid) {
    const seen = new Uint8Array(COLS * ROWS), queue = [[12, 8]];
    seen[index(12, 8)] = 1;
    for (let i = 0; i < queue.length; i++) {
      const [c, r] = queue[i];
      for (const [dc, dr] of dirs) {
        const x = c + dc, y = r + dr;
        if (!inBounds(x, y) || seen[index(x, y)] || grid[y][x] === "#" || grid[y][x] === "r") continue;
        seen[index(x, y)] = 1;
        queue.push([x, y]);
      }
    }
    return grid.every((line, r) => line.every((ch, c) => ch === "#" || ch === "r" || seen[index(c, r)]));
  }
  function generate(rand) {
    const arch = Math.floor(rand() * 3);
    const name = ["The Colonnade", "The Cloister", "Broken Cross"][arch];
    const grid = Array.from({ length: ROWS }, () => Array(COLS).fill("."));
    // Each quarter leaves two clear tile widths at the gates, along the
    // central crossing, and on the route from the nave to the braziers.
    const put = (c, r, ch) => {
      if (grid[r][c] !== "." || Math.hypot(c * TILE + 20 - 480, r * TILE + 20 - 320) < WORLD.circle.r + 35) return;
      if (WORLD.braziers.some(b => Math.hypot(b.x - c * TILE - 20, b.y - r * TILE - 20) < 66)) return;
      grid[r][c] = ch;
      if (ch !== "f" && !connected(grid)) grid[r][c] = ".";
    };
    for (let q = 0; q < 4; q++) {
      const add = (c, r, ch = "#") => put(q & 1 ? COLS - 1 - c : c, q & 2 ? ROWS - 1 - r : r, ch);
      const shift = rand() < 0.5 ? 0 : 1;
      if (arch === 0) {
        for (let i = 0; i < 3; i++) {
          add(2 + i * 3, 5 + shift);
          if (rand() < 0.5) add(2 + i * 3, 4 + shift);
        }
        for (let c = 6; c <= 9; c++) add(c, 1 + shift);
      } else if (arch === 1) {
        for (let r = 2; r <= 5; r++) add(5 + shift, r);
        for (let c = 5; c <= 9; c++) add(c, 2);
        add(2, 5); add(8, 4);
      } else {
        for (let i = 0; i < 3; i++) { add(7 + shift, i + 2); add(i + 5 + shift, 4); }
        add(2, 5); add(3, 5); add(6, 6);
        if (rand() < 0.5) add(9, 1);
      }
      const rubble = G.shuffle([[5, 6], [7, 2], [9, 3], [3, 5], [6, 4], [5, 1], [2, 4]], rand);
      for (const [c, r] of rubble.slice(0, 3)) add(c, r, "r");
      const [c, r] = G.shuffle([[2, 6], [8, 2], [5, 5], [7, 3]], rand)[0];
      add(c, r, "f"); add(c + 1, r, "f"); add(c, r - 1, "f");
    }
    return { name, grid };
  }

  function overlaps(x, y, radius, c, r) {
    const dx = x - clamp(x, c * TILE, (c + 1) * TILE);
    const dy = y - clamp(y, r * TILE, (r + 1) * TILE);
    return dx * dx + dy * dy < radius * radius;
  }
  function create(rand) {
    const { name, grid } = generate(rand);
    const barriers = [], blocks = new Map();
    const tile = (c, r) => inBounds(c, r) ? grid[r][c] : "#";
    const block = (c, r) => blocks.get(index(c, r));
    const solid = (c, r) => tile(c, r) === "#" || !!block(c, r);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (tile(c, r) === "r") {
        blocks.set(index(c, r), { c, r, kind: "rubble", hp: G.TERRAIN.rubbleHp });
      }
    }
    function addBarrier(c, r) {
      const b = { c, r, kind: "barrier", hp: G.TERRAIN.barrierHp, max: G.TERRAIN.barrierHp };
      barriers.push(b); blocks.set(index(c, r), b); dirty = true;
      return b;
    }
    function removeBlock(b) {
      blocks.delete(index(b.c, b.r)); dirty = true;
      if (b.kind === "barrier") barriers.splice(barriers.indexOf(b), 1);
      else grid[b.r][b.c] = ".";
    }
    function fog(x, y) {
      return tile(col(x), row(y)) === "f" && !WORLD.braziers.some(b => Math.hypot(x - b.x, y - b.y) < WORLD.brazierR);
    }
    // Grid traversal, including the end tile. Shots can pass above rubble
    // and barricades. Bodies have to walk around them or break through.
    function blocked(x, y, tx, ty, movement = false) {
      let c = col(x), r = row(y);
      const ec = col(tx), er = row(ty);
      const dx = tx - x, dy = ty - y, sx = Math.sign(dx), sy = Math.sign(dy);
      const stepX = dx ? TILE / Math.abs(dx) : Infinity;
      const stepY = dy ? TILE / Math.abs(dy) : Infinity;
      let crossX = dx ? ((c + +(dx > 0)) * TILE - x) / dx : Infinity;
      let crossY = dy ? ((r + +(dy > 0)) * TILE - y) / dy : Infinity;
      const check = movement ? solid : (a, b) => tile(a, b) === "#";
      while (c !== ec || r !== er) {
        if (r === er || (c !== ec && crossX < crossY)) { c += sx; crossX += stepX; }
        else { r += sy; crossY += stepY; }
        if (check(c, r)) return true;
      }
      return false;
    }
    function open(x, y, radius, vault = false) {
      if (x < radius || y < radius || x > WORLD.w - radius || y > WORLD.h - radius) return false;
      for (let r = row(y - radius); r <= row(y + radius); r++) {
        for (let c = col(x - radius); c <= col(x + radius); c++) {
          if (solid(c, r) && !(vault && block(c, r)?.kind === "barrier") && overlaps(x, y, radius, c, r)) return false;
        }
      }
      return true;
    }
    // Send a spark along a walkable path when the golden brazier lights.
    // The knight has a body, so checking only the centre ray here would
    // point through the corners of pillars. The knight can vault defenses.
    function route(from, to) {
      const start = index(col(from.x), row(from.y)), end = index(col(to.x), row(to.y));
      const back = new Int16Array(COLS * ROWS).fill(-1);
      back[start] = start;
      const queue = [start];
      for (let n = 0; n < queue.length && back[end] === -1; n++) {
        const c = queue[n] % COLS, r = Math.floor(queue[n] / COLS);
        for (const [dx, dy] of dirs) {
          const i = index(c + dx, r + dy), ch = tile(c + dx, r + dy);
          if (ch === "#" || ch === "r" || back[i] !== -1) continue;
          back[i] = queue[n]; queue.push(i);
        }
      }
      if (back[end] === -1) return [];
      const steps = [{ x: to.x, y: to.y }];
      // Keep both end cells until smoothing. A knight standing flush
      // against a wall may need to step away before turning a corner.
      for (let i = end;; i = back[i]) {
        steps.push({ x: (i % COLS + 0.5) * TILE, y: (Math.floor(i / COLS) + 0.5) * TILE });
        if (i === start) break;
      }
      const clear = (a, b) => {
        const dx = b.x - a.x, dy = b.y - a.y, n = Math.ceil(Math.hypot(dx, dy) / 8);
        for (let j = 1; j < n; j++) if (!open(a.x + dx*j/n, a.y + dy*j/n, 17, true)) return false;
        return true;
      };
      const path = [];
      for (let i = steps.length - 1; i >= 0; i--) {
        const a = path.at(-1) || from;
        while (i > 0 && clear(a, steps[i-1])) i--;
        path.push(steps[i]);
      }
      return path;
    }
    // A weighted flow field. Breaking a barrier costs several steps, so a
    // short detour is attractive. A sealed-in knight is always reachable.
    const costs = new Float32Array(COLS * ROWS);
    const turn = new Int16Array(COLS * ROWS);
    let dirty = true, last = -1;
    function updateFlow(player) {
      const start = index(col(player.x), row(player.y));
      if (!dirty && start === last) return;
      last = start; dirty = false;
      const q = [start];
      costs.fill(Infinity); costs[start] = 0; turn.fill(-1);
      for (let head = 0; head < q.length; head++) {
        const i = q[head], c = i % COLS, r = Math.floor(i / COLS);
        const obstacle = block(c, r);
        const next = costs[i] + (obstacle ? (obstacle.kind === "barrier" ? 7 : 4) : 1);
        for (const [dc, dr] of dirs) {
          const j = index(c + dc, r + dr);
          if (tile(c + dc, r + dr) === "#" || costs[j] <= next) continue;
          costs[j] = next; turn[j] = i; q.push(j);
        }
      }
    }
    function waypoint(x, y) {
      const i = index(col(x), row(y));
      let j = turn[i];
      if (j === -1) return null;
      // Cut across open floor, never across the inside corner of a wall.
      const k = turn[j];
      if (k >= 0 && !block(j % COLS, Math.floor(j / COLS))) {
        const other = i + k - j;
        if (other === j || !solid(other % COLS, Math.floor(other / COLS))) j = k;
      }
      const c = j % COLS, r = Math.floor(j / COLS);
      return { x: c * TILE + 20, y: r * TILE + 20, obstacle: block(c, r) };
    }
    return { name, grid, tile, barriers, blocks, block, addBarrier, removeBlock, solid, fog, blocked, open, route, updateFlow, waypoint };
  }
  return { col, row, index, overlaps, connected, create };
});
