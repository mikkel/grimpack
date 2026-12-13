/* One quiet dawn, reconstructed in a private engine. The playthrough
   only keeps the floor it used. Inspecting alternatives must never
   change a pack, draw a new layout or move the live inference meter. */
(function (root, build) {
  if (typeof module !== "undefined" && module.exports)
    module.exports = build(
      require("../engine.js"),
      require("./ledger.js"),
      require("./nets.js"),
      require("./trained.js"),
      require("./chapter.js"),
    );
  else root.RoadPlans = build(root.GrimEngine, root.RoadLedger, root.RoadNets, root.RoadModels, root.RoadChapter);
})(globalThis, function (E, Ledger, Nets, Models, Chapter) {
  "use strict";

  function inspect(dawn, chosen) {
    const d = Ledger.parse(dawn);
    const night = d.wave + 1;
    const site = chosen.site.id,
      called = !!chosen.called;
    if ((night === 1 ? d.phase !== "build" : d.phase !== "road") || chosen.site.night !== night)
      throw Error("The floor does not belong to this dawn");
    // Night 1 is already built in its checkpoint. Re-create the clean
    // start in this case only. Subsequent dawns have all their costs,
    // wounds, promises, habits and towers exactly as the knight left them.
    function create(rules) {
      return E.create({
        campaign: true,
        seed: d.seed,
        difficulty: d.difficulty,
        horde: d.horde,
        checkpoint: night === 1 ? null : dawn,
        rules,
      });
    }
    const draws = [];
    const record = (m, index) => {
      if (m === Models.masonry) draws.push(index);
    };
    let found;
    const s = Nets.withObserver(record, () =>
      create({
        plans(list, finals, result) {
          if (list[0].site.id !== site) return;
          // Restoring the prior floor can also need draws. Take just
          // those made as this site was being proposed.
          found = { list, finals, result, atoms: draws.slice(-list.length) };
        },
      }),
    );
    if (!found) throw Error("Unreachable floor");
    const { list, finals, result, atoms } = found;
    const here = night === 1 ? s.road.current : s.road.offers.find((t) => t.site.id === site);
    if (here.proposal !== chosen.proposal || list.length !== 8 || atoms.length !== 8 || finals.length !== 3)
      throw Error("The floor selection changed");
    const built = here.proposal;
    const selected = finals[result?.index ?? 0].proposal;
    const plates = list.map((rough, rank) => {
      const id = rough.proposal;
      const index = finals.findIndex((o) => o.proposal === id);
      const original = index < 0 ? rough : finals[index];
      const plan = called ? original.early || Chapter.ringNow(s, original) : original;
      return {
        id,
        rank,
        atom: atoms[id],
        index,
        built: id === built,
        score: result?.scores[index],
        estimate: result?.estimates[index],
        plan,
      };
    });
    // Force the finalist at the same point the study makes its
    // intervention. Its own thief picks from its own four attacks.
    // Travel normally. Only then save a new, single-night build.
    function prepare(id) {
      const tile = plates.find((t) => t.id === id);
      if (!tile || tile.index < 0) throw Error("Only a surveyed finalist has a full attack plan");
      return Nets.withObserver(null, () => {
        const trial = create({
          landscape(state, options) {
            if (options[0].site.id !== site) return options[0];
            const wanted = options.find((o) => o.proposal === id);
            if (!wanted) throw Error("A finalist went missing");
            return wanted;
          },
        });
        if (night > 1 && !trial.travel(site, called)) throw Error("Cannot enter this floor");
        const plan = trial.road.current;
        const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
        if (
          plan.site.id !== site ||
          plan.proposal !== id ||
          !!plan.called !== called ||
          !equal(plan.raid, tile.plan.raid) ||
          !equal(plan.assault, tile.plan.assault) ||
          !equal(plan.forecast.tickets, tile.plan.forecast.tickets)
        )
          throw Error("The attack changed");
        const checkpoint = trial.checkpoint();
        if (!checkpoint) throw Error("No tower draft at this point");
        return checkpoint;
      });
    }
    return {
      night,
      site,
      called,
      plates,
      built,
      selected,
      rows: Models.masonry.rows,
      first: list[0].proposal,
      front: finals[0].proposal,
      lights: s.lights.slice(),
      prepare,
    };
  }

  return { inspect };
});
