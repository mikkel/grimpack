// Store only the legal checkpoint and changes of input. Replaying through
// the engine also reconstructs the hidden state of the hunters and physics.
import {gzipSync} from 'node:zlib';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {record,studies} from './duels.mjs';
import Engine from '../../engine.js';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../../assets/ashglass/fights/',import.meta.url));
const takes={};
for(const {difficulty,night} of studies){
  if(takes[night])continue;
  const scenes=studies.filter(s=>s.night===night);
  const {moves,checkpoint}=record(difficulty,night);
  const game=Engine.create({checkpoint});
  assert(game.begin());
  const steps=[], checks={};
  for(let i=0;i<Math.max(...scenes.map(s=>s.take));i++){
    const m=moves[i];
    if (!i||JSON.stringify(m)!==JSON.stringify(moves[i-1]))steps.push([i,m]);
    game.step(m);
    assert.equal(game.phase,'wave');
    const cut=scenes.find(s=>s.take===game.tick);
    if (cut)checks[cut.id]=[game.tick,Math.round(game.player.x),Math.round(game.player.y),
      Math.round(game.player.hp),game.kills,game.enemies.length,game.ebolts.length];
  }
  takes[night]={checkpoint,steps,checks};
}
mkdirSync(root,{recursive:true});
writeFileSync(root+'takes.agz',gzipSync(JSON.stringify(takes),{level:9}));
