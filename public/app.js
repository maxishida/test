const book=document.getElementById('book');
const stage=document.getElementById('stage');
let rotY=-24,rotX=4,dragging=false,lastX=0,lastY=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function renderBook(){book.style.transform=`rotateY(${rotY}deg) rotateX(${rotX}deg)`}
function clampBook(){rotY=Math.max(-58,Math.min(28,rotY));rotX=Math.max(-10,Math.min(18,rotX));renderBook()}
if(!reduced){
  stage.addEventListener('pointermove',e=>{
    if(dragging){rotY+=(e.clientX-lastX)*.28;rotX-=(e.clientY-lastY)*.16;lastX=e.clientX;lastY=e.clientY;clampBook();return}
    if(e.pointerType==='mouse'){const r=stage.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;rotY=-24+x*34;rotX=4-y*16;clampBook()}
  });
  stage.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;dragging=true;lastX=e.clientX;lastY=e.clientY;stage.setPointerCapture(e.pointerId)});
  stage.addEventListener('pointerup',()=>dragging=false);
  stage.addEventListener('pointercancel',()=>dragging=false);
}
document.querySelectorAll('[data-turn]').forEach(b=>b.addEventListener('click',()=>{rotY+=Number(b.dataset.turn)*18;clampBook()}));
document.getElementById('book-reset').addEventListener('click',()=>{rotY=-24;rotX=4;renderBook()});
renderBook();
fetch('/api/config').then(r=>r.json()).then(c=>{if(c.priceLabel)document.getElementById('price').textContent=c.priceLabel;if(c.checkoutUrl){document.querySelectorAll('.buy-btn').forEach(b=>{b.disabled=false;b.textContent='Quero o guia';b.onclick=()=>location.href=c.checkoutUrl});document.querySelectorAll('.buy-note').forEach(n=>n.textContent='Você será levado ao checkout do provedor escolhido. Confira preço e condições antes de pagar.')}});
document.getElementById('login').addEventListener('submit',async e=>{e.preventDefault();const msg=document.getElementById('login-msg');msg.textContent='Conferindo…';
const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:new FormData(e.target).get('password')})});
if(r.ok){msg.textContent='Acesso liberado. Baixando…';location.href='/membros/ebook.pdf';}else{msg.textContent=(await r.json()).error||'Não foi possível entrar.';}});
