/* Same scripts and arithmetic as the spectator. Keep expensive branch
   comparisons off the input thread. A worker receives anonymous game
   state from this tab and is discarded when the comparison closes. */
"use strict";
importScripts(
  "../road/math.js?v=25.1.1",
  "../balance.js?v=25.1.1",
  "../cards.js?v=25.1.1",
  "../assets/matter.min.js?v=1",
  "../cathedral.js?v=25.1.1",
  "../physics.js?v=25.1.1",
  "../ritual.js?v=25.1.1",
  "../procession.js?v=25.1.1",
  "../tracking.js?v=25.1.1",
  "../hunt-tracker.js?v=25.1.1",
  "../hunt-policy.js?v=25.1.1",
  "../hunt.js?v=25.1.1",
  "../road/nets.js?v=25.1.1",
  "../road/trained.js?v=25.1.1",
  "../road/sight.js?v=25.1.1",
  "../road/volley.js?v=25.1.1",
  "../road/pilgrimage.js?v=25.1.1",
  "../road/masonry.js?v=25.1.1",
  "../road/survey.js?v=25.1.1",
  "../road/seer.js?v=25.1.1",
  "../road/council.js?v=25.1.1",
  "../road/garrison.js?v=25.1.1",
  "../road/chains.js?v=25.1.1",
  "../road/prospect.js?v=25.1.1",
  "../road/embers.js?v=25.1.1",
  "../road/raid.js?v=25.1.1",
  "../road/stratagem.js?v=25.1.1",
  "../road/fates.js?v=25.1.1",
  "../road/grounds.js?v=25.1.1",
  "../road/chapter.js?v=25.1.1",
  "../road/calls.js?v=25.1.1",
  "../road/stalker.js?v=25.1.1",
  "../road/ledger.js?v=25.1.1",
  "../road/cords.js?v=25.1.1",
  "../road/campaign.js?v=25.1.1",
  "../engine.js?v=25.1.1",
  "../tools/bot.js?v=25.1.1",
  "../tools/tactician.js?v=25.1.1",
  "../hunt/knight.js?v=25.1.1",
  "../road/footwork.js?v=25.1.1",
  "../tools/road/player.js?v=25.1.1",
  "../road/witness.js?v=25.1.1",
);
self.onmessage = ({ data }) => {
  for (const update of RoadWitness.batch(data)) {
    // Simulation steps cost more than painting the clock. Send at most
    // one progress message per simulated second, plus each milestone.
    if (update.result || update.progress.first || update.progress.tick % 180 === 0) postMessage(update);
  }
};
