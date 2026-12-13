"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const J = require("../road/pilgrimage.js");
const F = require("../road/folio.js");

test("ink returns one night at a time, across seeds and across different roads", () => {
  const held = new Map();
  const lines = new Set();
  const origin = J.graph(5);
  let walks = 0;
  // Four journeys can collect every inscription. Night 8 alone needs four.
  for (const route of ["0000000", "0101001", "1010110", "1111111"]) {
    const sites = J.graph(++walks * 102391);
    let at = sites[0][0],
      i = 0;
    while (at) {
      const entry = at.id;
      const before = F.leaves(held);
      held.set(entry, 1);
      const pages = F.leaves(held);
      const n = at.night - 1;
      const names = origin[n].map((p) => p.id);
      const own = names.filter((id) => held.has(id));
      assert.equal(pages[n].found, own.length);
      assert.equal(!!pages[n].line, own.length === names.length);
      if (pages[n].line) lines.add(pages[n].line);
      assert.deepEqual(
        pages.filter((_, j) => j !== n),
        before.filter((_, j) => j !== n),
      );
      const e = at.exits.length === 2 ? Number(route[i++]) : 0;
      at = sites[at.night]?.[at.exits[e]];
    }
  }
  assert.equal(held.size, F.count);
  assert.equal(lines.size, 10);
});

test("missing places count only a single walk, conditional on each first road", () => {
  const sites = J.graph(7);
  for (const row of sites)
    for (const site of row) {
      const road = { sites, current: { site } },
        blank = F.paths(road, new Set());
      for (const p of sites.flat()) {
        const reachable = J.trail(road, p.id);
        assert.equal(blank.has(p.id), !!reachable);
        if (!reachable) continue;
        const { via } = blank.get(p.id);
        for (const i of site.exits) {
          const first = sites[site.night][i];
          assert.equal(via.has(first), reachable.path.has(first));
          if (via.has(first)) assert.equal(via.get(first), 10 - site.night);
        }
      }
    }
  const held = new Set(["1.0", "2.1", "3.1"]);
  const road = { sites, current: { site: sites[0][0] } };
  const before = JSON.stringify(road);
  const start = F.paths(road, held);
  assert.match(F.route(start.get("3.0")), /Via Drowned Parish.*9 new/);
  assert.match(F.route(start.get("3.2")), /Via The Bell Kiln.*8 new/);
  assert.match(F.route(start.get("8.3")), /Either road.*9 new.*Drowned Parish.*8 via The Bell Kiln/);
  assert.equal(JSON.stringify(road), before);
  assert.deepEqual([...held], ["1.0", "2.1", "3.1"]);
});
