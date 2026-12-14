/* This worker receives a seed, difficulty and the number of nights the
   player has already fought. No player actions reach the Double. */
"use strict";
importScripts("run-trials.js?v=24.1.1", "race.js?v=24.1.1");
(() => {
  let next,
    played = 0;
  self.onmessage = ({ data: { seed, mode, through } }) => {
    next ||= RoadRace.ride(RoadWitness, seed, mode);
    while (played < through) {
      const step = next.next();
      if (step.done) break;
      if (!step.value) continue;
      played = step.value.night;
      self.postMessage(step.value);
      if (step.value.done) {
        self.close();
        return;
      }
    }
  };
})();
