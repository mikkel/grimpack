import {volume,shapeNames} from './living.mjs';
import {makeRenderer,vigilPose} from './relief.mjs';
import {undertow} from './undertow.mjs';

// Let the smallest cast turn in the gallery while the other poses arrive.
// Use the same volume promises and room plates as the live renderer.
export async function approach(scene) {
  if(!scene.isConnected)return;
  scene.innerHTML=`<div class="threshold" aria-hidden="true">
    <canvas width="512" height="512"></canvas><canvas width="512" height="124"></canvas>
  </div>
  <div class="lintel">Ashglass</div>
  <div class="nave-inscription"><h1>The Drowned Nave</h1><div></div></div>`;
  const [figure,water]=scene.querySelectorAll('canvas');
  const line=scene.querySelector('.nave-inscription div');
  const surfaces=['west','company','pools','choir-cuts','transept','grasp','ripple'];
  const cuts=[...shapeNames,'company-play','hand'];
  let count=0;
  function received(){
    line.style.setProperty('--progress',++count/(surfaces.length+cuts.length));
  }
  for(const name of cuts)volume(name).then(received,received);
  for(const name of surfaces){
    const plate=new Image();
    plate.fetchPriority='high';
    plate.onload=plate.onerror=received;
    plate.src='assets/ashglass/'+name+'.webp';
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let rest;
  try{rest=JSON.parse(localStorage.getItem('grimpack-settings'))?.reduced}catch{}
  const quiet=rest??reduced.matches;
  let model=await volume('knight');
  if(!scene.isConnected)return;
  if(!quiet&&!navigator.connection?.saveData)
    volume('knight-fine').then(fine=>{model=fine},()=>{});
  const draw=makeRenderer(512,2),reflect=undertow(water);
  const brush=figure.getContext('2d');
  const start=performance.now();
  let last=-Infinity,settled=0;
  function turn(now){
    if(!scene.isConnected)return;
    if(!quiet)requestAnimationFrame(turn);
    if(now-last<38)return;
    const dt=Number.isFinite(last)?Math.min(.15,(now-last)/1000):0;
    last=now;
    const t=quiet?0:(now-start)/1000;
    // Keep the face intact on first sight. As the iron turns away,
    // the ribs part, then settle towards the opening combat angle.
    const progress=count/(surfaces.length+cuts.length);
    settled+=Math.min(.245*dt,(progress-settled)*(1-Math.exp(-dt*2)));
    const u=quiet?1:Math.min(1,settled*.62+Math.min(1,t/5)*.38);
    const drift=13*Math.sin(1.8*t)*(1-settled);
    const yaw=54+334*u*u*(3-2*u)+drift;
    const split=quiet?0:.198*Math.sin(Math.PI*u)**4;
    const pose=vigilPose('knight',yaw,split);
    pose.arrange=(basis,i)=>{if(i<2||i>7)basis.u*=.18};
    const pixels=draw(model,pose);
    brush.putImageData(new ImageData(pixels,512,512),0,0);
    figure.dataset.cuts=String(model.factor*120);
    reflect(t,'knight',figure,null,0,10000,quiet);
  }
  turn(start);
}
