const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const root = path.resolve(__dirname, '../../../../..')
const { PNG } = require(path.join(root, 'web/node_modules/pngjs'))
const file = name => path.join(__dirname, name)
const read = name => PNG.sync.read(fs.readFileSync(name))
const asset = name => read(path.join(root, 'web/public/pixel-ui/v1', name+'.png'))
function writeChanged(name,bytes){
  if(!fs.existsSync(file(name)) || !fs.readFileSync(file(name)).equals(bytes))
    fs.writeFileSync(file(name),bytes)
}
const save = (name,a) => writeChanged(name,PNG.sync.write(a))
const copy = a => ({width:a.width,height:a.height,data:Buffer.from(a.data)})
const get = (a,x,y) => a.data.readUInt32BE(4*(y*a.width+x))
const set = (a,x,y,c) => a.data.writeUInt32BE(c,4*(y*a.width+x))
const rgb = c => [c>>>24,c>>>16&255,c>>>8&255]
const hex = c => '#'+c.toString(16).padStart(8,'0').slice(0,6)
const color = s => parseInt(s.slice(1)+'ff',16)
function each(a,fn){
  for(let y=0;y<a.height;y++) for(let x=0;x<a.width;x++) fn(x,y,get(a,x,y))
}
function bounds(points){
  const xs=points.map(p=>p[0]), ys=points.map(p=>p[1])
  return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]
}
function alignment(a){
  const points=[]
  each(a,(x,y,c)=>{if(c&255) points.push([x,y])})
  const [l,,r,b]=bounds(points)
  return [(l+r)/2,b]
}
function nearest(palette,[r,g,b]){
  let best, min=Infinity
  for(const c of palette){
    const [R,G,B]=rgb(c)
    const d=2*(R-r)**2+3*(G-g)**2+(B-b)**2
    if(d<min){min=d;best=c}
  }
  return best
}

