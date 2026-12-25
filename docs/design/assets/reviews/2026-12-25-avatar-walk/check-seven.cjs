const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{PNG}=require('pngjs');
const d=__dirname,jobs=['mage','ranger','rogue','bard','alchemist','physician','cartographer'];
for(const job of jobs)for(const [size,w,h,g] of [['desktop',128,160,156],['phone',104,128,125]]){
 const idle=PNG.sync.read(fs.readFileSync('web/public/pixel-ui/v1/motion/avatar-'+job+'-'+size+'.png')),colors=new Set();
 for(let i=0;i<idle.data.length;i+=4)if(idle.data[i+3])colors.add(idle.data.readUInt32BE(i));
 for(const kind of ['walk-down','walk-up','walk-side','stand-up','stand-side']){
 const a=PNG.sync.read(fs.readFileSync(path.join(d,job+'-'+kind+'-'+size+'.png'))),count=kind.startsWith('walk')?4:1;
 assert.equal(a.width,w*count);assert.equal(a.height,h);
 for(let n=0;n<count;n++){let bottom=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=4*(y*a.width+n*w+x),alpha=a.data[i+3];assert(alpha===0||alpha===255);if(alpha){bottom=y;assert(colors.has(a.data.readUInt32BE(i)));}}assert.equal(bottom,g);}
 }
}
console.log('70 sheets passed dimensions, binary alpha, source palette and every-frame ground checks.');
