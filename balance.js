/* Grimpack • combat and economy data, shared by the browser and Node. */
(function (root) {
  "use strict";

  // Rarity improves the same card. It never multiplies both damage and rate.
  const RARITIES = [
    { name: "Common", color: "#ded6c2", weight: 51, mult: 1 },
    { name: "Magic", color: "#78aaff", weight: 29, mult: 1.20 },
    { name: "Rare", color: "#ffcf52", weight: 14, mult: 1.45 },
    { name: "Epic", color: "#ce90ff", weight: 4.5, mult: 1.75 },
    { name: "Legendary", color: "#ff8739", weight: 1.5, mult: 2.1 },
  ];
  const KIND_WEIGHTS = { tower: 32, weapon: 30, relic: 24, consumable: 14 };
  const CARDS = [
    ["spire", "tower", "Bone Spire", "Pierces ranks of lesser dead."],
    ["bell", "tower", "Grave Bell", "Slows nearby foes with each toll."],
    ["pyre", "tower", "Soul Pyre", "Bombards clusters and scorches the ground."],
    ["frost", "tower", "Frost Obelisk", "Bursts into ice on impact."],
    ["gallows", "tower", "Gallows Tree", "Marks the strongest foe. All attacks benefit."],
    ["font", "tower", "Blood Font", "Shelter here to mend. Haste affects nearby towers."],
    ["hellfire", "weapon", "Hellfire Rounds", "Adds damage to every bolt."],
    ["twin", "weapon", "Twin Seal", "Side bolts split off from your main shot."],
    ["cadence", "weapon", "Reaper’s Cadence", "Fire more volleys each second."],
    ["pierce", "weapon", "Piercing Sigil", "Line up the dead for a single shot."],
    ["axe", "weapon", "Executioner’s Mass", "Raises critical chance and impact."],
    ["chill", "weapon", "Gravechill Rounds", "Your shots chill their victims."],
    ["storm", "weapon", "Storm Sigil", "Each hit counts, even on a piercing bolt."],
    ["boots", "relic", "Gravewind Boots", "Move faster. Dash more often."],
    ["chalice", "relic", "Sanguine Chalice", "Mend slowly in combat."],
    ["magnet", "relic", "Ashen Lodestone", "Draw in distant ashes as you fight."],
    ["ward", "relic", "Widow’s Ward", "Blocks a hit, then recharges in combat."],
    ["thorns", "relic", "Thornmail Mantle", "Strike nearby foes when hurt."],
    ["brand", "relic", "Martyr’s Brand", "Your crossbow grows fiercer as health falls."],
    ["vial", "consumable", "Blood Vial", "Drink it now. The dark can wait."],
    ["draught", "consumable", "Wrath Draught", "Strengthens knight and towers for one night."],
    ["candle", "consumable", "Saint’s Candle", "Survive a fatal hit once, even on a later night."],
    ["seal", "consumable", "Gilded Seal", "Keep one card from a richer choice."],
  ].map(([id, kind, name, blurb]) => ({
    id, kind, name, blurb, art: "assets/" + (kind === "tower" ? "tower-" : "icon-") + (id === "spire" ? "bone" : id) + ".jpg",
  }));
  const CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));

  const TOWERS = {
    spire:   { dmg: 12, rate: 1.85, range: 230, boltSpeed: 730, pierce: 1 },
    bell:    { dmg: 19, rate: 0.60, range: 145, slow: 0.28, slowSecs: 1.05 },
    pyre:    { dmg: 17, rate: 0.68, range: 245, boltSpeed: 470, burnDps: 11, burnSecs: 2.5, blast: 55 },
    frost:   { dmg: 25, rate: 0.84, range: 235, boltSpeed: 610, slow: 0.38, slowSecs: 1.65, blast: 64 },
    gallows: { dmg: 53, rate: 0.48, range: 350, boltSpeed: 800, markSecs: 3.6, markAmp: 0.15 },
    font:    { range: 136, healPerSec: 0.62, haste: 0.18 },
  };
  // At level four an upgrade changes what the tower can do.
  const TRAITS = {
    spire: "Hits splash for 25% damage.",
    bell: "Tolls erase nearby enemy shots.",
    pyre: "Burning ground slows foes by 25%.",
    frost: "Ice stuns ordinary foes briefly.",
    gallows: "Marks amplify damage by 30%.",
    font: "Take 20% less damage in range.",
  };
  const PLAYER_BASE = {
    hp: 100, maxHp: 100, speed: 225, dmg: 13, rate: 2.15, proj: 1, pierce: 0, critC: 0.05, critM: 1.85,
    r: 18, collectR: 66, dashDelay: 2.5, sidePower: 0, regen: 0, thorns: 0, brand: 0,
    shieldMax: 0, shieldCd: 0, revive: 0, wrath: 0, chillSlow: 0, chillSecs: 0, stormEvery: 0, stormPower: 0,
  };
  const ENEMIES = {
    husk:    { name: "Husk", hp: 24, speed: 77, dmg: 8, r: 16, ash: 1, mass: 1 },
    cultist: { name: "Cultist", hp: 20, speed: 94, dmg: 8, r: 15, ash: 1, mass: 0.9 },
    wraith:  { name: "Wraith", hp: 16, speed: 133, dmg: 7, r: 14, ash: 1, mass: 0.55 },
    brute:   { name: "Brute", hp: 90, speed: 56, dmg: 15, r: 24, ash: 3, mass: 3.4 },
    plague:  { name: "Plague bearer", hp: 36, speed: 67, dmg: 9, r: 18, ash: 2, mass: 1.15 },
    abbot:   { name: "The Abbot", hp: 1830, speed: 61, dmg: 17, r: 31, ash: 16, mass: 7 },
    vesper:  { name: "Vesper, Mother of Bells", hp: 7200, speed: 68, dmg: 22, r: 38, ash: 30, mass: 9 },
  };

  // Explicit budgets prevent count × health × density from compounding.
  // Each night has a different pressure pattern. Boss HP is independent.
  const NIGHTS = [
    // name, spawn seconds, health, damage, husks, cultists, wraiths, brutes, plague, boss, advice
    ["The Wake",        16, 1.00, 1.00, 23,  7,  0,  0,  0, null,     "Sidestep violet shots. Dash through the dead to strike them."],
    ["Hollow Choir",    19, 1.15, 1.02, 27, 12,  0,  0,  0, null,     "Break the choir’s sight behind stone, or close in while they chant."],
    ["Pale Riders",     23, 1.29, 1.06, 24, 11, 15,  2,  0, null,     "Wraiths slip through walls. Step aside when their eyes flare."],
    ["The Rot",         26, 1.55, 1.10, 26, 12, 11,  4,  8, null,     "Plague bearers explode. Lure them into a crowd and get clear."],
    ["The Abbot",       27, 1.74, 1.12, 23, 10, 10,  3,  5, "abbot",  "Leave the marked ground. Dash across the Abbot’s volleys."],
    ["Broken Doors",    30, 2.25, 1.17, 27, 16, 15, 13,  8, null,     "Bait charging brutes into stone. Their charge follows a straight line."],
    ["The Procession",  32, 2.76, 1.20, 48, 18, 12,  8, 16, null,     "Break up the procession with fire, piercing bolts or plague blasts."],
    ["Cold Vigil",      34, 3.30, 1.24, 35, 22, 32, 11, 10, null,     "Expect flanking wraiths. Save a dash for the second rank."],
    ["Last Rites",      38, 3.95, 1.29, 44, 25, 22, 21, 14, null,     "The gates break together. Funnel the brutes past your towers."],
    ["Mother of Bells", 42, 4.70, 1.35, 38, 22, 20, 16, 12, "vesper", "Vesper calls a second chorus at half health. Keep moving between tolls."],
  ].map(([name, duration, hpScale, dmgScale, husk, cultist, wraith, brute, plague, boss, tip], i) => ({
    name, duration, hpScale, dmgScale, mix: { husk, cultist, wraith, brute, plague }, boss, tip,
    count: husk + cultist + wraith + brute + plague, eliteCount: Math.floor((i + 1) * 0.6),
  }));
  const waveSpec = w => NIGHTS[w - 1];

  const PACK = { cardsPerPack: 3, baseCost: 38, costStep: 16, maxFieldTowers: 6, upgradeCosts: [18, 30, 46, 66],
    traitLevel: 4, towerLevelCap: 5 };
  const WORLD = {
    w: 960, h: 640, circle: { x: 480, y: 320, r: 118 }, consecration: 1.30,
    knightDamage: 1.15, knightRate: 1.10, deepenEvery: 12, wane: 14,
    braziers: [{ x: 140, y: 92 }, { x: 828, y: 86 }, { x: 136, y: 552 }, { x: 830, y: 556 }],
    brazierR: 76, brazierDps: 11, beaconSeconds: 13, beaconAsh: 12,
  };
  const TERRAIN = { rubbleHp: 42, barrierCost: 10, barrierHp: 105, barrierMax: 6 };
  const TILE = 40, COLS = WORLD.w / TILE, ROWS = WORLD.h / TILE;

  // Two beats per second. Attacks use the simulation's integer clock,
  // even when the sound is muted or the audio device is asleep.
  const BEAT = 30;
  const KNELL = { cost: 24, first: 24, dawn: 8, dash: 2, counter: 4,
    radius: 166, echoRadius: 64, echoes: 3, graceTicks: 8 };
  // Impact times in seconds. The long first breath teaches the dodge.
  // Leave the aisles to the bosses once they enter.
  const REACH = [
    [12], [8, 16], [8, 18], [8, 16, 24], [8],
    [6, 14, 22, 28], [8, 16, 24, 30], [6, 14, 22, 30],
    [6, 12, 20, 28, 36], [8, 16, 24],
  ];

  const OMENS = [
    { id: "bloodmoon", name: "Blood Moon", desc: "Foes move 15% faster and drop 40% more ash." },
    { id: "silent", name: "Silent Night", desc: "Husks replace wraiths. Brutes gain 25% health." },
    { id: "emberstorm", name: "Ember Storm", desc: "Embers strike marked ground. They burn everyone." },
    { id: "thinveil", name: "The Thin Veil", desc: "Twice as many elites. Each drops triple ash." },
    { id: "packrats", name: "Pack Rats", desc: "An extra choice in tomorrow’s first pack." },
    { id: "stillair", name: "Still Air", desc: "No curse hangs over the cathedral." },
  ];
  const DIFFS = {
    vigil:   { name: "Vigil", hp: 1, dmg: 1, speed: 1, luck: 0, dawnHeal: 9,
      shots: { hex: 248, echo: 165, chorus: 205, abbot: 152, vesper: 174, reflectRadius: 48 } },
    torment: { name: "Torment", hp: 1.25, dmg: 1.21, speed: 1.07, luck: 6, dawnHeal: 6, vengeance: true,
      shots: { hex: 267, echo: 198, chorus: 219, abbot: 175, vesper: 205, reflectRadius: 36 } },
  };
  const SYNERGIES = [
    { id: "thermal", name: "Thermal Shock", needs: ["pyre", "frost"], desc: "Chilled foes in fire take an extra burst of damage." },
    { id: "kindled", name: "Kindled Bolts", needs: ["hellfire", "pyre"], desc: "Crossbow hits set foes alight." },
    { id: "resonance", name: "Resonance", needs: ["bell", "cadence"], desc: "Grave Bell tolls 30% faster." },
    { id: "stormtwin", name: "Storm Twins", needs: ["storm", "twin"], desc: "Lightning jumps to one more foe per side bolt." },
    { id: "thorns-ward", name: "Widow’s Thorns", needs: ["thorns", "ward"], desc: "Blocking a hit releases a double burst of thorns." },
    { id: "font-chalice", name: "Sanguine Font", needs: ["font", "chalice"], desc: "The Font collects nearby ash and heals you with it." },
    { id: "hunt", name: "The Hunt", needs: ["gallows", "axe"], desc: "Your bolts gain 30% critical chance against marked prey." },
    { id: "splinter", name: "Splinter Volley", needs: ["spire", "pierce"], desc: "Bone Spire pierces two more enemies." },
    { id: "winter", name: "Winter’s Bite", needs: ["chill", "boots"], desc: "Dash chills foes and deals double damage to chilled targets." },
  ];
  const REWARDS = {
    braziers: { name: "Stoke the Braziers", text: "Double brazier damage and the golden flame’s blast tonight." },
    doors:    { name: "Bar the Doors", text: "The dead move 15% slower tonight." },
    blood:    { name: "Blood the Circle", text: "Consecrated towers deal +60% instead of +30% tonight." },
    crypts:   { name: "Open the Crypts", text: "Take an extra free pack." },
    hoard:    { name: "Gather the Ash", text: "Gain 28 ash now." },
    silence:  { name: "Refuse the Omen", text: "Banish tonight’s omen, including any benefits." },
    bell:     { name: "Blessed Steel", text: "Deal 25% more crossbow and dash damage tonight." },
    pray:     { name: "Pray at the Font", text: "Restore up to 36 health now." },
    stones:   { name: "Raise the Ramparts", text: "Gain two free barricades for this run." },
  };
  for (const [id, r] of Object.entries(REWARDS)) r.id = id;

  function rng(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(items, rand) {
    const a = items.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const api = { RARITIES, KIND_WEIGHTS, CARDS, CARD, TOWERS, TRAITS, PLAYER_BASE, ENEMIES, NIGHTS, waveSpec,
    PACK, WORLD, BEAT, KNELL, REACH, OMENS, DIFFS, SYNERGIES, REWARDS, TILE, COLS, ROWS, TERRAIN, rng, shuffle };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GRIM = api;
})(globalThis);
