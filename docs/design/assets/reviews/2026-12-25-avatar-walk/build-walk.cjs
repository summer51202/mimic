const {execFileSync}=require('node:child_process');
const path=require('node:path');
execFileSync(process.execPath,[path.join(__dirname,'build-seven.cjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(__dirname,'build-previews.cjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(__dirname,'check-seven.cjs')],{stdio:'inherit'});
