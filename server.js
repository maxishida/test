const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const ROOT=__dirname,PUB=path.join(ROOT,'public'),PDF=path.join(ROOT,'private/leonida-sem-fake-ebook.pdf');
const PORT=process.env.PORT||3000,SECRET=process.env.SESSION_SECRET||'',HASH=process.env.ACCESS_PASSWORD_HASH||'',CHECKOUT=process.env.CHECKOUT_URL||'',PRICE=process.env.PRICE_LABEL||'';
const types={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.svg':'image/svg+xml'};
const attempts=new Map();
const sign=v=>crypto.createHmac('sha256',SECRET).update(v).digest('hex');
function session(req){const c=(req.headers.cookie||'').match(/session=([^;]+)/);if(!c||!SECRET)return false;const[v,s]=decodeURIComponent(c[1]).split('.');return v&&s&&crypto.timingSafeEqual(Buffer.from(s),Buffer.from(sign(v)))&&Date.now()<+v;}
function verify(pw){const[salt,hash]=HASH.split(':');if(!salt||!hash)return false;const got=crypto.scryptSync(pw,salt,64);return crypto.timingSafeEqual(got,Buffer.from(hash,'hex'));}
function json(res,code,obj){res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));}
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://x');
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
 if(url.pathname==='/api/config')return json(res,200,{checkoutUrl:CHECKOUT||null,priceLabel:PRICE||null,authConfigured:Boolean(HASH&&SECRET)});
 if(url.pathname==='/api/login'&&req.method==='POST'){
   const ip=req.socket.remoteAddress||'x',now=Date.now(),a=(attempts.get(ip)||[]).filter(t=>now-t<900000);
   if(a.length>=8)return json(res,429,{error:'Muitas tentativas. Tente mais tarde.'});
   let body='';req.on('data',c=>{body+=c;if(body.length>4096)req.destroy();});req.on('end',()=>{
     let pw='';try{pw=JSON.parse(body).password||''}catch{}
     if(!HASH||!SECRET)return json(res,503,{error:'Área de membros ainda não configurada.'});
     if(!verify(pw)){a.push(now);attempts.set(ip,a);return json(res,401,{error:'Senha incorreta.'});}
     const exp=String(Date.now()+7*864e5),val=exp+'.'+sign(exp);
     res.writeHead(200,{'Content-Type':'application/json','Set-Cookie':`session=${encodeURIComponent(val)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${process.env.NODE_ENV==='production'?'; Secure':''}`});
     res.end(JSON.stringify({ok:true}));
   });return;
 }
 if(url.pathname==='/api/logout'){res.writeHead(200,{'Set-Cookie':'session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'});return res.end('{}');}
 if(url.pathname==='/membros/ebook.pdf'){
   if(!session(req))return json(res,401,{error:'Acesso protegido.'});
   res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="leonida-sem-fake-ebook.pdf"','Cache-Control':'private,no-store'});
   return fs.createReadStream(PDF).pipe(res);
 }
 let file=url.pathname==='/'?'index.html':url.pathname.slice(1);
 const full=path.normalize(path.join(PUB,file));
 if(!full.startsWith(PUB)||!fs.existsSync(full)||fs.statSync(full).isDirectory()){res.writeHead(404);return res.end('Não encontrado');}
 res.writeHead(200,{'Content-Type':types[path.extname(full)]||'application/octet-stream','Cache-Control':file==='index.html'?'no-cache':'public,max-age=86400'});
 fs.createReadStream(full).pipe(res);
});
server.listen(PORT,()=>console.log('listening',PORT));
