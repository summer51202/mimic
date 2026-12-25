const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {PNG}=require('pngjs');
const {execFileSync}=require('node:child_process');
const layout=JSON.parse(fs.readFileSync('web/public/pixel-ui/v1/scenes/home/layout.json','utf8'));
const base='web/public/pixel-ui/v1/';
const read=p=>PNG.sync.read(fs.readFileSync(p));
const asset=p=>read(base+p+'.png');
const make=(width,height)=>new PNG({width,height});
const get=(a,x,y)=>x<0||y<0||x>=a.width||y>=a.height?0:a.data.readUInt32BE(4*(y*a.width+x));
const put=(a,x,y,c)=>{if(x>=0&&y>=0&&x<a.width&&y<a.height)a.data.writeUInt32BE(c>>>0,4*(y*a.width+x));};
const each=(a,f)=>{for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++)f(x,y,get(a,x,y));};
const crop=(a,x,y,w,h)=>{const b=make(w,h);each(b,(i,j)=>put(b,i,j,get(a,x+i,y+j)));return b;};
const paste=(a,b,x,y,z=1)=>each(b,(i,j,c)=>{if(c&255)for(let v=0;v<z;v++)for(let u=0;u<z;u++)put(a,x+i*z+u,y+j*z+v,c);});
const save=(n,a)=>fs.writeFileSync(path.join(__dirname,n+'.png'),PNG.sync.write(a));
const rgb=c=>[c>>>24,c>>>16&255,c>>>8&255];
const hex=c=>'#'+(c>>>8).toString(16).padStart(6,'0');
const color=s=>parseInt(s.slice(1)+'ff',16);
const bounds=a=>{let l=a.width,t=a.height,r=-1,b=-1;each(a,(x,y,c)=>{if((c&255)>127){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}});return [l,t,r,b];};
const src=read(path.join(__dirname,'sources/warrior-turnaround.png'));
const directions=['down','up','side'];
const framesBySize={};
for(const [size,w,h,ground,height] of [['desktop',128,160,156,149],['phone',104,128,125,119]]){
  const slot=layout[size].avatarSlots.warrior; assert.deepEqual([w,h,ground, w/2],[slot.width,slot.height,slot.ground[1]-slot.y,slot.ground[0]-slot.x]);
  const idle=asset('motion/avatar-warrior-'+size),stand=crop(idle,0,0,w,h);
  const palette=new Set();each(idle,(x,y,c)=>{if(c&255)palette.add(c);});
  const colors=[...palette];const nearest=c=>{const [r,g,b]=rgb(c);let best=colors[0],distance=Infinity;for(const p of colors){const [R,G,B]=rgb(p),d=2*(R-r)**2+3*(G-g)**2+(B-b)**2;if(d<distance){best=p;distance=d;}}return best;};
  const outline=colors.reduce((a,b)=>rgb(a).reduce((s,x)=>s+x,0)<rgb(b).reduce((s,x)=>s+x,0)?a:b);
  function sample(row,col){
    const xs=[0,370,700,1050,1448],ys=[0,333,674,1086];
    const cell=crop(src,xs[col],ys[row],xs[col+1]-xs[col],ys[row+1]-ys[row]);
    const [l,t,r,b]=bounds(cell),scale=height/(b-t+1),nw=Math.round((r-l+1)*scale),out=make(w,h);
    const x0=Math.round((w-nw)/2),y0=ground-height+1;
    for(let j=0;j<height;j++)for(let i=0;i<nw;i++){
      const c=get(cell,l+Math.min(r-l,Math.floor((i+.5)/scale)),t+Math.min(b-t,Math.floor((j+.5)/scale)));
      if((c&255)>127)put(out,x0+i,y0+j,nearest(c));
    }
    // Keep a continuous dark contour on the sampled silhouette.
    const copy=crop(out,0,0,w,h);
    each(copy,(x,y,c)=>{if(c&255&&[[1,0],[-1,0],[0,1],[0,-1]].some(([i,j])=>!(get(copy,x+i,y+j)&255)))put(out,x,y,outline);});
    return out;
  }
  function front(step){
    const passing=step===1||step===3;
    const bob=passing?0:1;
    const a=make(w,h);
    paste(a,stand,0,bob);
    const mid=w/2,cut=ground-Math.round(height*.19);
    const bootTop=cut+bob;
    const rearLift=Math.round(height*.055);
    const reach=Math.round(w*.32);
    // Modify only the lower legs. Their connection at bootTop stays attached to
    // the original armor, while the visible boot tips move by alternating strides.
    for(let side=0;side<2;side++){
      const rear=!passing&&side===(step===0?1:0);
      const bottom=rear?ground-rearLift:ground;
      const xStart=side===0?mid-reach:mid;
      const xEnd=side===0?mid:mid+reach;
      for(let y=bootTop;y<=ground+1;y++){
        for(let x=xStart;x<xEnd;x++){
          if(y>bottom){put(a,x,y,0);continue;}
          const progress=(y-bootTop)/(bottom-bootTop);
          const sourceY=Math.round(cut+progress*(ground-cut));
          const direction=side===0?-1:1;
          const shift=passing?-Math.round(progress*4):rear?-Math.round(progress*2):Math.round(progress*2);
          const sourceX=x-direction*shift;
          put(a,x,y,get(stand,sourceX,sourceY));
        }
      }
      // Expose a dark sole on the lifted rear boot using the existing boot outline.
      if(rear){
        const sole=nearest(color(size==='desktop'?'#261c1c':'#221826'));
        for(let x=xStart;x<xEnd;x++){
          if(get(a,x,bottom)&255)put(a,x,bottom,sole);
        }
      }
    }
    return a;
  }
  // The serration beneath the gold helmet rim is hair. Preserve the silhouette
  // and the helmet rim, changing only the gold hair pixels to the front hair ramp.
  function fixHair(a,direction,frame){
    const isDesktop=size==='desktop';
    const dark=color(isDesktop?'#261c1c':'#221826');
    const midBrown=color(isDesktop?'#833a27':'#7a3022');
    const light=color(isDesktop?'#a75741':'#ad7c64');
    const gold=c=>{const [r,g,b]=rgb(c);return (c&255)&&r>90&&r>g*1.04&&g>r*.49&&b<g*.58;};
    const limits=direction==='up'
      ?(isDesktop?[[56,65,34,79],[56,65,33,78],[56,65,33,78],[56,65,32,77]]
                 :[[45,52,29,65],[45,52,28,64],[45,52,29,65],[45,52,27,63]])
      :(isDesktop?[[56,67,39,60],[56,67,43,63],[56,67,42,63],[56,67,43,64]]
                 :[[45,54,31,49],[46,54,35,51],[46,54,35,51],[46,54,36,52]]);
    const [top,bottom,left,right]=limits[frame];
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
      const c=get(a,x,y);
      if(!gold(c))continue;
      const [r,g]=rgb(c);
      put(a,x,y,r+g<230?dark:r+g>390?light:midBrown);
    }
  }
  const rows=[Array.from({length:4},(_,i)=>front(i)),...Array.from({length:2},(_,i)=>Array.from({length:4},(_,j)=>sample(i+1,j)))];
    // Reverse the visible rear boots on the third beat while preserving the cape and gear.
  const rear=rows[1][2],rearCopy=crop(rear,0,0,w,h);
  const bootTop=ground-Math.round(height*.15);
  const center=Math.round(w*.53); for(let y=bootTop;y<=ground;y++)for(let x=center-Math.round(w*.17);x<=center+Math.round(w*.17);x++)
    put(rear,x,y,get(rearCopy,2*center-x,y));
  // Align each pose by the bottom four rows, the same anchor convention as G1.
  for(let k=1;k<3;k++)for(let i=0;i<4;i++){
    const a=rows[k][i];let l=w,r=-1;
    for(let y=ground-3;y<=ground;y++)for(let x=0;x<w;x++)if(get(a,x,y)&255){l=Math.min(l,x);r=Math.max(r,x);}
    const shift=Math.round(w/2-(l+r)/2);
    // A stride can move the contact foot without translating the torso. Center the body
    // using the passing pose and use that common offset across the whole direction.
    if(i===1)rows[k].anchorShift=shift;
  }
  for(let k=1;k<3;k++)rows[k]=rows[k].map(a=>{const out=make(w,h);paste(out,a,rows[k].anchorShift,0);return out;});
  for(let k=1;k<3;k++)rows[k].forEach((a,i)=>fixHair(a,directions[k],i));
  // Verify the one-pixel bob and preserve all upper-body artwork pixel-for-pixel.
  for(let i=0;i<4;i++){
    const bob=i%2===0?1:0;
    const upper=ground-Math.round(height*.19);
    for(let y=0;y<upper;y++)for(let x=0;x<w;x++)
      assert.equal(get(rows[0][i],x,y+bob),get(stand,x,y));
  }
  framesBySize[size]=rows;
  for(let k=0;k<3;k++){
    const sheet=make(w*4,h);
    rows[k].forEach((a,i)=>{assert.equal(bounds(a)[3],ground);each(a,(x,y,c)=>{assert([0,255].includes(c&255));if(c&255)assert(palette.has(c));});paste(sheet,a,w*i,0);});
        assert.deepEqual([sheet.width,sheet.height],[w*4,h]);
    if(k){
      const original=read(path.join(__dirname,'warrior-walk-'+directions[k]+'-'+size+'-v1.png'));
      each(sheet,(x,y,c)=>assert.equal(c&255,get(original,x,y)&255));
    }
    save('warrior-walk-'+directions[k]+'-'+size,sheet);
        if(k){
      const standing=crop(rows[k][1],0,0,w,h);
      if(k===1){
        const original=crop(standing,0,0,w,h);
        const cut=ground-Math.round(height*.10);
        // Duplicate the planted boot into the other side of the standing pose.
        const mid=Math.round(w*.45),span=Math.round(w*.16);
        for(let y=cut;y<=ground;y++)for(let x=mid-span;x<mid;x++)
          put(standing,x,y,get(original,2*mid+1-x,y));
      }
      assert.equal(bounds(standing)[3],ground);
      each(standing,(x,y,c)=>{assert([0,255].includes(c&255));if(c&255)assert(palette.has(c));});
            const originalStand=read(path.join(__dirname,'warrior-stand-'+directions[k]+'-'+size+'-v1.png'));
      each(standing,(x,y,c)=>assert.equal(c&255,get(originalStand,x,y)&255));
      save('warrior-stand-'+directions[k]+'-'+size,standing);
    }
  }
  const cmp=make(w*6,h*3);paste(cmp,stand,0,0,3);paste(cmp,rows[0][0],3*w,0,3);save('compare-'+size,cmp);
}
function flip(a){const b=make(a.width,a.height);each(a,(x,y,c)=>put(b,a.width-1-x,y,c));return b;}
function four(rows){return [...rows,rows[2].map(flip)];}
const d=four(framesBySize.desktop),p=four(framesBySize.phone);
const preview=make(4*(128+384+104+312),4*480);
for(let y=0;y<4;y++)for(let i=0;i<4;i++){
  paste(preview,d[y][i],i*128,y*480);paste(preview,d[y][i],512+i*384,y*480,3);
  paste(preview,p[y][i],2048+i*104,y*480);paste(preview,p[y][i],2464+i*312,y*480,3);
}
save('walk-preview',preview);
const comp=make(768,480+384);
paste(comp,read(path.join(__dirname,'compare-desktop.png')),0,0);
paste(comp,read(path.join(__dirname,'compare-phone.png')),0,480);save('compare',comp);
for(const size of ['desktop','phone'])fs.unlinkSync(path.join(__dirname,'compare-'+size+'.png'));
// GIF frame strips are encoded with ffmpeg at 150 ms.
for(let i=0;i<4;i++){let a=make(4*384,480);for(let j=0;j<4;j++)paste(a,d[j][i],j*384,0,3);save('gif-'+i,a);}
execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','20/3','-i',path.join(__dirname,'gif-%d.png'),'-filter_complex','split[s0][s1];[s0]palettegen=reserve_transparent=1[p];[s1][p]paletteuse','-loop','0',path.join(__dirname,'walk.gif')]);
for(let i=0;i<4;i++)fs.unlinkSync(path.join(__dirname,'gif-'+i+'.png'));
for(let i=0;i<4;i++){
  const a=make(768,864);
  const old=read(path.join(__dirname,'warrior-walk-down-desktop-v1.png'));
  paste(a,crop(old,i*128,0,128,160),0,0,3);
  paste(a,d[0][i],384,0,3);
  const oldPhone=read(path.join(__dirname,'warrior-walk-down-phone-v1.png'));
  paste(a,crop(oldPhone,i*104,0,104,128),0,480,3);
  paste(a,p[0][i],384,480,3);
  save('front-gif-'+i,a);
}
execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','20/3','-i',path.join(__dirname,'front-gif-%d.png'),'-filter_complex','split[s0][s1];[s0]palettegen=reserve_transparent=1[p];[s1][p]paletteuse','-loop','0',path.join(__dirname,'front-v1-vs-v2.gif')]);
for(let i=0;i<4;i++)fs.unlinkSync(path.join(__dirname,'front-gif-'+i+'.png'));
const existing=JSON.parse(fs.readFileSync(base+'mimiku/buddy/eyes.json','utf8'));
const desktop=asset('mimiku/buddy/lookbase-desktop'),phone=asset('scenes/home/actors/mimiku-phone');
assert.deepEqual([phone.width,phone.height,desktop.width,desktop.height],[96,100,118,123]); const blank=crop(phone,0,0,phone.width,phone.height);
const white=c=>{const [r,g,b]=rgb(c);return (c&255)===255&&r>150&&g>135&&b>100;};
const eyeSpecs=[{bounds:[30,17,46,29],rect:[39,20,5,5],origin:[36,21]},{bounds:[61,11,75,22],rect:[70,15,5,3],origin:[66,15]}];
const phoneEyes=eyeSpecs.map(({bounds,rect,origin})=>{
  const [x,y,width,height]=rect,pixels=[];
  for(let j=0;j<height;j++){let row=[];for(let i=0;i<width;i++){const c=get(phone,x+i,y+j);if(white(c)){row.push(null);continue;}row.push(hex(c));let replacement=get(phone,x-3,y+j);if(!white(replacement))replacement=get(phone,x-4,y+j);assert(white(replacement));put(blank,x+i,y+j,replacement);}pixels.push(row);}
  const [l,t,r,b]=bounds;
    let highlight=null,bright=-1;
  pixels.forEach((row,j)=>row.forEach((p,i)=>{if(p){const c=rgb(color(p)).reduce((s,v)=>s+v,0);if(c>bright){bright=c;highlight={x:x+i,y:y+j,color:p};}}}));
  return {bounds,center:[(l+r)/2,(t+b)/2],origin,pupil:{x,y,width,height,color:'#08071f',pixels},highlight};
});
function offset(base,e){
  const {origin,pupil}=e;
  function fits(dx,dy){
    return pupil.pixels.every((row,j)=>row.every((p,i)=>!p||[[0,0],[1,0],[-1,0],[0,1],[0,-1]].every(([u,v])=>white(get(base,origin[0]+dx+i+u,origin[1]+dy+j+v)))));
  }
  assert(fits(0,0),'center must fit');
  e.offsets=[];
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    let n=0;if(i||j)while(fits((n+1)*i,(n+1)*j))n++;
    e.offsets.push([n*i,n*j]);
  }
  e.range={left:-e.offsets[3][0],right:e.offsets[5][0],up:-e.offsets[1][1],down:e.offsets[7][1]};
  assert(e.offsets.every(([x,y])=>fits(x,y)));
}
function gaze(base,eyes,index){
  const a=crop(base,0,0,base.width,base.height);
  for(const e of eyes){const p=e.pupil,[x,y]=index===undefined?[p.x,p.y]:e.origin.map((v,k)=>v+e.offsets[index][k]);p.pixels.forEach((row,j)=>row.forEach((c,i)=>{if(c)put(a,x+i,y+j,color(c));}));}
  return a;
}
const old=existing.desktop.eyes.map(e=>e.offsets);
existing.desktop.eyes.forEach(e=>offset(desktop,e));
const right=phoneEyes[1];
const oldPhone=gaze(blank,phoneEyes);
assert(oldPhone.data.equals(phone.data));
const rightPupil=right.pupil;
const highlightColor=right.highlight.color;
const oldRight={...rightPupil};
rightPupil.width=4;
rightPupil.height=4;
rightPupil.pixels=Array.from({length:rightPupil.height},()=>Array(rightPupil.width).fill(rightPupil.color));
rightPupil.pixels[0][0]=highlightColor;
right.highlight={x:rightPupil.x,y:rightPupil.y,color:highlightColor};
phoneEyes.forEach(e=>offset(blank,e));
const expected=crop(phone,0,0,phone.width,phone.height);
oldRight.pixels.forEach((row,y)=>row.forEach((pixel,x)=>{
  if(pixel)put(expected,oldRight.x+x,oldRight.y+y,get(blank,oldRight.x+x,oldRight.y+y));
}));
for(let y=0;y<rightPupil.height;y++)for(let x=0;x<rightPupil.width;x++)
  put(expected,rightPupil.x+x,rightPupil.y+y,color(x===0&&y===0?highlightColor:rightPupil.color));
