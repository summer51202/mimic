const fs=require('fs'),path=require('path'),{PNG}=require('pngjs'),{execFileSync}=require('child_process');
const dir=path.resolve('docs/design/assets/reviews/2026-12-25-avatar-walk');
const jobs=['warrior','mage','ranger','rogue','bard','alchemist','physician','cartographer'];
const read=n=>PNG.sync.read(fs.readFileSync(path.join(dir,n+'.png')));
const make=(w,h)=>new PNG({width:w,height:h});
function paste(a,b,x,y,z=1,flip=false){for(let j=0;j<b.height;j++)for(let i=0;i<b.width;i++)for(let v=0;v<z;v++)for(let u=0;u<z;u++){let s=4*(j*b.width+i),t=4*((y+j*z+v)*a.width+x+(flip?b.width-1-i:i)*z+u);b.data.copy(a.data,t,s,s+4);}}
function frame(a,i,w){let b=make(w,a.height);for(let y=0;y<a.height;y++)a.data.copy(b.data,y*w*4,(y*a.width+i*w)*4,(y*a.width+(i+1)*w)*4);return b;}
function save(n,a){fs.writeFileSync(path.join(dir,n+'.png'),PNG.sync.write(a));}
function gif(pattern,name){execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','20/3','-i',path.join(dir,pattern+'-%d.png'),'-filter_complex','split[a][b];[a]palettegen[p];[b][p]paletteuse','-loop','0',path.join(dir,name+'.gif')]);}
for(const job of jobs.slice(1)){
 if(!fs.existsSync(path.join(dir,job+'-walk-down-desktop.png')))continue;
 let preview=make(3712,1920);
 for(let k=0;k<4;k++)for(let i=0;i<4;i++){
 let name=['down','up','side','side'][k];
 for(const [size,w,h,offset] of [['desktop',128,160,0],['phone',104,128,2048]]){
 let a=frame(read(job+'-walk-'+name+'-'+size),i,w);
 paste(preview,a,offset+i*w,k*480,1,k===3);
 paste(preview,a,offset+4*w+i*w*3,k*480,3,k===3);
 }}
 save(job+'-walk-preview',preview);
 for(let i=0;i<4;i++){let a=make(1536,480);for(let k=0;k<4;k++)paste(a,frame(read(job+'-walk-'+['down','up','side','side'][k]+'-desktop'),i,128),k*384,0,3,k===3);save('encode',a);fs.renameSync(path.join(dir,'encode.png'),path.join(dir,'encode-'+i+'.png'));}
 gif('encode',job+'-walk');for(let i=0;i<4;i++)fs.unlinkSync(path.join(dir,'encode-'+i+'.png'));
}
if(jobs.every(j=>fs.existsSync(path.join(dir,j+'-walk-up-desktop.png')))){
let board=make(2048,640);
for(let j=0;j<8;j++)for(let k=0;k<2;k++)paste(board,frame(read(jobs[j]+'-walk-'+['down','up'][k]+'-desktop'),0,128),j*256,k*320,2);
save('all-front-back',board);
for(let n=0;n<32;n++){let a=make(2048,320),k=Math.floor(n/8);for(let j=0;j<8;j++)paste(a,frame(read(jobs[j]+'-walk-'+['down','up','side','side'][k]+'-desktop'),n%4,128),j*256,0,2,k===3);save('all-encode-'+n,a);}
gif('all-encode','all-walk');for(let n=0;n<32;n++)fs.unlinkSync(path.join(dir,'all-encode-'+n+'.png'));
}
