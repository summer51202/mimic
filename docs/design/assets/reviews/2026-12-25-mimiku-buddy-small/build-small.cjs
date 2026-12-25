// Run from the repository root with NODE_PATH=web/node_modules.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict')
const {PNG}=require('pngjs')
const file=n=>path.join(__dirname,n)
const read=p=>PNG.sync.read(fs.readFileSync(p+'.png'))
const asset=p=>read('web/public/pixel-ui/v1/'+p)
const write=(n,t)=>fs.writeFileSync(file(n),t)
const save=(n,a)=>{write(n+'.png',PNG.sync.write(a)); assert(read(file(n)).data.equals(a.data))}
const make=(width=64,height=67)=>new PNG({width,height})
const copy=a=>({width:a.width,height:a.height,data:Buffer.from(a.data)})
const get=(a,x,y)=>x<0||y<0||x>=a.width||y>=a.height?0:a.data.readUInt32BE(4*(x+y*a.width))
function put(a,x,y,c){
  assert(x>=0&&y>=0&&x<a.width&&y<a.height)
  a.data.writeUInt32BE(c,4*(x+y*a.width))
}
function each(a,fn){for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++)fn(x,y,get(a,x,y))}
function crop(a,x,y,w,h){
  const b=make(w,h)
  each(b,(i,j)=>put(b,i,j,get(a,x+i,y+j)))
  return b
}
function paste(a,b,x,y,z=1){
  each(b,(i,j,c)=>{
    const alpha=(c&255)/255
    if(!alpha)return
    for(let u=0;u<z;u++)for(let v=0;v<z;v++){
      const X=x+i*z+u,Y=y+j*z+v
      if(alpha===1)put(a,X,Y,c)
      else{
        const bg=rgb(get(a,X,Y))
        const values=rgb(c).map((v,k)=>Math.round(v*alpha+bg[k]*(1-alpha)))
        put(a,X,Y,values.reduce((n,v)=>n*256+v,0)*256+255)
      }
    }
  })
}
function strip(...frames){
  const a=make(frames.length*64,67)
  frames.forEach((b,i)=>paste(a,b,i*64,0))
  return a
}
function palette(a){
  const set=new Set()
  each(a,(x,y,c)=>{if(c&255)set.add(c)})
  return set
}
const phone=asset('scenes/home/actors/mimiku-phone'), colors=palette(phone)
const rgb=c=>[c>>>24,c>>>16&255,c>>>8&255]
function nearest(r,g,b){
  let min=Infinity,result
  for(const c of colors){
    const [R,G,B]=rgb(c),d=2*(R-r)**2+3*(G-g)**2+(B-b)**2
    if(d<min){min=d;result=c}
  }
  return result
}
// Integrate source pixel coverage in premultiplied RGBA.
function area(src){
  const out=make(), sx=src.width/64,sy=src.height/67
  each(out,(x,y)=>{
    const sum=[0,0,0]
    let weight=0
    for(let j=Math.floor(y*sy);j<(y+1)*sy;j++)for(let i=Math.floor(x*sx);i<(x+1)*sx;i++){
      const c=get(src,i,j)
      const a=(c&255)*(Math.min(i+1,(x+1)*sx)-Math.max(i,x*sx))*
        (Math.min(j+1,(y+1)*sy)-Math.max(j,y*sy))
      weight+=a
      rgb(c).forEach((v,k)=>sum[k]+=a*v)
    }
    if(weight>0)put(out,x,y,sum.reduce((n,v)=>256*n+Math.round(v/weight),0)*256+Math.round(weight/(sx*sy)))
  })
  return out
}
const ref=area(phone), large=area(asset('scenes/home/actors/mimiku-desktop'))
save('ref-area-from96',ref)
save('ref-area-from118',large)
const ink=nearest(9,8,30),dark=nearest(79,37,30),brown=nearest(125,61,32),
  oak=nearest(173,98,43),light=nearest(209,139,66),glint=nearest(255,239,146),
  gold=nearest(255,194,16),amber=nearest(202,118,12),white=nearest(255,255,255),
  ivory=nearest(242,234,205),shade=nearest(186,165,122),red=nearest(220,62,50),
  wine=nearest(128,17,27),pink=nearest(252,128,96)
