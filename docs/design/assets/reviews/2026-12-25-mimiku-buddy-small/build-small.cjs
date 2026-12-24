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
function oval(c,x,y,w,h){
  for(let i=-w;i<=w;i++)for(let j=-h;j<=h;j++)
    if((i/(w+.35))**2+(j/(h+.35))**2<=1)px(x+i,y+j,c)
}
function rect(c,x,y,w,h){for(let j=0;j<h;j++)for(let i=0;i<w;i++)px(x+i,y+j,c)}
// Native 64-column drawing. Feet, carcass and recessed side panel.
for(const [x,y] of [[6,59],[16,62],[51,59]]){
  rect(dark,x,y,6,4);rect(brown,x+2,y,3,4);line(oak,x+4,y,x+4,y+2)
}
poly(ink,1,23,57,14,55,58,18,63,4,57,4,35)
poly(brown,4,37,17,43,17,61,5,56)
poly(ink,6,41,15,45,15,58,6,54)
poly(dark,7,43,14,46,14,56,7,53)
for(let y=45;y<=52;y+=3){line(brown,8,y,13,y+3);line(ink,9,y+1,11,y+2)}
poly(gold,18,43,55,39,55,58,18,62)
line(glint,18,43,18,61,54,57)
poly(ink,21,46,52,42,52,56,21,59)
poly(oak,22,47,51,43,51,55,22,58)
for(const [x,y,n] of [[23,50,9],[25,53,7],[22,56,10],[30,57,12],[39,55,10],[24,48,4]]){
  line(brown,x,y,x+n,y-1);line(light,x+1,y+1,x+n-2,y)
}
for(const [x,y] of [[19,45],[19,59],[53,57],[8,41],[13,57]]){
  px(x,y,dark);px(x,y-1,glint)
}
poly(ink,33,43,40,43,40,53,34,53)
rect(amber,35,45,4,7);line(gold,36,46,36,51,38,51)
// Mouth, gums and individually spaced teeth.
poly(pink,3,35,16,40,37,39,36,41,17,42)
poly(brown,3,34,18,41,37,40,36,42,17,43,4,37)
poly(pink,13,25,54,18,52,21,16,28)
for(const [x,y,h] of [[9,30,2],[13,27,3],[19,26,4],[24,26,4],[29,25,4],[35,24,5],[41,23,4],[46,22,3],[52,20,3],[11,36,-2],[16,38,-3],[21,40,-4],[26,40,-2],[31,39,-3]]){
  const d=Math.sign(h)
  for(let j=0;j<Math.abs(h);j++){
    px(x,y+j*d,ivory);px(x+1,y+j*d,j===0?shade:ivory)
    if(j<Math.abs(h)-1)px(x-1,y+j*d,shade)
  }
}
// Rounded lid, bands, keyhole, wood grain.
poly(oak,1,16,5,10,50,3,55,5,59,17,40,22,18,25,3,32)
poly(ink,1,15,4,11,8,10,12,12,17,25,3,33)
poly(brown,1,16,4,12,8,11,11,14,15,24,3,31)
poly(dark,3,17,6,13,9,14,13,23,4,29)
for(let i=0;i<3;i++)line(brown,4,19+i*4,8+i,16+i*3)
line(ink,4,27,12,22)
for(const p of [[14,12,20,11,24,10],[18,22,25,21],[24,8,29,8],[30,11,33,10],[38,8,46,6],[42,18,50,16],[52,8,53,10]])line(brown,...p)
for(const p of [[16,13,19,12],[26,9,29,9],[41,9,47,8],[28,21,32,20]])line(light,...p)
for(const [x,y,h] of [[8,10,15],[30,6,16],[49,3,14]]){
  for(const [c,w] of [[ink,5],[gold,3],[glint,1]]){
    for(let i=0;i<=w;i++)line(c,x+i,y,x+3+i,y+3,x+6+i,y+h)
  }
  px(x+5,y+5,brown);px(x+5,y+4,glint)
}
line(ink,16,26,36,24,59,18)
line(gold,15,25,36,23,58,17)
line(glint,16,24,36,22,58,16)
rect(ink,35,19,7,6);rect(gold,36,20,5,4);line(glint,36,20,39,20)
rect(ink,38,21,2,2);px(38,23,ink)
// Coin bevel and tongue beneath its left edge.
poly(wine,30,35,34,33,39,34,42,40,35,40,33,37)
line(red,31,35,34,34,37,35,36,39,34,37,34,35);line(pink,32,35,34,35)
oval(ink,49,38,14,13);oval(amber,49,38,13,12)
for(let x=39;x<=59;x+=3)line(dark,x,46,x,49-Math.round((x-49)**2/25))
oval(ink,49,36,14,12);oval(gold,49,36,13,11)
oval(glint,49,36,12,10);oval(amber,49,36,11,9);oval(gold,49,36,10,9)
line(glint,40,39,49,29);line(glint,42,41,52,31);line(glint,46,44,58,32)
poly(wine,42,33,44,31,47,31,49,33,52,30,55,30,57,32,57,35,51,42,43,37)
poly(red,43,34,45,32,47,32,49,34,53,31,55,31,56,33,56,35,51,40,44,36)
line(pink,44,34,45,33,46,33);px(54,32,ivory)
// One-pixel external contour, with a continuous four-connected edge.
line(ink,5,9,9,9);line(brown,5,10,7,10)
line(ink,60,16,60,18);line(ink,2,30,2,34);line(ink,3,33,3,34)
for(let x=18;x<=35;x++)px(x,43-Math.floor((x-18)/10),ink)
const body=copy(canvas)
each(body,(x,y,c)=>{
  if(c&&c!==ink)for(const [i,j] of [[1,0],[-1,0],[0,1],[0,-1]])
    if(!get(body,x+i,y+j)&&x+i>=0&&x+i<64&&y+j<67)px(x+i,y+j,ink)
})
const sockets=[[20,13,10,8],[43,10,8,6]]
function eye([x,y,w,h],fill,expand=0){
  for(let j=-1-expand;j<=h;j++)for(let i=-1-expand;i<=w+expand;i++){
    const d=Math.min(i+1+expand,w+expand-i)+Math.min(j+1+expand,h-j)
    if(d<2)continue
    px(x+i,y+j,d<4||i< -expand||i>=w+expand||j< -expand||j>=h?ink:fill)
  }
}
sockets.forEach(s=>eye(s,white))
const blank=copy(canvas)
const code=c=>'#'+c.toString(16).padStart(8,'0')
const eyes=sockets.map(([x,y,w,h],k)=>{
  const origin=[x+w/2-1,y+h/2-1]
  const pixels=[[ink,ink],[ink,ink]].map(row=>row.map(c=>code(c).slice(0,7)))
  function fits(dx,dy){
    for(let i=0;i<2;i++)for(let j=0;j<2;j++)
      for(const [u,v] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]])
        if(get(blank,origin[0]+dx+i+u,origin[1]+dy+j+v)!==white)return false
    return true
  }
  const offsets=[]
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    let n=0
    if(i||j){while(fits((n+1)*i,(n+1)*j))n++;assert(n>=1)}
    offsets.push([n*i,n*j])
  }
  return {bounds:[x,y,x+w-1,y+h-1],center:[x+(w-1)/2,y+(h-1)/2],origin,
    range:{left:-offsets[3][0],right:offsets[5][0],up:-offsets[1][1],down:offsets[7][1]},
    offsets,pupil:{x:origin[0]+2,y:origin[1],width:2,height:2,color:pixels[0][0],pixels},highlight:null}
})
const metadata={small:{eyes,heldPupil:{width:1,height:1}}}
write('eyes.json',JSON.stringify(metadata,null,2)+'\n')
function gaze(a,info,index){
  const result=copy(a)
  for(const {origin,pupil,offsets} of info.eyes){
    const [x,y]=index===undefined?[pupil.x,pupil.y]:origin.map((v,i)=>v+offsets[index][i])
    pupil.pixels.forEach((row,j)=>row.forEach((p,i)=>{
      assert.equal(get(a,x+i,y+j),white)
      put(result,x+i,y+j,parseInt(p.slice(1)+'ff',16))
    }))
  }
  return result
}
const base=copy(blank)
for(const {pupil:p} of eyes)for(let i=0;i<2;i++)for(let j=0;j<2;j++)put(base,p.x+i,p.y+j,ink)
function face(state){
  canvas=copy(base)
  sockets.forEach((s,k)=>{
    const [x,y,w,h]=s,c=x+w/2,b=y+h/2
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
      eye(s,white,1);px(c,b-2,ink)
      line(ink,x-1,y-3,c-2,y-5,x+w-2,y-4);line(brown,x,y-3,c-2,y-4,x+w-2,y-3)
    }else if(state==='concerned'){
      eye(s,white);rect(ink,c+(k?-2:0),b,2,2)
      const start=k?x:x+w-1,end=k?x+w-1:x
      line(ink,start,y-2,c,y+1,end,y+2)
      line(brown,start,y-3,c,y,end,y+1)
    }
  })
  if(state==='held'){line(ink,26,4,24,2);line(ink,30,3,31,1)}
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
const eyesMask=[[20,13,29,20],[43,10,50,15]]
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
check('held',held,[[18,8,31,21],[41,5,52,16],[24,1,31,4]])
check('concerned',concerned,[[20,10,29,20],[43,7,50,15],[59,6,63,14]])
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
const notes=`# Mimiku 手機小號 64×67

## 審閱方式

- compare.png 上方 1×、下方 4×。各組從上到下為 64、96、118，從左到右為 idle、眨眼、開心第一格、擔心、被抓起、睡覺，腳底排齊。
- look.png 上方 1×、下方 6×。每組中央正視，其餘八格按視線方向排列。
- in-context.png 原尺寸，上排 390×844、下排 320×568，各自左 64、右 96。角色左側 x=8，腳底 y=759 或 483，對齊按鈕下緣，不含投影。原截圖已含角色，所以用同組 360×800 的摘要及 1280×800 的明細補回遮住的區域，再各自疊圖。這是靜態合成。320 寬的小號仍局部遮住月份和金額左側，390 寬仍碰到明細圖示。
- idle-fix/idle-fix.png 上方 1×、下方 6×，左舊右新。每組依序為 phone 2、phone 3、desktop 2、desktop 3。原透明度合成時肉眼差異極小，精確值見 idle-fix/diff.csv。

## 原生畫法與取捨

- small-base 直接在 64×67 網格逐列畫箱體、金邊、鎖、牙齒、舌尖、腳與愛心金幣，未用 ImageGen 或全圖縮放。木紋減少為幾條斜向明暗線。愛心外框 (42,30)–(57,42)。輪廓用一格深色，箱蓋及嘴部暗色交會處連成一片。左右邊界 x=0、63，中心 31.5。頂部留兩列，腳底 y=66。共 ${baseColors.size} 個不透明色，依 2:3:1 加權平方距離取自 96 actor。
- idle 1 為基準圖。第 2 格依原版箱蓋動作將上蓋中央與眼睛上提 1 格，金幣和腳不動。第 3 格眼眶內填棕色，眼皮畫平線。三格都檢查前景四連通。
- happy 1 在眼白裡畫上拱笑眼。已驗證兩尺寸 adventure-complete 前兩格重疊區的 RGBA 完全相同，差別是整體上移 2 格。小號第 2 格上移 1 格，所以腳底是 y=65，還原位移後與前格一致。
- concerned 內眉挑起，右側兩滴汗用現有白色與牙色。held 擴大兩眼，眉毛上移，瞳孔縮為 1×1，兩條短線留出頂邊。
- sleep 沿用眨眼棕色眼皮，兩端翹起、中央比平線低一格。只動眼眶，不加眉毛或符號。
- lookbase 僅移除兩組 2×2 瞳孔。eyes.json 只含 small，以畫面左右排序。左眼白 10×8，右眼白 8×6。瞳孔無亮點。origin 是正視左上角，pupil.x、y 是原始偏右位置。range 左眼水平 ±3、垂直 ±2，右眼水平 ±2、垂直 ±1。offsets 按九宮格逐列計算，四邊留一格眼白。讀回 JSON 和 PNG 重畫原始瞳孔，RGBA 差異 0。

## 遮罩

左上 (0,0)，含邊界，按單格列出允許區域。差異均以 small-base 為準。小號所有圖只含 alpha 0 或 255。

| 格 | 遮罩外框 | 內差異 | 外差異 | 腳底 y |
| --- | --- | ---: | ---: | ---: |
${report.join('\n')}

## 原尺寸 idle 修正

以四連通區分獨立點與箱蓋。phone 第 3 格 (10–12,8)、desktop 第 2 格 (16–17,10)、第 3 格 (12–14,10) 共 8 格由 #00000001 換成第 1 格同位置 #00000000。座標為每格內的 x、y，色碼為 RRGGBBAA。phone 第 2 格沒有獨立點，左上 (21–26,8) 的深色邊與上提的蓋子相連，保留。desktop 第 2 格 (25–32,10) 同理。兩份第 1 格完全未變。原尺寸來源含半透明邊緣，保留所有其他像素，二值 alpha 的限制僅適用於新繪小號。

## 重建

在 repo 根目錄以 PowerShell 執行，使用專案 web 已安裝的 pngjs。需要上一輪 held、sleep 和 .tmp/buddy/shots-stop1 下四個 personal 截圖。腳本同時重建本說明與差異表。

    $env:NODE_PATH='web/node_modules'
    node docs/design/assets/reviews/2026-12-25-mimiku-buddy-small/build-small.cjs
`
write('notes.md',notes)
console.log('PASS dimensions, alpha, colors, masks, baseline, gaze, idle repairs and decoded PNG round trips')

