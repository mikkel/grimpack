/* Same scripts and arithmetic as the spectator. Keep expensive branch
   comparisons off the input thread. A worker receives anonymous game
   state from this tab and is discarded when the comparison closes. */
"use strict";
importScripts(
  "../road/math.js?v=24.0.2",
  "../balance.js?v=24.0.2",
  "../cards.js?v=24.0.2",
  "../assets/matter.min.js?v=1",
  "../cathedral.js?v=24.0.2",
  "../physics.js?v=24.0.2",
  "../ritual.js?v=24.0.2",
  "../procession.js?v=24.0.2",
  "../tracking.js?v=24.0.2",
  "../hunt-tracker.js?v=24.0.2",
  "../hunt-policy.js?v=24.0.2",
  "../hunt.js?v=24.0.2",
  "../road/nets.js?v=24.0.2",
  "../road/trained.js?v=24.0.2",
  "../road/sight.js?v=24.0.2",
  "../road/volley.js?v=24.0.2",
  "../road/pilgrimage.js?v=24.0.2",
  "../road/masonry.js?v=24.0.2",
  "../road/survey.js?v=24.0.2",
  "../road/seer.js?v=24.0.2",
  "../road/council.js?v=24.0.2",
  "../road/garrison.js?v=24.0.2",
  "../road/chains.js?v=24.0.2",
  "../road/prospect.js?v=24.0.2",
  "../road/embers.js?v=24.0.2",
  "../road/raid.js?v=24.0.2",
  "../road/stratagem.js?v=24.0.2",
  "../road/fates.js?v=24.0.2",
  "../road/grounds.js?v=24.0.2",
  "../road/chapter.js?v=24.0.2",
  "../road/calls.js?v=24.0.2",
  "../road/stalker.js?v=24.0.2",
  "../road/ledger.js?v=24.0.2",
  "../road/cords.js?v=24.0.2",
  "../road/campaign.js?v=24.0.2",
  "../engine.js?v=24.0.2",
  "../tools/bot.js?v=24.0.2",
  "../tools/tactician.js?v=24.0.2",
  "../hunt/knight.js?v=24.0.2",
  "../road/footwork.js?v=24.0.2",
  "../tools/road/player.js?v=24.0.2",
  "../road/witness.js?v=24.0.2",
);
self.onmessage = ({ data }) => {
  for (const update of RoadWitness.batch(data)) {
    // Simulation steps cost more than painting the clock. Send at most
    // one progress message per simulated second, plus each milestone.
    if (update.result || update.progress.first || update.progress.tick % 180 === 0) postMessage(update);
  }
};
