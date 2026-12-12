/* The unit of uncertainty is a whole seed. A fork and all its replies
   remain together in every replicate. No dependence on job completion order. */
"use strict";
const { rng } = require("../../balance.js");
const total = (a, f = (x) => x) => a.reduce((v, item, i) => v + Number(f(item, i)), 0);
const round = (n) => +n.toFixed(5);
const mean = (a, f) => (a.length ? round(total(a, f) / a.length) : null);
function by(items, select, calc) {
  const grouped = new Map();
  for (const row of items) {
    const key = select(row);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(row);
  }
  return Object.fromEntries(
    [...grouped].sort(([a], [b]) => String(a).localeCompare(String(b), "en")).map(([k, rows]) => [k, calc(rows)]),
  );
}
function bootstrap(counter, names, n = 2000) {
  if (!counter.length || !counter.some((k) => k[0])) return null;
  if (counter.some((r) => r.length !== names.length + 1 || !r.every(Number.isFinite) || r[0] < 0))
    throw Error("Expected one count and a finite sum per metric in each sampling unit");
  const dice = rng(0xefc1ad04);
  const samples = names.map(() => []);
  for (let b = 0; b < n; b++) {
    const sums = new Float64Array(names.length + 1);
    for (let i = 0; i < counter.length; i++) {
      const a = counter[Math.floor(dice() * counter.length)];
      for (let j = 0; j < a.length; j++) sums[j] += a[j];
    }
    if (!sums[0]) continue;
    for (const [j, list] of samples.entries()) list.push(sums[j + 1] / sums[0]);
  }
  return Object.fromEntries(
    samples.map((a, i) => {
      a.sort((x, y) => x - y);
      return [names[i], [0.025, 0.975].map((p) => round(a[Math.floor(a.length * p)]))];
    }),
  );
}
function intervals(groups, metrics, n) {
  const keys = Object.keys(metrics);
  const counts = groups.map((group) => [group.length, ...keys.map((key) => total(group, metrics[key]))]);
  return bootstrap(counts, keys, n);
}
module.exports = { total, round, mean, by, bootstrap, intervals };
