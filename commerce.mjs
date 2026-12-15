import http from 'node:http'
import {readFile,readdir} from 'node:fs/promises'
import {createHash,randomBytes,randomUUID} from 'node:crypto'
const env=process.env, files=new Set(await readdir('dist')), types={html:'text/html; charset=utf-8',js:'text/javascript',mjs:'text/javascript',css:'text/css',woff:'font/woff',webp:'image/webp',avif:'image/avif',mp3:'audio/mpeg'}
const sha=v=>createHash('sha256').update(v).digest('hex'),base=env.RENDER_EXTERNAL_URL||env.SITE_URL
const books={},checks={
EN:'abc22b9b06cf6e6845d0f8d7e47c8c68b23cfacb46ccf80c6af0f0ee85e57aa3',
ES:'f3d4368236d65970f918709cbba8ecb02917e7c278cc0de6b12a3c4af35475ff',
JA:'22a5c31125d259c0c092bdcaeaf69bc55d55bf5ad450bbe12bf9c2dd3db3156d',
PT:'d12dee0bd169149035375b8aeca6a40451d2230cd0ef65e2e07246e8a7468785',
}
let db,stripe,ready=false
async function setup(){
 if(!env.DATABASE_URL)return
 const {Pool}=await import('pg')
 const pool=new Pool({connectionString:env.DATABASE_URL,connectionTimeoutMillis:4500,max:4})
 pool.on('error',()=>console.error('Database unavailable'))
 await pool.query(`CREATE TABLE IF NOT EXISTS leonida_orders (
 id uuid primary key, pass_hash text unique not null, checkout text unique, intent text unique,
 state text not null default 'pending', created_at timestamptz default now());
 CREATE TABLE IF NOT EXISTS leonida_sessions (token text primary key, owner_id uuid references leonida_orders(id), expires timestamptz not null);
 CREATE TABLE IF NOT EXISTS leonida_revocations (intent text primary key)`)
 db=pool
 for(const l of Object.keys(checks)){
  const url=env['BOOK_URL_'+l]
  if(!url?.startsWith('https://'))return
  const r=await fetch(url,{signal:AbortSignal.timeout(20000)})
  const b=Buffer.from(await r.arrayBuffer())
  if(!r.ok||sha(b)!==checks[l])return
  books[l]=b
 }
 if(!/^[rs]k_live_/.test(env.STRIPE_SECRET_KEY)||!env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_')||!base?.startsWith('https://'))return
 const Stripe=(await import('stripe')).default
 stripe=new Stripe(env.STRIPE_SECRET_KEY)
 const price=await stripe.prices.retrieve(env.STRIPE_PRICE_ID)
 ready=env.SALES_ENABLED==='yes'&&['yes','no'].includes(env.STRIPE_TAX)&&price.livemode&&price.active&&price.currency==='usd'&&price.type==='one_time'&&price.unit_amount===1500&&(await stripe.accounts.retrieve()).charges_enabled
}
setup().catch(()=>console.error('Commerce configuration incomplete'))
const hits=new Map()
setInterval(()=>{hits.clear();db?.query('delete from leonida_sessions where expires < now()').catch(()=>{})},60000).unref()
http.createServer(async(req,res)=>{
 const finish=(status,data='',type='text/plain',headers={})=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; base-uri 'none'",...headers});res.end(data)}
 const json=data=>finish(200,JSON.stringify(data),'application/json')
 try{
 const u=new URL(req.url,'http://localhost'),path=u.pathname,post=req.method==='POST'
 if(!post&&!['GET','HEAD'].includes(req.method))return finish(405)
 const name=path==='/'||path==='/checkout'?'index.html':path.slice(1)
 if(!post&&files.has(name)&&types[name.split('.').pop()])return finish(200,await readFile('dist/'+name),types[name.split('.').pop()],name.endsWith('html')?{}:{'Cache-Control':'public,max-age=3600'})
 if(path==='/api/config')return json({checkout:ready,usd:15,languages:Object.keys(checks)})
 const cookie='__Host-leonida=',token=sha(req.headers.cookie?.match(/(?:^|; )__Host-leonida=([a-f0-9]{64})/)?.[1]||'')
 const session=async()=>!!(db&&(await db.query("SELECT 1 FROM leonida_sessions s JOIN leonida_orders o ON s.owner_id=o.id WHERE s.token=$1 AND s.expires>now() AND o.state='paid' AND NOT EXISTS(SELECT 1 FROM leonida_revocations r WHERE r.intent=o.intent)",[token])).rowCount)
 if(!post){
  if(path==='/estado')return json({ok:await session(),ready})
  if(path!=='/livro')return finish(404)
  if(!await session())return finish(401)
  const lang=(u.searchParams.get('lang')||'pt').toUpperCase()
  if(!Object.hasOwn(books,lang))return finish(503)
  return finish(200,books[lang],'application/pdf',{'Content-Disposition':'attachment; filename="Leonida-'+lang+'.pdf"'})
 }
 const hook=path==='/stripe/webhook'
 if(!hook){
  if(!base||req.headers.origin!==base)return finish(403)
  const ip=req.headers['x-forwarded-for']?.split(',').at(-1).trim()||req.socket.remoteAddress
  hits.set(ip,1+(hits.get(ip)||0));if(hits.get(ip)>20)return finish(429)
 }
 const chunks=[];let size=0
 for await(const c of req){if((size+=c.length)>(hook?512000:1024))return finish(413);chunks.push(c)}
 const raw=Buffer.concat(chunks)
 if(hook){
  if(!stripe)return finish(503)
  let ev
  try{ev=stripe.webhooks.constructEvent(raw,req.headers['stripe-signature'],env.STRIPE_WEBHOOK_SECRET)}catch{return finish(400)}
  if(!ev.livemode)return finish(400)
  const s=ev.data.object
  if(['charge.refunded','charge.dispute.created'].includes(ev.type)&&s.payment_intent)await db.query('INSERT INTO leonida_revocations VALUES($1) ON CONFLICT DO NOTHING',[s.payment_intent])
  if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(ev.type)&&s.mode==='payment'&&s.payment_status==='paid'&&s.amount_subtotal===1500&&s.currency==='usd'&&s.payment_intent&&s.metadata?.book==='leonida'){
   const items=await stripe.checkout.sessions.listLineItems(s.id)
   if(items.data.length===1&&items.data[0].price.id===env.STRIPE_PRICE_ID&&items.data[0].quantity===1)
    await db.query("UPDATE leonida_orders SET state='paid',intent=$1 WHERE checkout=$2 AND id=$3 AND state='pending'",[s.payment_intent,s.id,s.client_reference_id])
  }
  return finish(200)
 }
 if(path==='/sair'){if(db)await db.query('DELETE FROM leonida_sessions WHERE token=$1',[token]);return finish(204,'','text/plain',{'Set-Cookie':cookie+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'})}
 if(!db||path==='/checkout'&&!ready)return finish(503)
 if(req.headers['content-type']!=='application/json')return finish(415)
 let body
 try{body=JSON.parse(raw)}catch{return finish(400)}
 const pass=String(body.senha||'')
 if(!/^[a-f0-9]{40}$/.test(pass))return finish(401)
 if(path==='/entrar'){
  const secret=randomBytes(32).toString('hex')
  const r=await db.query("INSERT INTO leonida_sessions SELECT $1,id,now()+interval '12 hours' FROM leonida_orders o WHERE pass_hash=$2 AND state='paid' AND NOT EXISTS(SELECT 1 FROM leonida_revocations r WHERE r.intent=o.intent)",[sha(secret),sha(pass)])
  if(!r.rowCount)return finish(401)
  return finish(204,'','text/plain',{'Set-Cookie':cookie+secret+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200'})
 }
 if(path!=='/checkout')return finish(404)
 const id=randomUUID()
 await db.query('INSERT INTO leonida_orders(id,pass_hash) VALUES($1,$2)',[id,sha(pass)])
 const sessionData=await stripe.checkout.sessions.create({mode:'payment',client_reference_id:id,metadata:{book:'leonida'},line_items:[{price:env.STRIPE_PRICE_ID,quantity:1}],automatic_tax:{enabled:env.STRIPE_TAX==='yes'},success_url:base+'/?reader=1',cancel_url:base+'/checkout'},{idempotencyKey:id})
 await db.query('UPDATE leonida_orders SET checkout=$1 WHERE id=$2',[sessionData.id,id])
 return json({url:sessionData.url})
 }catch{finish(503)}
}).listen(env.PORT||3000,'0.0.0.0')
