const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const directory=path.resolve('docs/design/assets/reviews/2026-12-25-avatar-walk');
const jobs=['mage','ranger','rogue','bard','alchemist','physician','cartographer'];
let original=fs.readFileSync(path.join(directory,'sources/build-warrior.cjs'),'utf8');
for(const job of jobs){
 if(!fs.existsSync(path.join(directory,'sources',job+'-turnaround.png')))continue;
 let code=original.slice(0,original.indexOf('function flip(a)'));
 code=code.replaceAll('warrior',job);
 code=code.replace('const xs=[0,370,700,1050,1448],ys=[0,333,674,1086];','const xs=Array.from({length:5},(_,i)=>Math.round(i*src.width/4)),ys=Array.from({length:4},(_,i)=>Math.round(i*src.height/3));');
 code=code.replace('const src=read(', 'let src=read(');
 code=code.replace("const directions=", "if(jobPlaceholder){} const directions=".replace('if(jobPlaceholder){}',job==='physician'?`const seen=new Set(),queue=[];for(let y=0;y<src.height;y++)for(let x=0;x<src.width;x++)if(x%362<3||y%362<3||x===src.width-1||y===src.height-1)queue.push([x,y]);while(queue.length){const [x,y]=queue.pop(),key=y*src.width+x;if(x<0||y<0||x>=src.width||y>=src.height||seen.has(key))continue;seen.add(key);const c=get(src,x,y),r=c>>>24,g=c>>>16&255,b=c>>>8&255;if(r<210||g<210||b<210)continue;put(src,x,y,0);queue.push([x+1,y],[x-1,y],[x,y+1],[x,y-1]);}`:''));
 code=code.replace('return out;', 'const bottom=bounds(out)[3]; if(bottom<ground){const aligned=make(w,h);paste(aligned,out,0,ground-bottom);return aligned;} return out;');
 code=code.replace("rows[k].forEach((a,i)=>{assert.equal", "rows[k].forEach((a,i)=>{const bottom=bounds(a)[3];if(bottom<ground){const aligned=make(w,h);paste(aligned,a,0,ground-bottom);a=aligned;rows[k][i]=a;}assert.equal");
 code=code.replace('fixHair(a,directions[k],i)','void 0');
 code=code.replace(/const rear=rows\[1\]\[2\],[\s\S]*?\/\/ Align each pose/,'// Align each pose');
 code=code.replace(/    if\(k\)\{\s*const original=read[\s\S]*?    save\('warrior-walk-'/,'    save(\'warrior-walk-\'');
 code=code.replace(/    if\(k\)\{\s*const original=read[\s\S]*?    save\('/,"    save('");
 code=code.replace(/      const originalStand=read[\s\S]*?      save\('/,"      save('");
 code=code.replace(/      if\(k===1\)\{[\s\S]*?      assert.equal/,'      assert.equal');
 vm.runInNewContext(code,{require,console,__dirname:directory,Buffer});
}



