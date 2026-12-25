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
    const a=crop(stand,0,0,w,h);
    
    // Preserve the entire approved head, torso, weapons and upper legs. Shorten one boot
    // and pull the opposite boot forward, so the visible grounded sole alternates.
    const cut=ground-Math.round(height*.14),mid=w/2,reach=Math.round(w*.32);
    for(let y=cut;y<=ground;y++)for(let x=mid-reach;x<mid+reach;x++){
      const side=x<mid?0:1,back=side===(step===0?1:0);
      const passing=step===1||step===3; const dy=passing?0:back?Math.round(height*.045):0;
      const inward=passing?Math.round((y-cut)/(ground-cut)*w*.045):0; const sx=x+(side===0?-inward:inward); put(a,x,y, y+dy<=ground?get(stand,sx,y+dy):0);
    }
    return a;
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
  framesBySize[size]=rows;
  for(let k=0;k<3;k++){
    const sheet=make(w*4,h);
    rows[k].forEach((a,i)=>{assert.equal(bounds(a)[3],ground);each(a,(x,y,c)=>{assert([0,255].includes(c&255));if(c&255)assert(palette.has(c));});paste(sheet,a,w*i,0);});
    assert.deepEqual([sheet.width,sheet.height],[w*4,h]); save('warrior-walk-'+directions[k]+'-'+size,sheet);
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
phoneEyes.forEach(e=>offset(blank,e));
assert(gaze(blank,phoneEyes).data.equals(phone.data));
assert(gaze(desktop,existing.desktop.eyes).data.equals(asset('scenes/home/actors/mimiku-desktop').data));
save('mimiku-home-lookbase-phone',blank);
fs.writeFileSync(path.join(__dirname,'eyes.json'),JSON.stringify({desktop:existing.desktop,phone96:{eyes:phoneEyes,heldPupil:{width:2,height:2}}},null,2)+'\n');
const look=make(96*9,100*9);for(let i=0;i<9;i++)paste(look,gaze(blank,phoneEyes,i),i%3*96*3,Math.floor(i/3)*100*3,3);save('look',look);
console.log(JSON.stringify({old,desktop:existing.desktop.eyes.map(e=>e.offsets),phone:phoneEyes.map(e=>e.offsets)},null,2));
console.log('All sheet geometry, palette, alpha, ground, gaze clearance and restoration checks passed.');