let canvas=make()
const px=(x,y,c)=>put(canvas,x,y,c)
function line(c,...p){
  for(let k=2;k<p.length;k+=2){
    const x=p[k-2],y=p[k-1],dx=p[k]-x,dy=p[k+1]-y,n=Math.max(Math.abs(dx),Math.abs(dy),1)
    for(let i=0;i<=n;i++)px(x+Math.round(dx*i/n),y+Math.round(dy*i/n),c)
  }
}
function poly(c,...p){
  for(let y=0;y<67;y++){
    const xs=[]
    for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
      if((p[i+1]>y)!=(p[j+1]>y))xs.push(p[i]+(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1]))
    }
    xs.sort((a,b)=>a-b)
    for(let i=0;i<xs.length;i+=2)for(let x=Math.ceil(xs[i]);x<=xs[i+1];x++)px(x,y,c)
  }
  line(c,...p,p[0],p[1])
}
function rect(c,x,y,w,h){for(let j=0;j<h;j++)for(let i=0;i<w;i++)px(x+i,y+j,c)}
// Keep the reference perspective. Increase local contrast before matching
// actual phone colors, then ink the silhouette and edit individual details.
each(ref,(x,y,c)=>{
  if(y<2||(c&255)<128)return
  const around=[[1,0],[-1,0],[0,1],[0,-1]].map(([u,v])=>get(ref,x+u,y+v))
  const edge=y===2||around.some(v=>(v&255)<128)
  const sharp=rgb(c).map((v,i)=>v+.45*(v-around.reduce((a,t)=>a+rgb(t)[i],0)/4))
  px(x,y,edge?ink:nearest(...sharp))
})
// Arched side panel, curved rails and lock.
line(ink,3,25,2,16,3,13,5,12,7,12,9,15,11,23,4,29,3,25)
for(let j=0;j<3;j++)line(brown,4,18+3*j,7+j,15+3*j)
line(ink,8,9,12,13,15,23,16,24,35,21)
line(ink,15,23,4,32)
line(ink,38,12,39,17,39,18)
line(ink,41,21,59,16)
rect(ink,35,18,6,5);rect(gold,36,19,4,3);line(glint,36,19,38,19)
line(ink,38,20,38,21);px(37,20,ink)
// Two staggered rows of tapered enamel teeth, no added tongue.
poly(ink,6,32,16,25,34,23,40,23,36,31,34,39,20,39,12,37,6,34)
line(brown,16,25,34,23,40,23);line(nearest(225,145,100),17,25,34,23)
line(brown,7,35,19,40,33,40);line(nearest(225,145,100),12,37,20,40,33,40)
for(const [x,y,h,w] of [[10,30,2,2],[14,28,3,2],[20,26,4,3],[25,26,4,3],
  [31,25,5,3],[37,24,5,4],[43,23,4,3],[48,21,4,3],[54,20,3,3],
  [12,36,-3,2],[16,38,-3,3],[21,39,-5,3],[26,39,-3,2],[31,39,-4,3]]){
  const dir=Math.sign(h)
  for(let j=0;j<Math.abs(h);j++){
    const tip=j===Math.abs(h)-1
    if(!tip)rect(shade,x-1,y+j*dir,w,1)
    if(j===Math.abs(h)-2 && w>=3)px(x-1,y+j*dir,ink)
    rect(ivory,x,y+j*dir,tip?1:Math.min(w-1,Math.abs(h)-j),1)
  }
}
// Coin rim, heart notch, slanted foot grain.
line(ink,36,35,36,40,38,44,42,48,48,50,54,49,59,46)
line(wine,43,35,43,33,45,31,47,31,50,33,53,30,55,30,57,32,57,35,52,41,44,36,43,35)
line(pink,44,34,45,33,46,33);px(55,32,ivory)
line(brown,7,59,8,62);line(oak,20,64,19,65);line(oak,53,60,55,62)
line(ink,16,64,16,66,23,66,23,64)
// Separate brow fill from the lid grain for the two expressive poses.
poly(oak,17,8,20,6,25,6,25,8,18,10)
line(light,20,10,24,9)
line(oak,41,4,48,4);line(oak,41,5,48,5);line(oak,42,6,49,6);line(light,43,7,46,6)
const brows=[[18,9,22,6],[43,6,45,5,47,6]]
for(const p of brows)line(nearest(54,25,23),...p)
const sockets=[[20,11,9,9],[42,8,7,7]]
function eye([x,y,w,h],fill,expand=0){
  const r=(w-1)/2,cx=x+r,cy=y+r
  for(let j=-r-1-expand;j<=r+1+expand;j++)for(let i=-r-1-expand;i<=r+1+expand;i++){
    const d=Math.hypot(i,j)
    if(d<r+1.45+expand)px(cx+i,cy+j,d<r+.45+expand?fill:ink)
  }
}
sockets.forEach(s=>eye(s,white))
// Ivory reflected light along the lower rim, clear of all pupil paths.
for(const [x,y,w,h] of sockets){
  const r=(w-1)/2
  for(let i=-r;i<=r;i++){
    const j=Math.floor(Math.sqrt((r+.45)**2-i*i))
    if(j>=2)px(x+r+i,y+r+j,ivory)
  }
}
const blank=copy(canvas)
const code=c=>'#'+c.toString(16).padStart(8,'0')
const eyes=sockets.map(([x,y,w,h],k)=>{
  const origin=[x+Math.floor(w/2)-1,y+Math.floor(h/2)-1]
  const pixels=[[ink,k?ink:ivory],[ink,ink]].map(row=>row.map(c=>code(c).slice(0,7)))
  function fits(dx,dy){
    for(let i=0;i<2;i++)for(let j=0;j<2;j++)
      for(const [u,v] of dx&&dy?[[0,0]]:[[0,0],[1,0],[-1,0],[0,1],[0,-1]])
        if(Math.hypot(origin[0]+dx+i+u-x-(w-1)/2,origin[1]+dy+j+v-y-(h-1)/2)>=(w-1)/2+.45)return false
    return true
  }
  const offsets=[]
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    let n=0
    if(i||j){while((!i||!j||n<(k?1:2))&&fits((n+1)*i,(n+1)*j))n++;assert(n>=1)}
    offsets.push([n*i,n*j])
  }
  return {bounds:[x,y,x+w-1,y+h-1],center:[x+(w-1)/2,y+(h-1)/2],origin,
    range:{left:-offsets[3][0],right:offsets[5][0],up:-offsets[1][1],down:offsets[7][1]},
    offsets,pupil:{x:origin[0]+(k?2:3),y:origin[1],width:2,height:2,color:pixels[0][0],pixels},highlight:k?null:{x:origin[0]+4,y:origin[1],color:pixels[0][1]}}
})
const metadata={small:{eyes,heldPupil:{width:1,height:1}}}
write('eyes.json',JSON.stringify(metadata,null,2)+'\n')
function gaze(a,info,index){
  const result=copy(a)
  for(const {origin,pupil,offsets} of info.eyes){
    const [x,y]=index===undefined?[pupil.x,pupil.y]:origin.map((v,i)=>v+offsets[index][i])
    pupil.pixels.forEach((row,j)=>row.forEach((p,i)=>{
      assert([white,ivory].includes(get(a,x+i,y+j)))
      put(result,x+i,y+j,parseInt(p.slice(1)+'ff',16))
    }))
  }
  return result
}
const base=copy(blank)
for(const {pupil:p} of eyes)for(let i=0;i<2;i++)for(let j=0;j<2;j++)put(base,p.x+i,p.y+j,parseInt(p.pixels[j][i].slice(1)+'ff',16))
function face(state){
  canvas=copy(base)
  sockets.forEach((s,k)=>{
    const [x,y,w,h]=s,c=x+(w-1)/2,b=y+(h-1)/2
    if(state==='blink'||state==='sleep'){
      eye(s,oak)
      for(let i=1;i<w-1;i++){
        const d=Math.min(i,w-1-i)
        px(x+i,b+(state==='blink'?0:d===1?-1:d===2?0:1),ink)
      }
    }else if(state==='happy'){
      eye(s,white)
      for(let i=1;i<w-1;i++){
        const d=Math.min(i,w-1-i)
        rect(ink,x+i,b+1-Math.min(d-1,2),1,2)
      }
    }else if(state==='held'){
      line(oak,...brows[k]);eye(s,white,1);px(c,b-2,ink)
      line(nearest(54,25,23),...(k?[42,4,44,3,47,4]:[18,7,21,5,24,6]))
    }else if(state==='concerned'){
      line(oak,...brows[k]);eye(s,white);rect(ink,c+(k?-2:0),b,2,2)
      const start=k?x:x+w-1,end=k?x+w-1:x
      line(ink,start,y-2,c,y+1,end,y+2)
      line(brown,start,y-3,c,y,end,y+1)
    }
  })
  if(state==='held'){line(ink,24,3,22,1);line(ink,27,2,27,1)}
  if(state==='concerned'){
    poly(ink,59,9,61,6,62,6,63,8,62,9);line(white,61,8,62,7)
    poly(ink,60,11,62,11,63,13,62,14);px(62,12,ivory)
  }
  return canvas
}
const blink=face('blink'),sleep=face('sleep'),happy=face('happy'),held=face('held'),concerned=face('concerned')
function rise(a,top,bottom,left,right){
  const b=copy(a)
  for(let x=left;x<=right;x++)for(let y=top;y<=bottom;y++)put(b,x,y,get(a,x,y+1))
  return b
}
const idle2=rise(base,1,21,14,55),hop=rise(happy,0,66,0,63)
const images={'small-base':base,'idle-small':strip(base,idle2,blink),'happy-small':strip(happy,hop),
  'concerned-small':concerned,'held-small':held,'sleep-small':sleep,'lookbase-small':blank}
