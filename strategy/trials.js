/* Read-only release evidence. Game code paints the saved positions,
   with no ticks, audio, storage, or simulation running in this page. */
"use strict";
const $ = (id) => document.getElementById(id);
const G = window.GRIM;
const profiles = {
  core: [
    "Central towers",
    "Place each tower near the center and leave it there. Both players can still use barricades.",
  ],
  fixed: ["Fixed sites", "Choose a site using the opening lanes, then leave each tower where it was first built."],
  bare: [
    "No barricades",
    "Reposition towers at dawn as usual, but give up walls, chains and the cover they provide.",
  ],
  stack: [
    "Center only",
    "Keep towers near the center and skip all barricades. The planner can change sites and use chains.",
  ],
  sentry: ["Perches first", "Give elevated sites a stronger preference when choosing a place to build."],
  slow: ["Slower reactions", "Make a combat decision every 0.3 seconds. The planner decides every 0.2 seconds."],
  auto: ["Auto-aim", "Let the crossbow and bell choose all targets automatically."],
  noBell: ["No Knell", "Leave the action bell silent. Dashes and Grave Bell towers still work."],
  field: [
    "Simple combat",
    "Use the planner’s building decisions, then fight with a simpler counterattack and pursuit routine.",
  ],
  novice: ["Cautious combat", "Use the planner’s builder with the slower Pilgrim movement and timing."],
  neglect: [
    "Ignore fires",
    "Stay near the center when building, skip barricades and give the thief no special attention.",
  ],
  counter: ["Counter fighter", "Use a basic central build and chase the thief while timing dashes and bells."],
  kite: [
    "Kiting fighter",
    "Use a basic central build, dodge threats and rely on the crossbow without ringing the Knell.",
  ],
  pilgrim: ["Pilgrim", "A slower player with a simpler draft and movement rules."],
  default: [
    "Original planner",
    "Use the same planning code with all sixteen preferences at their original values.",
  ],
  seed: ["Initial finalist", "Use the best validated player from the first 64 candidates."],
  particle: [
    "ParticleGAN",
    "Use the best validated player proposed by ParticleGAN. It learned from successful strategies in an earlier set of simulations.",
  ],
  uniform: ["Random finalist", "Use the best validated player from the fresh random candidates."],
  "pilot-seed": ["Early finalist", "Transfer the best initial player from an earlier version of the rules."],
  "pilot-particle": ["Early ParticleGAN", "Transfer the best ParticleGAN player from the earlier rules."],
  "pilot-uniform": ["Early random", "Transfer the best fresh random candidate from the earlier rules."],
};
const corners = ["NW", "NE", "SW", "SE"];
const floorURL = (seed, mode) => "./?seed=" + seed + "&mode=" + mode + "&horde=classic";
const result = (value) => (value === "U" ? "Unbroken" : value === "W" ? "Won" : "Fell on Night " + (+value + 1));
const symbol = (value) => (value === "U" ? "★" : value === "W" ? "✓" : String(+value + 1));
const label = (n, word) => n + " " + word + (n === 1 ? "" : "s");
const read = (file) =>
  fetch("docs/run-reports/v22-" + file + ".json?v=25.1.1").then((res) => {
    if (!res.ok) throw Error("Cannot read " + file);
    return res.json();
  });

// Rebuild just the visible formation. Removed rubble must stay gone or
// its old shadow will block a shot or redirect the opening approach.
function restore(seed, difficulty, night, plan) {
  const s = GrimEngine.create({ seed, difficulty, horde:"classic" }),
    map = s.map;
  const rocks = new Map(plan.rocks);
  for (const [key, b] of map.blocks) {
    if (rocks.has(key)) b.hp = rocks.get(key);
    else map.removeBlock(b);
  }
  for (const [k, hp] of plan.walls) map.addBarrier(k % G.COLS, Math.floor(k / G.COLS)).hp = hp;
  s.wave = night - 1;
  [s.player.x, s.player.y] = plan.knight;
  s.omen = G.OMENS.find((o) => o.id === plan.omen);
  s.lights = [...plan.fire].map((x) => x === "1");
  s.towers = plan.towers.map(([type, level, rarityIdx, x, y]) => ({
    type,
    level,
    rarityIdx,
    x,
    y,
    body: true,
    faceA: 0,
  }));
  s.wires = Procession.links(map, s.towers);
  s.forecast = Procession.score(s, night);
  if ((s.forecast.watch?.id ?? null) !== plan.target) throw Error("Incorrect fire on seed " + seed);
  return s;
}

