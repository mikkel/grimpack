// The fight studies use real inputs. Rebuild both sides from one legal run.
// No saved player data, simulation overrides or model calls are needed.
import {scenes} from '../../ashglass/moments.mjs';
import Engine from '../../engine.js';
import Player from '../road/player.js';
import assert from 'node:assert/strict';

export const studies = [
  {id:'knell', difficulty:'vigil', night:1, marks:[['knell',402],['answer',420],['answer',450],['answer',480]]},
  {id:'grasp', difficulty:'vigil', night:3, marks:[['reach',270],['counter',337],['sever',337]]},
  {id:'vesper', difficulty:'torment', night:10, marks:[['inhale',2287],['volley',2340]]},
  {id:'fall', difficulty:'torment', night:10, marks:[['kill',2436]]}
].map(study=>({...study,...scenes.find(s=>s.id===study.id)}));
export function record(difficulty, night) {
  let run=Engine.create({seed:2,difficulty,campaign:true});
  const cards=run.openPack();
  assert(run.takeCard(cards.findIndex(c=>c.id==='bell')));
  assert(run.place(run.hand[0],460,300));
  const pilot=Player.create('reader');
  for (let n=1;n<=night;n++) {
    if(n>1) {
      assert(run.travel(pilot.choose(run).site.id,n===2||n===6));
      pilot.build(run,(op,...args)=>{if(op!=='begin')assert(run[op](...args))});
    }
    const checkpoint=run.checkpoint(), moves=[], beats=[];
    function emit(type,d) {
      if (type!=='cue'||!['knell','inhale','volley','sever','answer','counter','kill','reach'].includes(d.name)) return;
      if (d.name==='kill'&&!d.boss) return;
      const point={name:d.name,tick:d.tick,x:Math.round(d.x),y:Math.round(d.y)};
      if(d.name==='knell')point.contact=run.enemies.filter(e=>!e.dead&&Math.hypot(e.x-d.x,e.y-d.y)<=d.radius+e.r).length;
      if(d.name==='sever')point.due=d.hand.tick;
      if(d.name==='inhale')point.rays=run.boss.volley?.length;
      beats.push(point);
    }
    run=Engine.create({checkpoint,emit});
    assert(run.begin());
    let input;
    while(run.phase==='wave'&&run.tick<9000) {
      if(n===1&&night===1) {
        // A short sidestep into a group. Let the bell pick the nearest target.
        const t=run.tick;
        input={x:t>=379&&t<408?-1:0,y:0,knell:t===401,dash:false,aim:null};
      } else if(run.tick%pilot.interval===0) input=pilot.steer(run);
      if(n===night) moves.push({...input});
      run.step(input);input.dash=input.knell=false;
    }
    if(n===night)return {checkpoint,moves,beats};
    assert.equal(run.phase,'road');
  }
}
