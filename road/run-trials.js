/* Same scripts and arithmetic as the spectator. Keep expensive branch
   comparisons off the input thread. A worker receives anonymous game
   state from this tab and is discarded when the comparison closes. */
"use strict";
importScripts(
  "../road/math.js?v=24.0.5",
  "../balance.js?v=24.0.5",
  "../cards.js?v=24.0.5",
  "../assets/matter.min.js?v=1",
  "../cathedral.js?v=24.0.5",
  "../physics.js?v=24.0.5",
  "../ritual.js?v=24.0.5",
  "../procession.js?v=24.0.5",
  "../tracking.js?v=24.0.5",
  "../hunt-tracker.js?v=24.0.5",
  "../hunt-policy.js?v=24.0.5",
  "../hunt.js?v=24.0.5",
  "../road/nets.js?v=24.0.5",
  "../road/trained.js?v=24.0.5",
  "../road/sight.js?v=24.0.5",
  "../road/volley.js?v=24.0.5",
  "../road/pilgrimage.js?v=24.0.5",
  "../road/masonry.js?v=24.0.5",
  "../road/survey.js?v=24.0.5",
  "../road/seer.js?v=24.0.5",
  "../road/council.js?v=24.0.5",
  "../road/garrison.js?v=24.0.5",
  "../road/chains.js?v=24.0.5",
  "../road/prospect.js?v=24.0.5",
  "../road/embers.js?v=24.0.5",
  "../road/raid.js?v=24.0.5",
  "../road/stratagem.js?v=24.0.5",
  "../road/fates.js?v=24.0.5",
  "../road/grounds.js?v=24.0.5",
  "../road/chapter.js?v=24.0.5",
  "../road/calls.js?v=24.0.5",
  "../road/stalker.js?v=24.0.5",
  "../road/ledger.js?v=24.0.5",
  "../road/cords.js?v=24.0.5",
  "../road/campaign.js?v=24.0.5",
  "../engine.js?v=24.0.5",
  "../tools/bot.js?v=24.0.5",
  "../tools/tactician.js?v=24.0.5",
  "../hunt/knight.js?v=24.0.5",
  "../road/footwork.js?v=24.0.5",
  "../tools/road/player.js?v=24.0.5",
  "../road/witness.js?v=24.0.5",
);
self.onmessage = ({ data }) => {
  for (const update of RoadWitness.batch(data)) {
    // Simulation steps cost more than painting the clock. Send at most
    // one progress message per simulated second, plus each milestone.
    if (update.result || update.progress.first || update.progress.tick % 180 === 0) postMessage(update);
  }
};