function board(node) {
  node.append($("panel").content.cloneNode(true));
  const sel = (k) => node.querySelector(k),
    canvas = sel("canvas"),
    buttons = sel(".towers");
  let s, plan, selected, raf;
  const draw = () => {
    raf = 0;
    if (s) arena.render(s, { mouse: { inside: false }, selected: s.towers[selected] });
  };
  function invalidate() {
    if (!raf) raf = requestAnimationFrame(draw);
  }
  const arena = GrimArena(canvas, { reduced: true, subdued: true }, () => {}, null, invalidate);
  document.fonts.ready.then(invalidate);
  function choose(i) {
    selected = i;
    [...buttons.children].forEach((b, j) => b.setAttribute("aria-pressed", i === j));
    const tower = s.towers[i],
      stats = GrimCards.towerLive(s, tower);
    const view = Procession.survey(s, tower, stats);
    const lanes = view.lanes?.map((g) => g.abbr) || [];
    if (view.thief) lanes.push("thief");
    const where = stats.high ? "Perch" : GrimCards.inside(s, tower) ? "Ring" : "Floor";
    const text =
      view.haste != null
        ? "Haste on " + label(view.haste, "tower")
        : (lanes.join(" + ") || "No outer lane") + " · " + plan.damage[i] + " damage";
    sel(".site").innerHTML =
      "<b>" + G.CARD[tower.type].name + " · Lv " + tower.level + "</b> · " + where + "<br>" + text;
    invalidate();
  }
  canvas.addEventListener("click", (event) => {
    if (!s) return;
    const box = canvas.getBoundingClientRect();
    const x = ((event.clientX - box.x) * G.WORLD.w) / box.width,
      y = ((event.clientY - box.y) * G.WORLD.h) / box.height;
    const distances = s.towers.map((t) => Math.hypot(x - t.x, y - t.y));
    const closest = Math.min(...distances);
    if (closest <= 49) choose(distances.indexOf(closest));
  });
  return (title, sample, mode, night, id, end) => {
    const nights = sample[mode][id];
    plan = nights[night - 1];
    buttons.replaceChildren();
    sel("h3").textContent = title;
    sel("strong").hidden = !!plan;
    canvas.hidden = !plan;
    if (!plan) {
      s = null;
      sel("strong").textContent = result(end);
      sel(".outcome").textContent = "This player never reached Night " + night + ".";
      sel(".site").textContent = "";
      return;
    }
    s = restore(sample.seed, mode, night, plan);
    arena.reset();
    const done = Number(end) === night - 1 ? "Defeat" : "Cleared";
    const corner =
      plan.target === null
        ? ""
        : corners[plan.target] + " fire " + (plan.saved ? "saved" : plan.stolen ? "lost" : "at risk") + " · ";
    sel(".outcome").textContent = done + " · " + corner + label(plan.hits, "hit") + " · " + plan.trips + " snared";
    canvas.setAttribute(
      "aria-label",
      title +
        " on " +
        sample.name +
        ". " +
        label(s.towers.length, "tower") +
        ", " +
        label(s.wires.length, "chain") +
        ". " +
        plan.chain +
        " chain damage.",
    );
    s.towers.forEach((t, i) => {
      const b = document.createElement("button"),
        card = G.CARD[t.type];
      b.innerHTML = '<img src="' + card.art + '" alt=""><b>' + t.level + "</b>";
      b.title = card.name + " · Lv " + t.level;
      b.setAttribute("aria-label", b.title);
      b.onclick = () => choose(i);
      buttons.appendChild(b);
    });
    choose(plan.damage.indexOf(Math.max(...plan.damage)));
  };
}

