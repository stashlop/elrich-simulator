// Cuts the clips from promo-shoot.ts into the promo, with titles and a tension track calculated here (no music from anybody else). Runs in Chrome, in real time.
// usage: npx tsx tests/e2e/promo-cut.ts clips-dir out.mp4 [wide|tall] [megabits per second]
import { chromium } from 'playwright-core'; import { existsSync, readFileSync } from 'node:fs';
const [dir = 'videos/promo', out = 'videos/promo.mp4', shape = 'wide', rate = '7'] = process.argv.slice(2), tall = shape === 'tall', W = tall ? 1080 : 1920, H = tall ? 1920 : 1080;
const marks = (s: string) => JSON.parse(readFileSync(`${dir}/${s}-marks.json`, 'utf8')) as Record<string, Record<string, number>>, own = marks(shape), wide = existsSync(`${dir}/wide-marks.json`) ? marks('wide') : own, at = (c: string, k: string) => own[c]?.[k] ?? wide[c][k];
const leap = at('hunt', 'leap'), help = at('hunt', 'help'), reveal = at('twin', 'reveal'), hand = at('found', 'hand'), back = at('run', 'back');

/** One shot: from this second of the clip for so long. `z` is a slow push in, `b` brightness, `v` how loud its own sound is. */
interface Shot { c?: string; from?: number; d: number; z?: [number, number]; b?: number; v?: number; big?: string; low?: string; fade?: number; end?: boolean; /** Seconds into the shot at which everything gets loud. */ hit?: number; /** Which part stays in the picture when pushed in: 0 top, 1 bottom. */ y?: number }
const cut: Shot[] = [
  { c: 'opening', from: 1.9, d: 3.9, z: [1, 1.08], b: 1.05, v: 0.7, fade: 0.8 },
  { d: 1.7, big: 'ELRICH NEVER|GOT HOME' },
  { c: 'opening', from: 15.9, d: 3.5, z: tall ? [1.1, 1.25] : [1.15, 1.4], b: 1.3, v: 0.9 },
  { c: 'walk', from: 0.9, d: 2.8, z: [1, 1.05], b: 1.2, v: 1, low: 'GO OUT AND FIND HIM' },
  { c: 'search', from: 0.25, d: 2.3, z: [1, 1.06], b: 1.15, v: 1.2 },
  { d: 1.7, big: 'SOMETHING ELSE|IS LOOKING FOR YOU' },
  { c: 'hunt', from: at('hunt', 'dark') - 1.7, d: leap - at('hunt', 'dark') + 1.7 + 0.72, z: [1, 1.1], b: 1.28, v: 0.7, y: 1, hit: leap - at('hunt', 'dark') + 1.7 - 0.05 },
  { d: 0.45 },
  { c: 'hunt', from: leap + 0.95, d: 1.5, z: [1, 1.04], b: 1.15, v: 0.9 },
  { c: 'hunt', from: help + 0.35, d: 2, z: [1, 1.06], b: 1.45, v: 1.2, low: 'GET EACH OTHER UP' },
  { c: 'twin', from: reveal - 2.6, d: 2.3, z: [1.15, 1.3], b: 1.22, v: 1, low: 'YOU FOUND ELRICH' },
  { c: 'twin', from: reveal - 0.3, d: 1.9, z: [1.3, 1.45], b: 1.4, v: 0.9, low: 'ARE YOU SURE?' },
  { c: 'found', from: hand - 1.9, d: 1.75, z: [1.1, 1.15], b: 1.05, v: 1 },
  { c: 'run', from: 0.5, d: 1.7, z: [1, 1.05], b: 1.4, v: 0.8, low: 'TAKE HIM HOME' },
  { c: 'run', from: back + 0.3, d: 0.95, z: [1.3, 1.45], b: 1.9, v: 0.8 },
  { c: 'search', from: 2.4, d: 0.3, z: [1.2, 1.25], b: 1.2, v: 0.4 }, { c: 'opening', from: 16.9, d: 0.3, z: [1.9, 2], b: 1.5, v: 0.4 }, { c: 'walk', from: 4.9, d: 0.3, z: [1.1, 1.15], b: 1.3, v: 0.4 }, { c: 'hunt', from: leap - 0.42, d: 0.36, z: [1.4, 1.6], b: 1.5, v: 0.7 },
  { d: 0.7 },
  { d: 5.4, end: true },
  { c: 'hunt', from: leap + 0.1, d: 0.5, z: [1.25, 1.5], b: 1.35, v: 1.6, y: 1, hit: 0 }, { d: 0.6 },
];
let sum = 0; const list = cut.map(s => { const t = sum; sum += s.d; return { ...s, t }; }), font = (w: number) => readFileSync(`node_modules/@fontsource/khand/files/khand-latin-${w}-normal.woff2`);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage({ viewport: { width: 800, height: 600 } }); p.on('console', m => console.log('page:', m.text())); p.on('pageerror', e => console.log('PAGE', e.message));
await p.route('http://cut.localhost/**', r => { const u = new URL(r.request().url()).pathname.slice(1); return !u ? r.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }) : /^\d+$/.test(u) ? r.fulfill({ contentType: 'font/woff2', body: font(+u) }) : r.fulfill({ contentType: 'video/mp4', body: readFileSync(`${dir}/${shape}-${u}.mp4`) }); }); await p.goto('http://cut.localhost/');
const down = p.waitForEvent('download', { timeout: (sum + 90) * 1000 }); down.catch(() => {});
await p.evaluate(`(async()=>{const S=${JSON.stringify(list)},W=${W},H=${H},T=${sum},tall=${tall},c=document.querySelector('canvas'),g=c.getContext('2d',{alpha:false});c.width=W;c.height=H;
  for(const w of [500,700])document.fonts.add(await new FontFace('Khand','url(/'+w+')',{weight:String(w)}).load());
  const A=new AudioContext({sampleRate:48000}),out=new MediaStreamAudioDestinationNode(A),lim=new DynamicsCompressorNode(A,{threshold:-7,ratio:20,knee:2,attack:.002,release:.12}),mix=new GainNode(A,{gain:.9});mix.connect(lim).connect(new GainNode(A,{gain:.82})).connect(out);
  const blobs={};for(const n of new Set(S.filter(s=>s.c).map(s=>s.c)))blobs[n]=URL.createObjectURL(await(await fetch('/'+n)).blob());
  for(const s of S)if(s.c){const v=s.v0=document.createElement('video');v.src=blobs[s.c];v.preload='auto';await new Promise((r,j)=>{v.onloadeddata=r;v.onerror=()=>j(new Error(s.c+' '+v.error.message))});v.currentTime=s.from;await new Promise(r=>v.onseeked=r);s.g=new GainNode(A,{gain:0});A.createMediaElementSource(v).connect(s.g).connect(mix)}
  await A.resume();const t0=A.currentTime+.6,noise=A.createBuffer(1,A.sampleRate*4,A.sampleRate),nd=noise.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
  const env=(t,a,pk,d)=>{const e=new GainNode(A,{gain:0});e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(pk,t+a);e.gain.exponentialRampToValueAtTime(.0008,t+a+d);e.connect(mix);return e},osc=(t,f,f2,d,type,to)=>{const o=new OscillatorNode(A,{type,frequency:f});o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f2,t+d);o.connect(to);o.start(t);o.stop(t+d+.1)};
  const boom=(t,k=1)=>{osc(t,95,28,2.2,'sine',env(t,.005,1.1*k,2.2));osc(t,190,40,.3,'triangle',env(t,.002,.5*k,.35));const n=new AudioBufferSourceNode(A,{buffer:noise}),f=new BiquadFilterNode(A,{type:'lowpass',frequency:700});n.connect(f).connect(env(t,.003,.35*k,.9));n.start(t);n.stop(t+1.2)};
  const rise=(t,d,k=1)=>{const n=new AudioBufferSourceNode(A,{buffer:noise,loop:true}),f=new BiquadFilterNode(A,{type:'bandpass',frequency:200,Q:2.5}),e=new GainNode(A,{gain:0});f.frequency.setValueAtTime(200,t);f.frequency.exponentialRampToValueAtTime(5200,t+d);e.gain.setValueAtTime(.0008,t);e.gain.exponentialRampToValueAtTime(.55*k,t+d-.02);e.gain.linearRampToValueAtTime(0,t+d);n.connect(f).connect(e).connect(mix);n.start(t);n.stop(t+d+.1);for(const q of [220,233,311]){const h=new GainNode(A,{gain:0});h.gain.setValueAtTime(.0008,t);h.gain.exponentialRampToValueAtTime(.07*k,t+d-.02);h.gain.linearRampToValueAtTime(0,t+d);h.connect(mix);osc(t,q,q*2.1,d,'sawtooth',h)}};
  const beat=(t,k)=>{for(const[q,f]of[[0,54],[.24,47]])osc(t+q,f*1.5,f,.22,'sine',env(t+q,.006,.8*k,.26))};
  const at=i=>t0+S[i].t,idx=f=>S.findIndex(f),big=S.map((s,i)=>s.big?i:-1).filter(i=>i>=0),hunt=idx(s=>s.c==='hunt'),end=idx(s=>s.end),mont=end-5;
  {const d=new GainNode(A,{gain:0}),f=new BiquadFilterNode(A,{type:'lowpass',frequency:170,Q:3});for(const q of [36.7,37.1,55.2,73.6]){const o=new OscillatorNode(A,{type:'sawtooth',frequency:q});o.connect(f);o.start(t0);o.stop(t0+T)}f.connect(d).connect(new GainNode(A,{gain:.42})).connect(mix);d.gain.setValueAtTime(0,t0);d.gain.linearRampToValueAtTime(.09,t0+3);d.gain.linearRampToValueAtTime(.16,at(hunt)+2);d.gain.setValueAtTime(.16,at(hunt+1)-.1);d.gain.linearRampToValueAtTime(0,at(hunt+1));d.gain.linearRampToValueAtTime(.2,at(hunt+1)+3);d.gain.setValueAtTime(.24,at(end-1)-.05);d.gain.linearRampToValueAtTime(0,at(end-1)+.05);d.gain.linearRampToValueAtTime(.15,at(end)+.6);d.gain.setValueAtTime(.15,at(end)+4.2);d.gain.linearRampToValueAtTime(0,at(end)+5.1);f.frequency.setValueAtTime(170,t0);f.frequency.linearRampToValueAtTime(420,at(end-1))}
  for(const i of big)boom(at(i),.9);for(let t=at(hunt)+.2,g=.95;t<at(hunt)+S[hunt].d-1.6;t+=g,g*=.93)beat(t,.5);boom(at(hunt+2),.8);
  const tw=idx(s=>s.low==='ARE YOU SURE?');boom(at(tw)+.3,1);rise(at(tw)+1.9,at(end-1)-at(tw)-1.9,.8);for(let i=tw+1;i<end-1;i++)boom(at(i),i<mont?.55:.4);boom(at(end),1.25);beat(at(end)+2.6,.6);beat(at(end)+3.8,.5);boom(at(end+1),1);
  for(const s of S)if(s.hit!==undefined){const t=t0+s.t+s.hit;boom(t,1.5);for(const q of [710,1130,1490,2210])osc(t,q,q*.62,.75,'sawtooth',env(t,.004,.16,.75));const n=new AudioBufferSourceNode(A,{buffer:noise});n.connect(new BiquadFilterNode(A,{type:'highpass',frequency:900})).connect(env(t,.002,.6,.55));n.start(t);n.stop(t+.8)}
  const cover=(v,z,y=.5)=>{const k=Math.max(W/v.videoWidth,H/v.videoHeight)*z,w=v.videoWidth*k,h=v.videoHeight*k;g.drawImage(v,(W-w)/2,(H-h)*y,w,h)},ez=x=>1-Math.pow(1-Math.max(0,Math.min(1,x)),3);
  const write=(txt,size,y,col,sp,w=700)=>{g.font=w+' '+size+'px Khand';g.letterSpacing=sp+'px';g.textAlign='center';g.textBaseline='middle';g.fillStyle=col;g.fillText(txt,W/2+sp/2,y)};
  const fit=(txt,size,max,sp)=>{g.font='700 '+size+'px Khand';g.letterSpacing=sp+'px';return Math.min(size,size*max/g.measureText(txt).width)};
  const card=(s,k)=>{g.globalAlpha=Math.min(ez(k/.25),ez((s.d-k)/.18));const L=s.big.split('|'),sp=6+k*3,q=Math.min(...L.map(l=>fit(l,tall?150:170,W*.84,10)));L.forEach((l,i)=>write(l,q,H/2+(i-(L.length-1)/2)*q*.98,i===L.length-1?'#f5c518':'#f3ebd8',sp));g.globalAlpha=1};
  const low=(s,k)=>{g.globalAlpha=Math.min(ez((k-.12)/.2),ez((s.d-k)/.15));const q=fit(s.low,tall?116:112,W*.86,6),y=tall?H*.73:H*.83;g.shadowColor='#000';g.shadowBlur=26;write(s.low,q,y,'#fff',6);write(s.low,q,y,'#fff',6);g.shadowBlur=0;g.globalAlpha=1};
  const final=k=>{const w=tall?W*.88:1080,h=w*.29,x=(W-w)/2,y=tall?H*.3:H*.2,a=ez(k/.35);g.globalAlpha=k<.5&&Math.sin(k*70)<-.3?.25:a;g.fillStyle='#f5c518';g.fillRect(x,y,w,h);g.strokeStyle='#14110c';g.lineWidth=w*.007;const m=w*.017;g.strokeRect(x+m,y+m,w-2*m,h-2*m);write('ELRICH SIMULATOR',fit('ELRICH SIMULATOR',400,w*.86,2),y+h*.45,'#14110c',2);write('SOMETHING ANSWERED',w*.052,y+h*.79,'#14110c',5);
    const f=(t,d)=>ez((k-t)/d);g.globalAlpha=f(.9,.4);write('CO-OP HORROR FOR 2 TO 4 FRIENDS',fit('CO-OP HORROR FOR 2 TO 4 FRIENDS',tall?74:66,W*.86,3),y+h+(tall?150:110),'#f3ebd8',3);write('OR SOLO WITH BOTS',tall?62:56,y+h+(tall?232:176),'#b9ae96',3,500);g.globalAlpha=f(1.7,.4);write('PLAY FREE IN YOUR BROWSER',fit('PLAY FREE IN YOUR BROWSER',tall?92:84,W*.86,3),y+h+(tall?430:318),'#fff',3);write('elrich-simulator.onrender.com',fit('elrich-simulator.onrender.com',tall?80:76,W*.88,1),y+h+(tall?540:412),'#f5c518',1,500);g.globalAlpha=1};
  g.fillRect(0,0,W,H);const type=['video/mp4;codecs=avc1.640033,mp4a.40.2','video/mp4;codecs=avc1.640033,opus','video/mp4'].find(q=>MediaRecorder.isTypeSupported(q)),vs=c.captureStream(60),m=new MediaRecorder(new MediaStream([...vs.getVideoTracks(),...out.stream.getAudioTracks()]),{mimeType:type,videoBitsPerSecond:${+rate * 1e6},videoKeyFrameIntervalDuration:1000,audioBitsPerSecond:256e3}),parts=[];m.ondataavailable=e=>parts.push(e.data);const done=new Promise(r=>m.onstop=r);let n=0,late=0,last=0;
  while(A.currentTime<t0-.05)await new Promise(r=>setTimeout(r,4));m.start(1000);
  await new Promise(res=>{const f=()=>{const now=A.currentTime-t0;if(now>=T)return res();requestAnimationFrame(f);n++;if(last&&now-last>.03)late++;last=now;
    for(const s of S)if(s.v0){if(!s.on&&now>=s.t-.045){s.on=1;s.v0.play();const q=Math.max(A.currentTime,t0+s.t);s.g.gain.setValueAtTime(0,q);let v=(s.v??1)*.55;s.g.gain.linearRampToValueAtTime(v,q+.03);if(s.hit!==undefined){const h=Math.max(q+.04,t0+s.t+s.hit);s.g.gain.setValueAtTime(v,Math.max(q+.03,h-.02));s.g.gain.linearRampToValueAtTime(v=1.3,h)}s.g.gain.setValueAtTime(v,t0+s.t+s.d-.05);s.g.gain.linearRampToValueAtTime(0,t0+s.t+s.d)}if(s.on===1&&now>s.t+s.d+.05){s.on=2;s.v0.pause()}}
    const s=S.findLast(q=>now>=q.t)??S[0],k=Math.max(0,now-s.t);g.fillStyle='#000';g.fillRect(0,0,W,H);
    if(s.v0){const e=k/s.d;g.filter='brightness('+(s.b??1)+') contrast(1.06) saturate(1.05)';cover(s.v0,s.z[0]+(s.z[1]-s.z[0])*e,s.y);g.filter='none';if(s.fade&&k<s.fade){g.fillStyle='rgba(0,0,0,'+(1-k/s.fade)+')';g.fillRect(0,0,W,H)}if(s.low)low(s,k)}
    if(s.big)card(s,k);if(s.end)final(k)};f()});
  m.stop();await done;console.log(n+' frames in '+T.toFixed(1)+' s, '+late+' late, '+type);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(parts,{type}));a.download='v.mp4';a.click()})()`);
await (await down).saveAs(out); console.log(`${out}: ${sum.toFixed(1)} s, ${(readFileSync(out).length / 1048576).toFixed(1)} MB`); await b.close();