// Pupil silhouettes, then native eye and eyebrow anchors.
const layouts={
  desktop:[
    [48,25,['.####','#####','#####','#####','.####'],[2,1],46,28,40,13],
    [86,18,['####','####','####','####'],[2,0],84,20,83,8]
  ],
  phone:[
    [39,20,['.##.','####','####','.###','.##.'],[2,1],37,23,32,11],
    [70,15,['###.','####','###.'],null,68,16,67,7]
  ]
}
function measure(base,blank,[x,y,shape,shine,cx,cy],mask){
  const width=shape[0].length,height=shape.length
  const pixels=shape.map((row,j)=>Array.from(row,(v,i)=>{
    if(v==='.') return null
    mask.push([x+i,y+j])
    set(blank,x+i,y+j,0xffffffff)
    return hex(get(base,x+i,y+j))
  }))
  // Connected white and cream shading, excluding the dark socket.
  const white=new Set(), queue=[[cx,cy]]
  for(const [u,v] of queue){
    if(white.has(u+','+v)) continue
    const c=get(blank,u,v)
    if(!(c&255)||Math.min(...rgb(c))<120) continue
    white.add(u+','+v)
    queue.push([u+1,v],[u-1,v],[u,v+1],[u,v-1])
  }
  const boundsPx=bounds([...white].map(k=>k.split(',').map(Number)))
  const [l,t,r,b]=boundsPx
  const center=[(l+r)/2,(t+b)/2]
  const origin=[Math.round(center[0]-(width-1)/2),Math.round(center[1]-(height-1)/2)]
  const fits=(dx,dy)=>pixels.every((row,j)=>row.every((p,i)=>!p||
    [-1,0,1].every(u=>[-1,0,1].every(v=>white.has((origin[0]+dx+i+u)+','+(origin[1]+dy+j+v))))))
  assert(fits(0,0))
  function limit(dx,dy){
    let n=0
    while(fits(dx*(n+1),dy*(n+1))) n++
    return n
  }
  const range={left:limit(-1,0),right:limit(1,0),up:limit(0,-1),down:limit(0,1)}
  const offsets=[]
  for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++){
    const n=i||j?limit(i,j):0
    if(i||j) assert(n>0)
    offsets.push([n*i,n*j])
  }
  return {bounds:boundsPx,center,origin,range,offsets,
    pupil:{x,y,width,height,color:pixels[Math.floor(height/2)][Math.floor(width/2)],pixels},
    highlight:shine?{x:x+shine[0],y:y+shine[1],color:pixels[shine[1]][shine[0]]}:null}
}
function gaze(blank,eyes,index){
  const out=copy(blank)
  for(const {origin,pupil,offsets} of eyes){
    const [x,y]=index===undefined?[pupil.x,pupil.y]:origin.map((v,i)=>v+offsets[index][i])
    pupil.pixels.forEach((row,j)=>row.forEach((p,i)=>{
      if(p) set(out,x+i,y+j,color(p))
    }))
  }
  return out
}
const report=[], data={}, sheets=[]
function verify(name,out,base,mask,palette){
  save(name,out)
  const a=read(file(name))
  assert.deepEqual([a.width,a.height],[base.width,base.height])
  const allowed=new Set(mask.map(([x,y])=>y*a.width+x))
  let changes=0
  each(a,(x,y,c)=>{
    assert([0,255].includes(c&255))
    if(allowed.has(y*a.width+x)) assert(!(c&255)||palette.has(c))
    if(c!==get(base,x,y)){
      assert(allowed.has(y*a.width+x),name+' outside '+[x,y])
      changes++
    }
  })
  assert.deepEqual(alignment(a),alignment(base))
  const bottom=-(a.height-alignment(base)[1])*a.width*4
  assert(a.data.subarray(bottom).equals(base.data.subarray(bottom)))
  const [l,t,r,b]=bounds(mask)
  assert(t>0 && changes>0)
  report.push('| '+name+' | ('+l+', '+t+')–('+r+', '+b+') | '+changes+' | 0 |')
  return a
}
for(const size of Object.keys(layouts)){
  const desktop=size==='desktop'
  const base=asset('scenes/home/actors/mimiku-'+size)
  const idle=asset('motion/mimiku-idle-'+size)
  const blink=copy(base)
  const palette=new Set()
  assert.deepEqual([base.width,base.height],desktop?[118,123]:[96,100])
  each(base,(x,y,c)=>{
    if(c&255) palette.add(c)
    assert.equal(get(idle,x,y),c)
    set(blink,x,y,get(idle,x+2*base.width,y))
  })
  const blank=copy(base), mask=[]
  const eyes=layouts[size].map(spec=>measure(base,blank,spec,mask))
  const dot=desktop?3:2
  data[size]={eyes,heldPupil:{width:dot,height:dot}}
  const check=(state,a,m)=>verify('mimiku-'+state+'-'+size+'.png',a,base,m,palette)
  const look=check('lookbase',blank,mask)
  const variants=[]
  {
    const source=read(file('sources/held-source.png'))
    const sample=(x,y)=>nearest(palette,rgb(get(source,x,y)))
    const ink=sample(517,245)
    const wood=sample(439,155)
    const lid=nearest(palette,[181,108,47])
    const light=sample(500,315)
    const cream=nearest(palette,[218,204,162])
    const out=copy(base), region=[]
    function paint(x,y,c){
      region.push([x,y])
      set(out,x,y,c)
    }
    layouts[size].forEach((spec,k)=>{
      const [,,,,cx,cy,bx,by]=spec
      const rx=(desktop?10:8)-k, ry=(desktop?9:7)-k
      const top=cy-ry-(desktop?2:1)
      const bottom=cy+ry-1
      // Rejoin the lid along its sloping silhouette under the old brow.
      const span=desktop?9:7
      for(let i=-span;i<=span;i++){
        const edge=by-(desktop?4:3)+Math.round((k?1:-1)*i*.22)
        for(let y=Math.max(1,by-6);y<by+(k?4:6);y++){
          const x=bx+i
          if(k && i>span-3 && y<by) continue
          if(y<edge && !(get(base,x,y)&255)) continue
          if(y<edge && i>-span+1 && i<span-1){paint(x,y,0);continue}
          paint(x,y,y<=edge?ink:lid)
        }
      }
      const mid=(top+bottom)/2
      for(let y=top;y<=bottom;y++) for(let i=-rx;i<=rx;i++){
        const d=Math.hypot(i/(rx+.35),(y-mid)/((bottom-top+1)/2))
        if(d>1) continue
        const c=d>.86?ink:y>=bottom-2 && d>.62?cream:light
        paint(cx+i,y,c)
      }
      for(let i=0;i<dot;i++) for(let j=0;j<dot;j++)
        paint(cx+i-1,top+3+j,ink)
      const w=span-2
      for(let i=-w;i<=w;i++){
        const y=Math.max(1,top-10)+Math.round(3*(i/w)**2)
        const h=Math.abs(i)===w?1:desktop?4:3
        for(let j=0;j<h;j++) paint(bx+i,y+j,j===0||j===h-1?ink:wood)
      }
    })
    for(const dir of [-1,0,1]){
      for(let j=0;j<(desktop?4:3);j++){
        const x=(desktop?55:44)+dir*((desktop?9:7)-Math.round(j*.7))
        const y=1+j+Math.abs(dir)
        paint(x,y,ink)
        paint(x+1,y,ink)
      }
    }
    variants.push(check('held',out,region))
  }
  // Frame 3 moves the whole lid. Use only the two connected eye interiors
  // measured on idle and the new stroke along each lower rim.
  const sleep=copy(base), socketsMask=[]
  const lines=desktop?[[46,32],[84,25]]:[[37,25],[68,20]]
  eyes.forEach(({bounds:[l,top,r,b]},k)=>{
    const [cx,blinkLine]=lines[k]
    const center=Math.floor((top+blinkLine)/2)
    const ink=nearest(palette,rgb(get(blink,cx,blinkLine)))
    const radius=desktop?6:5
    for(let y=top;y<=Math.max(b,blinkLine+1);y++){
      for(let x=l;x<=r;x++){
        const distance=Math.abs(x-cx)
        const low=blinkLine+1-Math.round((desktop?4:3)*(distance/radius)**2)
        const stroke=distance<=radius && (y===low || (y===low-1 && (desktop || distance<4)))
        if(!stroke && (y>b || Math.min(...rgb(get(look,x,y)))<120)) continue
        // Extend the upper eyelid over the old stroke with nearby brown.
        const sample=get(blink,x,y)
        const fill=rgb(sample)[0]>130?sample:get(blink,cx+Math.round((x-cx)/2),center)
        socketsMask.push([x,y])
        set(sleep,x,y,stroke?ink:nearest(palette,rgb(fill)))
      }
    }
    assert.equal(get(sleep,cx,blinkLine+1),ink)
  })
  variants.push(check('sleep',sleep,socketsMask))
  sheets.push({size,base,blink,look,variants})
}
writeChanged('eyes.json',Buffer.from(JSON.stringify(data,null,2)+'\n'))
const metadata=JSON.parse(fs.readFileSync(file('eyes.json')))
const comparison=[],compare=[],sequence=[],grid=[]
for(const {size,base,blink,look,variants:[held,sleep]} of sheets){
  const {eyes}=metadata[size]
  assert(gaze(look,eyes).data.equals(base.data))
  console.log(size,eyes.map(e=>[e.bounds,e.range]),'restored RGBA diff 0')
  const views=Array.from({length:9},(_,i)=>gaze(look,eyes,i))
  for(let i=0;i<9;i+=3) grid.push(views.slice(i,i+3))
  comparison.push([base,blink,sleep,read(file('mimiku-sleep-'+size+'-v1.png'))])
  compare.push([base,blink,held,sleep])
  sequence.push([base,views[0],held,asset('mimiku/state-concerned-'+size),base,sleep])
}
function sheet(name,rows,zoom){
  const width=rows[0].length*128*zoom,height=rows.length*132*(zoom+1)
  const a=new PNG({width,height})
  for(let i=0;i<a.data.length;i+=4) a.data.writeUInt32BE(0xf6eedfff,i)
  let top=0
  for(const scale of [1,zoom]) for(const row of rows){
    row.forEach((sprite,k)=>{
      const left=(width-row.length*128*scale)/2+(128*k+64-sprite.width/2)*scale
      const dy=top+(125-alignment(sprite)[1])*scale
      each(sprite,(x,y,c)=>{
        if(c&255) for(let i=0;i<scale;i++) for(let j=0;j<scale;j++)
          set(a,left+x*scale+i,dy+y*scale+j,c)
      })
    })
    top+=132*scale
  }
  save(name+'.png',a)
}
sheet('sleep-vs-blink',comparison,6)
sheet('compare',compare,4)
sheet('sequence',sequence,3)
sheet('look',grid,4)
console.log(report.join('\n'))
console.log('PASS: dimensions, binary alpha, palette, mask, horizontal center, baseline and bottom RGBA')