assert(gaze(blank,phoneEyes).data.equals(expected.data));
assert.equal(new Set(rightPupil.pixels.flat()).size,2);
assert.equal(rightPupil.pixels.flat().filter(c=>c===highlightColor).length,1);
assert.deepEqual(phoneEyes[0],JSON.parse(fs.readFileSync(path.join(__dirname,'eyes-v1.json'),'utf8')).phone96.eyes[0]);
assert.deepEqual(existing.desktop,JSON.parse(fs.readFileSync(path.join(__dirname,'eyes-v1.json'),'utf8')).desktop);
assert(gaze(desktop,existing.desktop.eyes).data.equals(asset('scenes/home/actors/mimiku-desktop').data));
save('mimiku-home-lookbase-phone',blank);
fs.writeFileSync(path.join(__dirname,'eyes.json'),JSON.stringify({desktop:existing.desktop,phone96:{eyes:phoneEyes,heldPupil:{width:2,height:2}}},null,2)+'\n');
const look=make(96*9,100*9);for(let i=0;i<9;i++)paste(look,gaze(blank,phoneEyes,i),i%3*96*3,Math.floor(i/3)*100*3,3);save('look',look);

console.log(JSON.stringify({old,desktop:existing.desktop.eyes.map(e=>e.offsets),phone:phoneEyes.map(e=>e.offsets)},null,2));
console.log('All sheet geometry, palette, alpha, ground, gaze clearance and restoration checks passed.');