function metrics(night, rows) {
  const a = rows.map((r) => r.nights[night - 1]);
  const pair = (key, suffix = "") => a.map((n) => (n[key] == null ? "—" : n[key] + suffix));
  const data = [
    ["Cleared / reached", a.map((n) => n.cleared + " / " + n.reached)],
    ["Below 30 HP", pair("under30")],
    ...(G.NIGHTS[night - 1].thief
      ? [["Fires saved / lost", a.map((n) => n.saved + " / " + n.stolen)]]
      : [
          ["Median boss time", pair("medianBoss", "s")],
          ["Waves sheltered", pair("sheltered")],
        ]),
    ["Mean hits taken", pair("hits")],
    ["Mean tower damage share", pair("towerPct", "%")],
    ["Mean chain catches", pair("trips")],
    ["Mean towers moved", pair("moved")],
    ["Mean time under pressure", pair("pressure", "%")],
    ["Median fight", pair("medianSeconds", "s")],
    ["Median longest lull", pair("medianQuiet", "s")],
  ];
  $("tableNight").textContent = "Night " + night;
  $("metrics").innerHTML = data
    .map(([key, v]) => '<tr><th scope="row">' + key + "</th><td>" + v[0] + "</td><td>" + v[1] + "</td></tr>")
    .join("");
}
function seedList(rows, data, mode, against) {
  $("order").textContent = "Planner on the left, " + against + " on the right.";
  $("seeds").replaceChildren();
  for (let i = 0; i < data.count; i++) {
    const seed = data.seed + i,
      a = document.createElement("a"),
      [x, y] = rows.map((r) => r.record[i]);
    a.innerHTML = "<span>" + seed + "</span><b>" + symbol(x) + "</b><b>" + symbol(y) + "</b>";
    a.title =
      "Play seed " +
      seed +
      " on " +
      G.DIFFS[mode].name +
      ". Planner · " +
      result(x) +
      ". " +
      against +
      " · " +
      result(y) +
      ".";
    a.setAttribute("aria-label", a.title);
    a.href = floorURL(seed, mode);
    $("seeds").appendChild(a);
  }
}
function example(sample, mode, night, opponent) {
  const note = $("example");
  const colonnade = { seed: 69641, night: 3, label: "Compare two Frost Obelisks on Night 3" };
  const choir = { seed: 69647, night: 1, label: "See the center save a fire on Night 1" };
  const isMatch = (scene) =>
    mode === "torment" && opponent === "core" && sample.seed === scene.seed && night === scene.night;
  const next = isMatch(colonnade) ? choir : colonnade;
  const link = document.createElement("a");
  link.href =
    "strategy/?" + new URLSearchParams({ seed: next.seed, night: next.night, mode: "torment", vs: "core" });
  link.textContent = next.label + " →";
  const text = isMatch(colonnade)
    ? "Both players brought the same three level 2 towers. The Frost Obelisk in the ring dealt more damage than the one on the perch. Only the planner kept the southwest fire. Look at the barricades and the position of the Font, too."
    : isMatch(choir)
      ? "Each player started with one Grave Bell and one barricade. The planner snared twelve enemies and lost the fire. The central defense snared just two and saved it. Neither knight took a hit."
      : "";
  note.replaceChildren(...(text ? [text, document.createElement("br")] : []), link);
}
async function main() {
  const [data, plans] = await Promise.all([read("balance"), read("plans")]);
  if (data.digest !== plans.digest) throw Error("Campaign and board versions differ.");
  const target = data.selected,
    params = new URLSearchParams(location.search);
  const left = board($("left")),
    right = board($("right"));
  const opponent = $("opponent"),
    floor = $("floor");
  for (const [key, [title]] of Object.entries(profiles)) if (key !== target) opponent.add(new Option(title, key));
  for (const sample of plans.samples) floor.add(new Option(sample.name, sample.seed));
  if ([...opponent.options].some((o) => o.value === params.get("vs"))) opponent.value = params.get("vs");
  if ([...floor.options].some((o) => o.value === params.get("seed"))) floor.value = params.get("seed");
  let mode = params.get("mode") === "vigil" ? "vigil" : "torment";
  const requested = Number(params.get("night"));
  let night = Number.isInteger(requested) && requested >= 1 && requested <= 10 ? requested : 3;
  const measure = $("measure");
  if ([...measure.options].some((o) => o.value === params.get("stat"))) measure.value = params.get("stat");
  const percentage = () => ["pressure", "towerPct"].includes(measure.value);
  const format = (v) => (v == null ? "—" : percentage() ? Math.round(v) + "%" : String(+v.toFixed(1)));
  const columns = G.NIGHTS.map((n, i) => {
    const b = document.createElement("button");
    b.onclick = () => {
      night = i + 1;
      inspect();
    };
    $("survival").appendChild(b);
    return b;
  });
  const rows = () => [data.results[mode][target], data.results[mode][opponent.value]];
  const score = (r) => r.wins + "/" + data.count + " won · " + r.unbroken + " Unbroken";
  function inspect() {
    const sample = plans.samples.find((x) => String(x.seed) === floor.value);
    const [a, b] = rows(),
      index = sample.seed - data.seed;
    const n = G.waveSpec(night);
    $("nightTitle").textContent = "Night " + night + " · " + n.name;
    $("nightTip").textContent = n.tip;
    $("previous").disabled = night === 1;
    $("next").disabled = night === 10;
    $("try").href = floorURL(sample.seed, mode);
    $("try").textContent = "Play seed " + sample.seed + " →";
    columns.forEach((b, i) => b.setAttribute("aria-pressed", night === i + 1));
    left("Planner", sample, mode, night, target, a.record[index]);
    right(profiles[opponent.value][0], sample, mode, night, opponent.value, b.record[index]);
    example(sample, mode, night, opponent.value);
    metrics(night, [a, b]);
    const values = [a, b].map((r) => format(r.nights[night - 1][measure.value]));
    $("values").innerHTML =
      "Night " +
      night +
      " · <b>Planner " +
      values[0] +
      "</b> · <b>" +
      profiles[opponent.value][0] +
      " " +
      values[1] +
      "</b>";
    const query = new URLSearchParams({ mode, vs: opponent.value, night, seed: sample.seed, stat: measure.value });
    history.replaceState(null, "", location.pathname + "?" + query);
  }
  function compare() {
    const [a, b] = rows();
    const [title, detail] = profiles[opponent.value];
    $("vigil").setAttribute("aria-pressed", mode === "vigil");
    $("torment").setAttribute("aria-pressed", mode === "torment");
    $("explanation").textContent = detail;
    $("leftWins").textContent = score(a);
    $("rightWins").textContent = score(b);
    $("alternative").textContent = $("otherName").textContent = title;
    const pair = b.paired;
    $("pairs").textContent =
      "Both won " +
      pair.both +
      " · Planner alone " +
      pair.referenceOnly +
      " · " +
      title +
      " alone " +
      pair.thisOnly +
      " · Both lost " +
      pair.neither;
    const key = measure.value;
    const max = percentage()
      ? 100
      : key === "cleared"
        ? data.count
        : Math.ceil(Math.max(1, ...[a, b].flatMap((r) => r.nights.map((n) => n[key]))));
    columns.forEach((btn, i) => {
      const counts = [a, b].map((r) => r.nights[i][key]);
      const bars = counts
        .map((v) => '<i style="height:' + (100 * v) / max + '%"><em>' + format(v) + "</em></i>")
        .join("");
      btn.innerHTML = '<span class="bars">' + bars + "</span><b>" + (i + 1) + "</b>";
      btn.title =
        measure.selectedOptions[0].text +
        " · Night " +
        (i + 1) +
        " · Planner " +
        format(counts[0]) +
        " · " +
        title +
        " " +
        format(counts[1]);
      btn.setAttribute("aria-label", btn.title);
    });
    seedList([a, b], data, mode, title);
    inspect();
  }
  $("previous").onclick = () => {
    night--;
    inspect();
  };
  $("next").onclick = () => {
    night++;
    inspect();
  };
  for (const k of ["vigil", "torment"])
    $(k).onclick = () => {
      mode = k;
      compare();
    };
  floor.onchange = inspect;
  measure.onchange = compare;
  opponent.onchange = compare;
  $("scope").textContent =
    "Grimpack v22 · " +
    data.runs.toLocaleString("en-US") +
    " campaigns · " +
    data.nights.toLocaleString("en-US") +
    " nights played · " +
    Object.keys(data.results.vigil).length +
    " players on two difficulties.";
  $("loading").hidden = true;
  $("trials").hidden = false;
  compare();
}
main().catch((e) => {
  console.error(e);
  $("trials").hidden = true;
  $("loading").hidden = false;
  $("loading").textContent =
    "The campaign files could not be loaded. Open the hosted page or use the methods link below.";
});
