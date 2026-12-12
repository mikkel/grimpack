/* Same scouting report before a decision and during spectator play.
   RoadRaid reads commitments, never individual targets or future inputs. */
window.RoadTimetable = (() => {
  "use strict";
  const notes = [
    "The company comes first. Watch the gold path.",
    "The first company shields the thief at the same gate.",
    "Two neighbouring gates. Keep both approaches in reach.",
    "Opposite gates. Let the first company come to you.",
  ];
  // Only claim the enemy changed its mind when replaying the same
  // comparison without history actually picks a different attack.
  function tell(plan) {
    const decision = plan.strategy;
    if (!decision || decision.neutral === decision.pick || !Number.isInteger(decision.neutral)) return "";
    const index = decision.mix.indexOf(Math.max(...decision.mix));
    if (decision.mix[index] < 0.39) return "";
    return [
      "The thief expects you to cover both fronts.",
      "The thief expects your towers to stay put.",
      "The thief expects you to watch the crowd.",
      "The thief expects a guard at the fire.",
    ][index];
  }
  function intent(plan) {
    if (plan.chief)
      return plan.band.length ? "The companies you passed return as elites." : "No company reached the bell.";
    if (!plan.raid) return "The thief follows the gold path. Meet it at the fire.";
    return [notes[plan.raid.form], tell(plan)].filter(Boolean).join(" ");
  }
  function show(plan, subdued = false) {
    const name = plan.chief ? "The great bell" : plan.raid ? RoadRaid.names[plan.raid.form] : "The thief";
    const sigil = subdued ? "" : '<span aria-hidden="true" class="effigy ' + (plan.chief || "thief") + '"></span>';
    const rows = RoadRaid.events(plan).map(
      (o) =>
        '<li class="' +
        o.kind +
        '" data-tick="' +
        o.tick +
        '"><span>' +
        o.tick / 60 +
        "s</span><span>" +
        o.gate +
        "</span><div>" +
        o.name +
        (o.home && (plan.called || plan.chief) ? "<small>From " + o.home + "</small>" : "") +
        "</div></li>",
    );
    return (
      '<section class="timetable"><div>' +
      sigil +
      "<div><b>" +
      name +
      "</b><span>" +
      intent(plan) +
      '</span></div></div><ol aria-label="Key arrivals">' +
      rows.join("") +
      "</ol></section>"
    );
  }
  return { show, intent, tell };
})();
