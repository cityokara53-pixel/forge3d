// Seeded miniature worlds. Output is editable Realix, including V10 transform keys.
// Geometry and animation use the same six-second clock. No external asset fetches.
export function makeWorld(name, q = new URLSearchParams()) {
  if (!['forest','mountains','metropolis','ocean','fire','explosion','rain','snow'].includes(name)) return null;
  const sky = q.get('sky') ?? (['fire','explosion'].includes(name) ? 'night' : 'day');
  const weather = q.get('weather') ?? (['rain','snow'].includes(name) ? name : 'clear');
  if (!['day','sunset','night'].includes(sky)) throw Error('Use sky=day, sunset or night');
  if (!['rain','snow','clear'].includes(weather)) throw Error('Use weather=rain, snow or clear');
  const seed = q.get('seed') ?? '91';
  if (!/^\d{1,10}$/.test(seed) || Number(seed) > 4294967295) throw Error('Expected an unsigned 32-bit seed');
  let state = Number(seed);
  function rand() {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const pick = list => list[Math.floor(rand()*list.length)];
  const f = x => typeof x === 'number' ? +x.toFixed(3) : x;
  const lines = [];
  const row = (...xs) => lines.push(xs.map(f).join(' '));
  const object = (id,x,y,z) => row('object',id,x,y,z);
  const end = () => row('end');
  const key = (id,t,x,y,z,rx=0,ry=0,rz=0) => row('key',id,t,x,y,z,rx,ry,rz);
  const box = (mat,x,y,z,w,h,d,b=.01) => row('box',mat,x,y,z,w,h,d,b);
  const swatch = (mat,hex,rough=.76,metal=0,finish='smooth') => row('material',mat,hex,metal,rough,finish);
  const tile = (mat,x,y,w,h,d,repeat='') => {
    const a=f(x-w/2), b=f(x+w/2), c=f(y-h/2), e=f(y+h/2);
    row(repeat+'extrude',mat,d,a+':'+c,b+':'+c,b+':'+e,a+':'+e);
  };
  const snowy = weather==='snow';
  row('title',name,'study',seed);
  row('duration',6);
  row('light',...({day:[-34,54,1.18],night:[-55,26,.32],sunset:[-74,17,1.46]})[sky]);
  swatch('Pale','ffefce');
  swatch('Ink','192538');
  swatch('Stone','716d73');
  swatch('Brass','de9133',.42,.47);
  swatch('Glow',sky==='night'?'ff9b38':'ffcb63',.28,.05,'emissive');
  swatch('Scarlet','e44c36',.33,.13);
  swatch('Mist','e3f2ff');
  swatch('Water',sky==='night'?'0c294a':'198fa6',.21,.32,'glass');
  swatch('Wood','814430',.64,0,'wood');
  swatch('Pine',snowy?'446572':'104a42');
  swatch('Leaf',snowy?'a1c5d1':'227055');
  swatch('Needles',snowy?'e3f2ff':'76a954');
  swatch('Meadow',snowy?'d3e3ed':'9eb562');

  // Tapered tiers on crossed boughs allow close tree clusters at low triangle counts.
  function fir(id,x,z,size,wind=false) {
    const angle=rand()*90;
    object(id,x,0,z);
    row('scale',size,size*(.82+rand()*.29),size);
    row('rotate',0,angle,0);
    tile('Wood',0,.38,.13,.76,.13);
    row('radial 3 y extrude Pine .22 -.65:.43 0:1.52 .65:.43');
    row('radial 3 y extrude Leaf .18 -.53:.87 0:1.93 .53:.87');
    row('radial 3 y extrude Needles .13 -.36:1.31 0:2.22 .36:1.31');
    end();
    if(wind) for(let t=0;t<=6;t++) key(id,t,x,0,z,0,angle,2*Math.sin(t*Math.PI*2/3+x));
  }
  function mountains() {
    swatch('Ridge','414e65');
    swatch('RidgeBlue','70849b');
    for(let i=0;i<7;i++) {
      const height=(i%2 ? 2.65 : 3.8)+rand()*1.8;
      object('Peak'+i,(i-3)*2,-.02,-4.25+rand()*.68);
      row('scale',.92,height,1);
      row('rotate',0,rand()*39-23,0);
      row('extrude',i%2?'Ridge':'RidgeBlue','2.18 -2.3:0 -.85:.69 -.54:.63 .15:1 .92:.57 1.31:.62 2.43:0');
      row('extrude Mist 2.191 -.55:.625 .15:1 .78:.64 .41:.72 .29:.58 -.08:.77 -.3:.65 -.39:.68');
      row('extrude Ridge 2.2 -1.95:0 -.86:.48 -.62:.37 -.33:.44 .52:0');
      end();
    }
  }
  function alpine() {
    row('view',name==='mountains'?-16:23,22,22,0,1.61,0);
    box('Meadow',0,-.26,0,17,.48,12,.17);
    if(name==='mountains'||name==='snow') mountains();
    // Lake and matching retaining edges. An A-frame cabin overlooks the dock.
    box('Water',1.5,0,3,8.2,.1,5.44,.046);
    object('Lodge',1.5,0,-1);
    row('extrude Wood 2.4 -1.49:0 0:2.52 1.49:0');
    row('extrude',snowy?'Mist':'Ink','2.83 -1.72:0 -.01:2.81 1.72:0 1.51:0 0:2.5 -1.51:0');
    tile('Glow',0,.65,.66,1.3,2.43);
    tile('Ink',0,.65,.06,1.32,2.45);
    tile('Ink',0,1.28,.74,.11,2.46);
    tile('Glow',0,1.66,.56,.36,2.43);
    tile('Ink',0,1.66,.038,.37,2.44);
    tile('Stone',-.84,1.55,.3,1.48,.39);
    tile('Ink',-.84,2.3,.38,.1,.5);
    end();
    row('array 10 0 0 .27 box Wood 1.5 .12 .45 1.25 .12 .25 .009');
    for(const x of [.96,2.04]) row('array 3 0 0 1.1 box Wood',x,'.16 .62 .098 .35 .098 .008');
    let id=0;
    for(let j=0;j<6;j++) for(let i=0;i<10;i++) {
      const x=(i-4.5)*1.65+rand()*.56-.28,z=(j-2.5)*1.84+rand()*.5-.25;
      if((x>-3.4&&x<6.3&&z>-.56)||(Math.abs(x-1.5)<2.38&&z>-3.14)) continue;
      if((name==='mountains'||name==='snow')&&z< -2.9) continue;
      fir('Fir'+id,x,z,.49+rand()*.63+(z< -2?.4:0),++id%4===0);
    }
    for(let i=0;i<30;i++) {
      const x=rand()*7.8-2.42,z=.64+rand()*4.9;
      if(Math.abs(x-1.5)<.79) continue;
      box(i%3?'Mist':'Water',x,.054,z,.1+rand()*.31,.016,.034,.006);
    }
    // Small tufts fill the bank and create rhythm between tree trunks.
    for(let i=0;i<22;i++){
      object('Grass'+i,rand()*4-7.16,-.025,rand()*6-1);
      row('rotate',0,rand()*90,0);
      row('radial 4 y extrude Leaf .016 0:0 .12:0 .19:.24');
      end();
    }
  }
  function metropolis() {
    row('view',-24,29,23,0,1.7,0);
    swatch('Road','303446',.88);
    swatch('Ice','3985a4',.22,.34,'glass');
    swatch('Blue','234b72',.24,.32,'glass');
    swatch('Concrete',snowy?'e4f4ff':'a4acb6');
    box('Road',0,-.21,0,17,.4,12,.15);
    row('array 29 .57 0 0 box Pale -7.96 0 0 .31 .024 .042 .005');
    row('array 20 0 0 .58 box Pale 0 .002 -5.52 .042 .024 .34 .005');
    for(const x of [-1,1]){
      row('array 7 0 0 .19 box Pale',1.44*x,'.006 -.57 .23 .022 .094 .005');
      for(const z of [-1,1]) box('Concrete',4.73*x,.042,3.46*z,7.24,.12,4.7,.04);
    }
    for(let rowI=0;rowI<4;rowI++) for(let col=0;col<6;col++) {
      const x=[-7,-4.71,-2.43,2.43,4.71,7][col],z=[-4.56,-2.36,2.36,4.56][rowI];
      const floors=2+Math.floor(rand()*(rowI<2?10:4));
      const h=.45*floors,glass=pick(['Blue','Ice','Blue']),frame=pick(['Pale','Concrete','Brass']);
      object('Tower'+rowI+'_'+col,x,.102,z);
      tile(glass,0,h/2,1.71,h,1.66);
      tile(frame,0,.05,1.81,.1,1.77,'array '+floors+' 0 .45 0 ');
      tile(frame,0,h,1.86,.12,1.84);
      tile('Stone',-.24,h+.145,.79,.24,.69);
      for(const i of [-1,1]) tile(frame,.84*i,h/2,.055,h,1.74);
      tile('Glow',pick([-.53,.53]),.26,.2,.155,1.67,'array '+floors+' 0 .45 0 ');
      if(floors>=8) {
        tile('Ink',-.27,h+.59,.061,.77,.062);
        tile('Glow',-.27,h+1,.09,.09,.09);
      }
      end();
    }
    for(let i=0;i<6;i++){
      const dir=i%2?-1:1,x=(Math.floor(i/2)-2)*dir*3.4,z=dir*.58,ry=dir<0?180:0;
      const id='Tram'+i;
      object(id,x,0,z);
      row('rotate',0,ry,0);
      box(pick(['Scarlet','Pale','Brass']),0,.185,0,1.02,.21,.47);
      row('extrude Ink .425 -.37:.29 -.26:.47 .14:.47 .33:.29');
      for(const x of [-.316,.316]) tile('Ink',x,.09,.167,.18,.48);
      tile('Glow',.51,.18,.025,.061,.402);
      end();
      key(id,0,x,0,z,0,ry);
      key(id,6,x+6.8*dir,0,z,0,ry);
    }
    for(const side of [-1,1]) for(const x of [-7,-4.44,-1.86,1.86,4.44,7]){
      box('Ink',x,.48,side*1.15,.045,.85,.045);
      box('Glow',x,.93,side*1.15,.13,.14,.13);
    }
  }
  function ocean() {
    row('view',-18,19,19,0,1.13,0);
    swatch('Deep','14577d',.31,.21);
    swatch('Sea','2ab6b4',.34,.16);
    // Adjacent slices share their width. A traveling sinusoid drives the swell.
    for(let i=0;i<18;i++) {
      const id='Swell'+i,z=(i-8.5)*.64,phase=i*.78;
      const wave=t=>.097*Math.sin(t*2*Math.PI/3+phase);
      object(id,0,wave(0),z);
      const points=[];
      for(let j=0;j<=32;j++) {
        const x=j*.5-8;
        points.push(x+':'+f(.07*Math.cos(x*1.5+phase)+.025*Math.cos(x*4-phase)+rand()*.015));
      }
      row('extrude',i<5?'Deep':i<12?'Water':'Sea','.64 -8:-.48',...points,'8:-.48');
      for(let j=0;j<5;j++) {
        const x=(j-2)*3.22+rand()*2-.94;
        box('Mist',x,.07*Math.cos(x*1.5+phase)+.01,0,.22+rand()*.53,.069,.07);
      }
      end();
      for(let n=0;n<=12;n++) key(id,n/2,0,wave(n/2),z);
    }
    object('Kestrel',-2,.13,0);
    row('extrude Ink 1.14 -2.29:.39 -1.53:-.33 1.13:-.33 2.27:.39');
    tile('Brass',0,.404,4.61,.08,1.18);
    tile('Wood',-.14,2.47,.088,4.24,.088);
    row('extrude Pale .049 -.23:4.34 -.23:.76 -2.01:.76 -1.14:2.12');
    row('extrude Scarlet .046 -.01:3.95 1.86:.65 -.01:.65');
    row('extrude Glow .05 -.21:4.55 -.21:4.24 -.96:4.395');
    end();
    for(let i=0;i<=12;i++) {
      const a=i*Math.PI/3;
      key('Kestrel',i/2,-2+i/3,.13+.061*Math.sin(a+.35),0,4*Math.cos(a),0,3*Math.sin(a));
    }
    for(let i=0;i<3;i++){
      const id='Gull'+i,x=3-i*.83,y=3.5+rand(),z=-2.6+i*.46;
      object(id,x,y,z);
      row('extrude Ink .1 -.52:.15 -.15:.13 0:0 .16:.15 .57:.23 .19:.06 0:-.12 -.21:.06');
      end();
      key(id,0,x,y,z);
      key(id,3,x-2,y+.4,z-1,0,15,8);
      key(id,6,x-5,y,z-1);
    }
  }
  function sparks(burst) {
    row('view',-19,19,burst?15:9,0,burst?2.15:1.39,0);
    swatch('Cinder','ed5a1e',.38,0,'emissive');
    swatch('Ash','786965');
    box('Ink',0,-.16,0,burst?12:8,.32,burst?8:6,.12);
    object(burst?'Rupture':'Hearth',0,0,0);
    if(burst) {
      row('radial 7 y extrude Stone .47 .3:0 .92:.51 1.41:0');
      row('radial 9 y extrude Cinder .074 0:0 .42:.31 2.53:0');
      row('radial 6 y extrude Glow .21 .21:.48 1.3:1.62 .48:.32');
    } else {
      row('radial 12 y box Stone 1 .17 0 .39 .35 .46 .084');
      row('radial 5 y box Wood .37 .27 0 .26 .304 1.1 .072');
    }
    row('radial 4 y extrude Cinder .22 -.66:.38 -.35:.83 -.3:.65 .18:1.53 .12:.83 .56:1.04 .63:.38');
    end();
    for(let i=0;i<(burst?6:9);i++) {
      const x=rand()-.5,z=rand()-.5,id='Flame'+i;
      object(id,x,.32,z);
      if(burst) row('scale',1.41,1.9,.95);
      row('extrude',i%2?'Glow':'Cinder','.15 -.21:0 -.17:.59 0:.34 .17:1.06 .25:0');
      end();
      for(let j=0;j<=24;j++) key(id,j*.25,x,.27+rand()*.15,z,rand()*26-13,24*i,rand()*29-18);
    }
    for(let i=0;i<24;i++){
      const id='Ember'+i,angle=rand()*6.28,x=Math.cos(angle),z=Math.sin(angle);
      const v=burst?2+rand()*2.6:.26+rand()*.74, height=burst?1.6+rand()*3.5:1.2+rand()*2.5;
      const r=burst?.078+rand()*.17:.036+rand()*.039;
      const arc=d=>[x*v*d,burst?.47*(1-d)+4*height*d*(1-d)+r*.7*d:.47+height*d,z*v*d];
      // Stagger the spark births. The burst opens at the instant of detonation.
      const start=burst?.23:rand();
      object(id,...arc(start));
      row('rotate',0,i*15,0);
      tile(i%3===0?'Ash':'Glow',0,0,r,r*1.4,r);
      end();
      if(burst) {
        for(let j=0;j<=8;j++){
          const t=j*.375;
          key(id,t,...arc(start+(1-start)*t/3),t*90,i*15,t*120);
        }
        key(id,6,...arc(1),270,i*15,360);
      } else {
        key(id,0,...arc(start),0,i*15);
        for(let j=1;j<=2;j++) {
          const t=(j-start)*3;
          if(t<.01||t>5.99) continue;
          key(id,t-.004,...arc(1),t*49,i*15,t*59);
          key(id,t,...arc(0),t*49,i*15,t*59);
        }
        key(id,6,...arc(start),294,i*15,354);
      }
    }
    // Smoke is a stylised set of buoyant, drifting polygon puffs.
    swatch('Smoke','57647a');
    for(let i=0;i<8;i++){
      const id='Smoke'+i,start=i/8,scale=.46+rand()*.59;
      const rise=d=>[.94*d*d+.16*Math.sin(d*10+i),.69+2.85*d,-.21-.46*d];
      object(id,...rise(start));
      row('scale',scale,scale,scale);
      row('rotate',0,70*start,26*start);
      row('extrude',i%3?'Smoke':'Ash','.21 -.22:.05 -.21:.19 -.047:.22 .06:.31 .25:.27 .29:.13 .22:.02 .13:0 .02:-.07 -.13:-.051');
      end();
      for(let j=0;j<=8;j++) {
        const t=.75*j,d=(i+j)%8/8;
        if(j>0&&d===0) key(id,t-.004,...rise(1),0,70,26);
        key(id,t,...rise(d),0,70*d,26*d);
      }
    }
  }
  function precipitation(){
    if(weather==='clear') return;
    const small=['explosion','fire'].includes(name);
    for(let i=0;i<20;i++) {
      const id='Fall'+i,x=(rand()-.5)*(small?6:15),z=(rand()-.5)*(small?5:10);
      const speed=snowy?1:2,tilt=snowy?0:9;
      const randPhase=.06+rand()*5.8;
      const height=t=>6-(t*speed+randPhase)%6;
      const drift=t=>x+(snowy?.39*Math.sin(t*2+i):t*.11);
      object(id,drift(0),height(0),z);
      row('rotate',0,0,tilt);
      for(let j=0;j<4;j++) tile('Mist',j*.44-.66,rand()*.9,snowy?.074:.027,snowy?.074:.38,.031);
      end();
      // Adjacent keys hide the reset between successive showers.
      key(id,0,drift(0),height(0),z,0,0,tilt);
      const events=[];
      for(let j=1;j<=speed;j++) {
        const t=(6*j-randPhase)/speed;
        if(t>.005&&t<5.995) events.push([t-.002,0],[t,6]);
      }
      if(snowy) for(let t=1;t<6;t++) if(events.every(([v])=>Math.abs(v-t)>.01)) events.push([t,height(t)]);
      events.sort((a,b)=>a[0]-b[0]);
      for(const [t,y] of events) key(id,t,drift(t),y,z,0,0,tilt);
      key(id,6,drift(6),height(6),z,0,0,tilt);
    }
  }
  if(name==='metropolis'||name==='rain') metropolis();
  else if(name==='ocean') ocean();
  else if(name==='fire'||name==='explosion') sparks(name==='explosion');
  else alpine();
  precipitation();
  return lines.join('\n')+'\n';
}
