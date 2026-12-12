/* Browse the paired Torment results without preloading the study or
   re-running a game. Watch re-simulates a seed in the current browser. */
window.GrimLedger = function (sync, choose) {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const dialog = $("trials-window"),
    link = $("browse");
  if (location.protocol === "file:") return;
  if (!dialog.showModal) {
    link.href = dialog.querySelector(".sources").href;
    return;
  }
  const map = $("trial-map"),
    sort = $("trial-sort"),
    status = $("ledger-state");
  const names = Cathedral.names,
    perPage = 4;
  let pairs,
    page = 0,
    loading = false;
  for (const name of names) map.append(new Option(name, name));
  const element = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  const regular = (e) => !e.shiftKey && !e.metaKey && !e.altKey && !e.ctrlKey;
  function unpack(report) {
    if (report.player !== "particle6" || !report.recovered) throw Error("Wrong trial set");
    const { hunt, classic } = report.records;
    if (!hunt.length || hunt.length !== classic.length) throw Error("Unpaired trials");
    function result([, done, hits, cause]) {
      return { hits, cause, won: done === 10, lights: cause === "Last light" };
    }
    return hunt.map((r, i) => {
      const seed = r[0],
        night = report.spotlight[i];
      if (classic[i][0] !== seed || !Number.isInteger(night) || night < 1 || night > 10)
        throw Error("Invalid trial");
      return {
        seed,
        night,
        place: names[Math.floor(GRIM.rng(seed)() * names.length)],
        hunt: result(r),
        classic: result(classic[i]),
      };
    });
  }
  function totals(rows, key, name) {
    let kills = 0,
      lights = 0,
      hits = 0;
    for (const pair of rows) {
      const r = pair[key];
      if (r.lights) lights++;
      else if (!r.won) kills++;
      hits += r.hits;
    }
    const tr = document.createElement("tr"),
      head = element("th", name);
    head.scope = "row";
    tr.append(head);
    for (const value of [kills, lights, rows.length - kills - lights, (hits / rows.length).toFixed(1)])
      tr.append(element("td", value));
    return tr;
  }
  function line(side, r) {
    const text = side + " " + r.hits + (r.hits === 1 ? " hit" : " hits");
    const el = element("span", text);
    if (!r.won) el.append(element("b", r.lights ? " · Last fire lost" : " · Fell to " + r.cause));
    return el;
  }
  function card(pair) {
    const { place, seed, night, hunt, classic } = pair;
    const li = document.createElement("li"),
      info = document.createElement("div");
    info.append(element("strong", place + " · " + seed), line("Hunt", hunt), line("Classic", classic));
    const watch = element("a", "Watch"),
      play = element("a", "Play");
    const url = new URL(location.href);
    url.hash = "";
    url.search = new URLSearchParams({ seed, mode: "torment", night });
    watch.href = url.href;
    watch.setAttribute("aria-label", "Watch night " + night + " of seed " + seed);
    watch.onclick = (e) => {
      if (!regular(e)) return;
      e.preventDefault();
      dialog.close();
      choose(seed, night);
    };
    play.href = "./?mode=torment&seed=" + seed;
    play.setAttribute("aria-label", "Play seed " + seed + " on Torment");
    li.append(info, watch, play);
    return li;
  }
  const lead = (r) => r.hunt.hits - r.classic.hits;
  const order = {
    // Put a knockout that Classic missed at the front. Use all games
    // for the totals above, including those where both knights held.
    fall: (r) => {
      if (!r.hunt.won && !r.hunt.lights) return r.classic.won ? 4 : 3;
      if (r.hunt.lights) return 2;
      return r.classic.won ? 0 : 1;
    },
    hunt: (r) => r.hunt.hits,
    few: (r) => -r.hunt.hits,
    lead,
    behind: (r) => -lead(r),
    seed: (r) => -r.seed,
  };
  function render(index = 0) {
    const rows = pairs.filter((pair) => !map.value || pair.place === map.value);
    const weight = order[sort.value];
    rows.sort(
      (a, b) =>
        weight(b) - weight(a) || (sort.value === "fall" ? b.hunt.hits - a.hunt.hits : 0) || a.seed - b.seed,
    );
    page = index;
    const start = index * perPage,
      end = Math.min(rows.length, start + perPage);
    $("trial-totals").replaceChildren(totals(rows, "hunt", "Hunt"), totals(rows, "classic", "Classic"));
    $("trial-list").replaceChildren(...rows.slice(start, end).map(card));
    $("trial-list").start = start + 1;
    $("trial-page").textContent = start + 1 + "–" + end + " of " + rows.length + " seeds";
    $("prev-page").disabled = start === 0;
    $("next-page").disabled = end === rows.length;
    $("ledger-state").textContent = rows.length + " paired seeds · Both packs faced the same knight.";
    $("trial-body").hidden = false;
  }
  map.onchange = sort.onchange = () => render();
  $("prev-page").onclick = () => render(page - 1);
  $("next-page").onclick = () => render(page + 1);
  function hash(value) {
    try {
      const url = new URL(location.href);
      url.hash = value;
      history.replaceState(null, "", url);
    } catch {
      /* Browsers may restrict changing history. */
    }
  }
  async function open() {
    if (!dialog.open) dialog.showModal();
    hash("trials");
    sync();
    if (pairs || loading) return;
    loading = true;
    status.textContent = "Opening the records…";
    try {
      const res = await fetch(link.dataset.source);
      if (!res.ok) throw Error("Records unavailable");
      pairs = unpack(await res.json());
      render();
    } catch {
      pairs = null;
      const retry = element("button", "Try again");
      retry.onclick = open;
      status.replaceChildren("Couldn’t load the trial results. ", retry);
    } finally {
      loading = false;
    }
  }
  link.onclick = (e) => {
    if (regular(e)) {
      e.preventDefault();
      open();
    }
  };
  $("leave-trials").onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  dialog.onclose = () => {
    if (location.hash === "#trials") hash("");
    sync();
  };
  if (location.hash === "#trials") open();
};
