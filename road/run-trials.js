/* Same scripts and arithmetic as the spectator. Keep expensive branch
   comparisons off the input thread. A worker receives anonymous game
   state from this tab and is discarded when the comparison closes. */
"use strict";
importScripts(
  "../hunt/math.js?v=24.0.0",
  "../balance.js?v=24.0.0",
  "../cards.js?v=24.0.0",
  "../assets/matter.min.js?v=1",
  "../cathedral.js?v=24.0.0",
  "../physics.js?v=24.0.0",
  "../ritual.js?v=24.0.0",
  "../procession.js?v=24.0.0",
  "../tracking.js?v=24.0.0",
  "../hunt-tracker.js?v=24.0.0",
  "../hunt-policy.js?v=24.0.0",
  "../hunt.js?v=24.0.0",
  "../road/nets.js?v=24.0.0",
  "../road/trained.js?v=24.0.0",
  "../road/sight.js?v=24.0.0",
  "../road/volley.js?v=24.0.0",
  "../road/pilgrimage.js?v=24.0.0",
  "../road/masonry.js?v=24.0.0",
  "../road/survey.js?v=24.0.0",
  "../road/seer.js?v=24.0.0",
  "../road/council.js?v=24.0.0",
  "../road/garrison.js?v=24.0.0",
  "../road/chains.js?v=24.0.0",
  "../road/prospect.js?v=24.0.0",
  "../road/embers.js?v=24.0.0",
  "../road/raid.js?v=24.0.0",
  "../road/stratagem.js?v=24.0.0",
  "../road/fates.js?v=24.0.0",
  "../road/grounds.js?v=24.0.0",
  "../road/chapter.js?v=24.0.0",
  "../road/calls.js?v=24.0.0",
  "../road/stalker.js?v=24.0.0",
  "../road/ledger.js?v=24.0.0",
  "../road/cords.js?v=24.0.0",
  "../road/campaign.js?v=24.0.0",
  "../engine.js?v=24.0.0",
  "../tools/bot.js?v=24.0.0",
  "../tools/tactician.js?v=24.0.0",
  "../hunt/knight.js?v=24.0.0",
  "../road/footwork.js?v=24.0.0",
  "../tools/road/player.js?v=24.0.0",
  "../road/witness.js?v=24.0.0",
);
self.onmessage = ({ data }) => {
  for (const update of RoadWitness.batch(data)) {
    // Simulation steps cost more than painting the clock. Send at most
    // one progress message per simulated second, plus each milestone.
    if (update.result || update.progress.first || update.progress.tick % 180 === 0) postMessage(update);
  }
};
