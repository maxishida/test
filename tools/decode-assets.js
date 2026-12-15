const fs=require('fs'),path=require('path');
const src=path.join(__dirname,'..','assets-b64'),out=path.join(__dirname,'..','public','assets');
fs.mkdirSync(out,{recursive:true});
for(const f of fs.readdirSync(src)){if(f.endsWith('.b64'))fs.writeFileSync(path.join(out,f.slice(0,-4)),Buffer.from(fs.readFileSync(path.join(src,f),'utf8'),'base64'));}
console.log('assets decoded');