for(const [name,a] of Object.entries(images))save('mimiku-'+name,a)
const extents=a=>{
  const p=[]
  each(a,(x,y,c)=>{if(c&255)p.push([x,y])})
  return box(p)
}
function box(p){
  const x=p.map(v=>v[0]),y=p.map(v=>v[1])
  return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)]
}
function components(a){
  const remaining=new Set(),groups=[]
  each(a,(x,y,c)=>{if(c&255)remaining.add(x+y*a.width)})
  while(remaining.size){
    const q=[remaining.values().next().value]
    remaining.delete(q[0])
    for(const i of q)for(const j of [i-1,i+1,i-a.width,i+a.width])
      if((Math.abs(i%a.width-j%a.width)<=1)&&remaining.delete(j))q.push(j)
    groups.push(q.map(v=>[v%a.width,Math.floor(v/a.width)]))
  }
  return groups.sort((a,b)=>b.length-a.length)
}
assert.equal(components(base).length,1)
assert.deepEqual(extents(base),[0,2,63,66])
const baseColors=palette(base)
const report=[]
const eyesMask=[[20,11,28,19],[42,8,48,14]]
function check(name,a,masks,bottom=66){
  assert.deepEqual([a.width,a.height],[64,67])
  let count=0
  each(a,(x,y,c)=>{
    assert((c&255)===0||(c&255)===255)
    if(c&255)assert((a===base?colors:baseColors).has(c),name+' color '+code(c))
    if(c!==get(base,x,y)){
      assert(masks.some(([l,t,r,b])=>x>=l&&x<=r&&y>=t&&y<=b),name+' outside '+[x,y])
      count++
    }
  })
  assert.equal(extents(a)[3],bottom)
  if(bottom===66)assert(a.data.subarray(-256).equals(base.data.subarray(-256)))
  report.push('| '+name+' | '+(masks.map(m=>'('+m.slice(0,2)+')–('+m.slice(2)+')').join('、')||'無')+' | '+count+' | 0 | '+bottom+' |')
}
check('base',base,[])
for(const [name,n] of [['idle',3],['happy',2]]){
  const a=read(file('mimiku-'+name+'-small'))
  assert.deepEqual([a.width,a.height],[64*n,67])
  for(let i=0;i<n;i++){
    const b=crop(a,i*64,0,64,67)
    if(name==='idle'){
      check('idle '+(i+1),b,[[],[[14,1,55,21]],eyesMask][i])
      assert.equal(components(b).length,1)
    }else check('happy '+(i+1),b,i?[[0,1,63,66]]:eyesMask,66-i)
  }
}
check('held',held,[[18,5,31,21],[40,3,52,16],[22,1,27,3]])
check('concerned',concerned,[[18,6,29,20],[42,4,50,15],[59,6,63,14]])
check('sleep',sleep,eyesMask)
check('lookbase',blank,eyes.map(({pupil:p})=>[p.x,p.y,p.x+1,p.y+1]))
const info=JSON.parse(fs.readFileSync(file('eyes.json'))).small
const clean=read(file('mimiku-lookbase-small'))
assert(gaze(clean,info).data.equals(read(file('mimiku-small-base')).data))
console.log('Palette',baseColors.size,'restored diff 0',eyes.map(e=>e.range))
console.log(report.join('\n'))
function board(name,rows,zoom,w,h){
  const a=make(rows[0].length*w*zoom,rows.length*h*(zoom+1))
  a.data.fill(Buffer.from([250,242,226,255]))
  let y=0
  for(const z of [1,zoom])for(const row of rows){
    row.forEach((sprite,i)=>{
      const x=(a.width-w*z*row.length)/2+(i*w+(w-sprite.width)/2)*z
      paste(a,sprite,x,y+(h-5-extents(sprite)[3])*z,z)
    })
    y+=h*z
  }
  save(name,a)
}
const views=Array.from({length:9},(_,i)=>gaze(clean,info,i))
board('look',[views.slice(0,3),views.slice(3,6),views.slice(6)],6,74,77)
const comparison=[[base,blink,happy,concerned,held,sleep]],fixRows=[]
fs.mkdirSync(file('idle-fix'),{recursive:true})
const diff=['size,frame,x,y,oldRGBA,newRGBA']
for(const size of ['phone','desktop']){
  const actor=asset('scenes/home/actors/mimiku-'+size)
  const old=asset('motion/mimiku-idle-'+size),fixed=copy(old)
  const w=actor.width,h=actor.height
  const frame=(a,i)=>crop(a,w*i,0,w,h)
  assert(frame(old,0).data.equals(actor.data))
  for(const f of [1,2]){
    const original=frame(old,f)
    for(const group of components(original).slice(1)){
      assert(group.length<=3)
      for(const [x,y] of group){
        const c=get(actor,x,y)
        assert(y<=10&&!(c&255))
        diff.push([size,f+1,x,y,code(get(original,x,y)),code(c)].join(','))
        put(fixed,x+w*f,y,c)
      }
    }
    const updated=frame(fixed,f)
    assert.equal(components(updated).length,1)
    fixRows.push([original,updated])
  }
  let changed=0
  each(fixed,(x,y,c)=>{
    if(c!==get(old,x,y)){
      assert(x>=w && y<=10 && c===get(actor,x%w,y))
      changed++
    }
  })
  assert.equal(changed,size==='phone'?3:5)
  const n='idle-fix/mimiku-idle-'+size
  save(n,fixed)
  assert(frame(read(file(n)),0).data.equals(frame(old,0).data))
  const complete=asset('motion/mimiku-adventure-complete-'+size)
  const cw=complete.width/6,ch=complete.height
  assert(crop(complete,0,2,cw,ch-2).data.equals(crop(complete,cw,0,cw,ch-2).data))
  const previous=state=>read(file('../2026-12-24-mimiku-buddy/mimiku-'+state+'-'+size))
  comparison.push([actor,frame(fixed,2),crop(complete,0,0,cw,ch),
    asset('mimiku/state-concerned-'+size),previous('held'),previous('sleep')])
}
assert.equal(diff.length,9)
write('idle-fix/diff.csv',diff.join('\n')+'\n')
board('idle-fix/idle-fix',fixRows,6,130,137)
board('compare',comparison,4,130,137)
console.log(diff.join('\n'))
// The stop-1 shots already contain the phone actor. Restore the obscured
// card from matching, unobstructed portions of the other supplied sizes.
const shot=s=>read('.tmp/buddy/shots-stop1/personal-'+s)
const wide=shot('1280x800'),medium=shot('360x800')
const context=make(780,844+568)
context.data.fill(Buffer.from([240,232,218,255]))
for(const [size,foot,offset] of [['390x844',759,0],['320x568',483,844]]){
  const scene=shot(size)
  if(offset){
    paste(scene,crop(medium,8,390,98,104),8,390)
    // Preserve the narrower previous-month button shadow.
    for(let y=383;y<390;y++)for(let x=8;x<105;x++)
      put(scene,x,y,get(scene,x<32?0:x<36?x:110,y))
  }else{
    for(let y=657;y<=763;y++)for(let x=8;x<105;x++){
      const c=x<32?get(scene,0,y):x<35?get(scene,x,651):get(wide,x+278,y-127)
      put(scene,x,y,c)
    }
  }
  for(const [i,sprite] of [base,phone].entries()){
    const panel=copy(scene)
    paste(panel,sprite,8,foot-extents(sprite)[3])
    paste(context,panel,390-scene.width+i*scene.width,offset)
  }
}
save('in-context',context)

assert.equal(base.width,64)
assert.equal(base.height,67)
assert.equal(new Set(views.map(a=>a.data.toString('hex'))).size,9)
assert(hop.data.subarray(0,66*256).equals(happy.data.subarray(256)))

const first=read(file('mimiku-small-base-v1'))
function iou(a,b){
  let union=0,shared=0
  each(a,(x,y,c)=>{
    const m=(c&255)>=128,n=(get(b,x,y)&255)>=128
    if(m||n)union++
    if(m&&n)shared++
  })
  return shared/union
}
const scores=[ref,large].map(a=>iou(base,a))
assert(scores.every(v=>v>=.92))
const regions={eyes:[[19,10,29,20],[41,7,49,15]],brows:[[17,5,23,9],[42,4,48,6]]}
function difference(a,boxes){
  let total=0,count=0
  for(const [l,t,r,b] of boxes)for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
    const target=rgb(get(ref,x,y))
    total+=Math.hypot(...rgb(get(a,x,y)).map((v,i)=>v-target[i]))
    count++
  }
  return (total/count).toFixed(2)
}
const values=[regions.eyes,regions.brows,[...regions.eyes,...regions.brows]].map(boxes=>[first,base].map(a=>difference(a,boxes)))
console.log('IoU 96/118',scores,'Mean RGB distance v1/v2 eyes, brows, combined',values)
function lineup(name,frames,h){
  const gap=12, widths=frames.map(a=>Math.round(h*a.width/a.height))
  const out=make(widths.reduce((s,w)=>s+w+gap,gap),h+2*gap)
  out.data.fill(Buffer.from([250,242,226,255]))
  let left=gap
  frames.forEach((a,i)=>{
    const scaled=make(widths[i],h)
    each(scaled,(x,y)=>put(scaled,x,y,get(a,Math.floor((x+.5)*a.width/scaled.width),Math.floor((y+.5)*a.height/h))))
    paste(out,scaled,left,gap)
    left+=gap+widths[i]
  })
  save(name,out)
}
lineup('compare-v2',[ref,first,base,phone],335)
lineup('phone-3x',[base,first],201)
const notes=`# Mimiku 手機小號 v2 64×67

## 審閱方式

- compare-v2.png 由左至右為 96 面積參考、v1、v2、原 96，最近鄰統一高度 335 px，按腳底排齊。
- phone-3x.png 左 v2、右 v1。各為 192×201。第一版根目錄的 10 張 PNG 已留存為 *-v1.png。

- compare.png 上方 1×、下方 4×。各組從上到下為 64、96、118，從左到右為 idle、眨眼、開心第一格、擔心、被抓起、睡覺，腳底排齊。
- look.png 上方 1×、下方 6×。每組中央正視，其餘八格按視線方向排列。
- in-context.png 原尺寸，上排 390×844、下排 320×568，各自左 64、右 96。角色左側 x=8，腳底 y=759 或 483，對齊按鈕下緣，不含投影。原截圖已含角色，所以用同組 360×800 的摘要及 1280×800 的明細補回遮住的區域，再各自疊圖。這是靜態合成。320 寬的小號仍局部遮住月份和金額左側，390 寬仍碰到明細圖示。
- idle-fix/idle-fix.png 上方 1×、下方 6×，左舊右新。每組依序為 phone 2、phone 3、desktop 2、desktop 3。原透明度合成時肉眼差異極小，精確值見 idle-fix/diff.csv。

## 原生畫法與取捨

- small-base 以 96 actor 的預乘 alpha 面積平均為底，118 另作核對。依原圖保留斜側板、弧頂、木腳、暗亮金邊與木紋，局部提高對比，再用 2:3:1 加權 RGB 配對 96 actor 色票（共 ${baseColors.size} 色）。手工修一格外緣、左拱板、鎖、心形與上 9 下 5 顆尖牙，沒有另畫舌頭。左斜眉與右彎眉各五格。眼白 9×9 與 7×7，圓角、一格眼框，下緣帶象牙色。頂部留兩列，腳底 y=66。
- idle 1 為基準圖。第 2 格依原版箱蓋動作將上蓋中央與眼睛上提 1 格，金幣和腳不動。第 3 格眼眶內填棕色，眼皮畫平線。三格都檢查前景四連通。
- happy 1 在眼白裡畫上拱笑眼。已驗證兩尺寸 adventure-complete 前兩格重疊區的 RGBA 完全相同，差別是整體上移 2 格。小號第 2 格上移 1 格，所以腳底是 y=65，還原位移後與前格一致。
- concerned 內眉挑起，右側兩滴汗用現有白色與牙色。held 擴大兩眼，眉毛上移，瞳孔縮為 1×1，兩條短線留出頂邊。
- sleep 沿用眨眼棕色眼皮，兩端翹起、中央比平線低一格。只動眼眶，與眨眼同樣保留基準眉毛。
- lookbase 僅移除兩組 2×2 瞳孔。eyes.json 只含 small，以畫面左右排序。左眼瞳孔右上角一格亮點，右眼無亮點。origin 是正視左上角，pupil.x、y 是偏右上位置。因眼白奇數寬、瞳孔偶數寬，正視取左上半格。range 依左、右、上、下分別為左眼 2、3、2、3 和右眼 1、2、1、2。offsets 九宮格逐列排列。九種視線均不同，原始位置重畫差異 0。

## 參考比對

以 alpha ≥128 作為前景，交集像素數除以聯集像素數。對 ref-area-from96.png 的 IoU 為 ${scores[0].toFixed(6)}，對 ref-area-from118.png 為 ${scores[1].toFixed(6)}，門檻均為 0.92。面積參考保留半透明像素。

色差為相對 96 面積參考的逐像素 8 位元 RGB 歐氏距離算術平均，未加權，不含 alpha，越低越近。兩版共用以下固定矩形，含邊界。合併值按像素數計，不代表主觀相似度。

| 區塊 | v1 | v2 |
| --- | ---: | ---: |
| 眼睛 (19,10)–(29,20)、(41,7)–(49,15) | ${values[0].join(' | ')} |
| 眉毛 (17,5)–(23,9)、(42,4)–(48,6) | ${values[1].join(' | ')} |
| 合併 | ${values[2].join(' | ')} |

## 遮罩

左上 (0,0)，含邊界，按單格列出允許區域。差異均以 small-base 為準。小號所有圖只含 alpha 0 或 255。

| 格 | 遮罩外框 | 內差異 | 外差異 | 腳底 y |
| --- | --- | ---: | ---: | ---: |
${report.join('\n')}

## 原尺寸 idle 修正

以四連通區分獨立點與箱蓋。phone 第 3 格 (10–12,8)、desktop 第 2 格 (16–17,10)、第 3 格 (12–14,10) 共 8 格由 #00000001 換成第 1 格同位置 #00000000。座標為每格內的 x、y，色碼為 RRGGBBAA。phone 第 2 格沒有獨立點，左上 (21–26,8) 的深色邊與上提的蓋子相連，保留。desktop 第 2 格 (25–32,10) 同理。兩份第 1 格完全未變。原尺寸來源含半透明邊緣，保留所有其他像素，二值 alpha 的限制僅適用於新繪小號。

## 重建

在 repo 根目錄以 PowerShell 執行，使用專案 web 已安裝的 pngjs。需要保留 mimiku-small-base-v1.png、上一輪 held、sleep 和 .tmp/buddy/shots-stop1 下四個 personal 截圖。腳本同時重建本說明與差異表。

    $env:NODE_PATH='web/node_modules'
    node docs/design/assets/reviews/2026-12-25-mimiku-buddy-small/build-small.cjs
`
write('notes.md',notes)
console.log('PASS dimensions, alpha, colors, masks, baseline, gaze, idle repairs and decoded PNG round trips')

