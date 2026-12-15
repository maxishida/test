let language='pt';function msg(i){return messages[language][i]}
const $=s=>document.querySelector(s),spin=$('.spin'),book=$('.book'),reduced=matchMedia('(prefers-reduced-motion: reduce)')
let angle=-26,x,base,moved=false
function turn(a,tilt=4){book.style.transform='rotateZ(6deg) rotateX('+tilt+'deg) rotateY('+a+'deg)'}
spin.onpointerdown=e=>{x=e.clientX;base=angle;moved=false;spin.setPointerCapture(e.pointerId);book.style.transition='none'}
spin.onpointermove=e=>{if(x!=null){let diff=e.clientX-x;if(Math.abs(diff)>4)moved=true;angle=base+diff*0.8;turn(angle)}else if(!reduced.matches&&e.pointerType==='mouse'){let r=spin.getBoundingClientRect();turn(angle+18*((e.clientX-r.left)/r.width-.5),10-14*(e.clientY-r.top)/r.height)}}
spin.onpointerleave=()=>{if(x==null)turn(angle)}
spin.onpointerup=spin.onpointercancel=()=>{x=null;book.style.transition='';turn(angle)}
spin.onclick=e=>{if(!moved||!e.detail)turn(angle+=180)}
spin.onkeydown=e=>{if(['ArrowRight','ArrowLeft','Home'].includes(e.key)){e.preventDefault();turn(angle=e.key==='Home'?-26:angle+(e.key==='ArrowRight'?30:-30))}}
const reader=$('#reader'),form=$('form'),err=$('[role=alert]'),large=$('#large')
function auth(ok){form.hidden=ok;$('#inside').hidden=!ok;form.reset();err.textContent=''}
$('.login').onclick=()=>{reader.showModal();if(!form.hidden)$('#pw').focus()}
form.onsubmit=async e=>{e.preventDefault();let b=form.querySelector('button');b.disabled=true;err.textContent=msg(0)
try{let r=await fetch('/entrar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({senha:$('#pw').value})});if(r.status===204)auth(true);else err.textContent=r.status===429?msg(1):r.status===401?msg(2):msg(3)}catch{err.textContent=msg(4)}finally{b.disabled=false}}
$('#exit').onclick=async()=>{try{let r=await fetch('/sair',{method:'POST'});if(!r.ok)throw Error();auth(false);reader.close()}catch{alert(msg(5))}}

fetch('/estado').then(r=>r.json()).then(o=>{auth(o.ok);available=o.ready;localOffer()}).catch(()=>{})
const tabs=[...document.querySelectorAll('[data-page]')],pic=$('#zoom img')
tabs.forEach(b=>b.onclick=()=>{tabs.forEach(t=>t.setAttribute('aria-pressed',t===b));preview(b);pic.alt=msg(7)+' '+b.dataset.page+' • '+b.textContent;if(!reduced.matches)pic.animate([{opacity:.35,transform:'rotateY(-22deg)'},{opacity:1,transform:'none'}],350)})

$('#zoom').onclick=()=>{large.querySelector('img').src=pic.src;large.showModal()}
document.body.insertAdjacentHTML('beforeend','<dialog id="flip" aria-label="Livro 3D"><button class="close" aria-label="Fechar">×</button><div id="sheet"></div><div class="controls"><button id="prev">Anterior</button><select aria-label="Página"></select><button id="next">Próxima</button></div></dialog>')
const flip=$('#flip'),sheet=$('#sheet'),sel=$('select')
for(let i=1;i<=54;i++)sel.add(new Option(i+' / 54',i))
let now=1,busy=false,start
async function go(n){
if(busy||n<1||n>54)return
busy=true;sel.disabled=true
let img=new Image();img.alt=msg(7)+' '+n
try{
const pdf=await import('/pdf.mjs')
pdf.GlobalWorkerOptions.workerSrc='/pdf.worker.mjs'
if(!window.openPdf)window.openPdf=await pdf.getDocument({url:'/livro?lang='+language,isEvalSupported:false}).promise
const page=await window.openPdf.getPage(n),v=page.getViewport({scale:1100/page.getViewport({scale:1}).width})
const canvas=document.createElement('canvas');canvas.width=v.width;canvas.height=v.height
await page.render({canvasContext:canvas.getContext('2d'),viewport:v}).promise
img.src=canvas.toDataURL()
await img.decode()
let old=sheet.firstChild;sheet.append(img)
if(old&&!reduced.matches){let forward=n>now,leaf=forward?old:img;leaf.style.zIndex=2;await leaf.animate([{transform:'rotateY(0)'},{transform:'rotateY(-95deg)',filter:'brightness(.48)'}],{duration:420,direction:forward?'normal':'reverse',easing:'ease-in-out'}).finished}
old?.remove();now=n;sel.value=n;$('#prev').disabled=n===1;$('#next').disabled=n===54
}catch{flip.close();auth(false);err.textContent=msg(6)}finally{busy=false;sel.disabled=false;if(!flip.open)sheet.replaceChildren()}}
$('#openBook').onclick=()=>{flip.showModal();go(now)}
flip.onclose=()=>{sheet.replaceChildren();window.openPdf?.destroy();window.openPdf=null}
sel.onchange=()=>go(+sel.value)
$('#prev').onclick=()=>go(now-1);$('#next').onclick=()=>go(now+1)
flip.onkeydown=e=>{if(e.target!==sel){if(e.key==='ArrowRight')go(now+1);if(e.key==='ArrowLeft')go(now-1)}}
sheet.ontouchstart=e=>start=e.touches[0].clientX
sheet.ontouchend=e=>{let delta=e.changedTouches[0].clientX-start;if(Math.abs(delta)>50)go(now-Math.sign(delta))}
document.querySelectorAll('dialog:not(#languages)').forEach(d=>{d.querySelector('.close').onclick=()=>d.close();d.onclick=e=>{if(e.target===d&&e.clientX<d.getBoundingClientRect().left||e.target===d&&e.clientX>d.getBoundingClientRect().right)d.close()}})
$('.sampleOpen').onclick=()=>$('#zoom').click()
function flakes(canvas){
 const ctx=canvas.getContext('2d'),water=canvas.parentElement.classList.contains('sea')
 let w,h,parts,id,last=0,visible=false
 function resize(){
 w=canvas.clientWidth;h=canvas.clientHeight
 const scale=Math.min(devicePixelRatio,1.6)
 canvas.width=w*scale;canvas.height=h*scale;ctx.scale(scale,scale)
 parts=Array.from({length:Math.min(104,Math.round(w/12)+15)},()=>({x:Math.random()*w,y:Math.random()*h,r:.55+Math.random()**3*(water?3:1.9),phase:Math.random()*6.28,c:water?'#9efaff':['#ff88c7','#ffcc75','#fff2df'][Math.floor(Math.random()*3)]}))
 }
 function frame(t){
 id=requestAnimationFrame(frame)
 if(t-last<32)return
 const dt=Math.min(60,t-last)/1000;last=t;ctx.clearRect(0,0,w,h)
 for(const p of parts){
 p.y-=dt*(8+8*p.r);p.x+=dt*(Math.sin(t*.001+p.phase)*7+(water?1:7))
 if(p.y<0){p.y=h;p.x=Math.random()*w}if(p.x>w)p.x=0
 ctx.globalAlpha=(.5+.32*Math.sin(p.phase+t*.0018))*(p.x<w*.46?.45:1)
 ctx.shadowBlur=p.r*3;ctx.shadowColor=ctx.fillStyle=ctx.strokeStyle=p.c
 ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2)
 if(water&&p.r>1.6){ctx.lineWidth=.75;ctx.stroke()}else ctx.fill()
 }}
 function run(){cancelAnimationFrame(id);ctx.clearRect(0,0,w,h);if(visible&&!reduced.matches&&!document.hidden)id=requestAnimationFrame(frame)}
 resize();new ResizeObserver(resize).observe(canvas)
 new IntersectionObserver(([a])=>{visible=a.isIntersecting;run()}).observe(canvas)
 reduced.addEventListener('change',run);document.addEventListener('visibilitychange',run)
}

flakes($('.sea canvas'))
const translations=`nav a|Secrets|Secretos|秘密
nav a|Preview|Muestra|試し読み
nav a|FAQ|Preguntas|よくある質問
.login span|Reader area|Mis lecturas|読者ページ
.copy .label|LEONIDA SEM FAKE · FAN GUIDE|LEONIDA SEM FAKE · GUÍA DE FANS|LEONIDA SEM FAKE ・ 非公式ガイド
h1|WHAT’S GTA VI<br>HIDING?|¿QUÉ ESCONDE<br>GTA VI?|GTA VIに<br>隠された秘密
.copy p|A supercar inside a shipping container. A letter hidden in a cave. Five labs on the ocean floor. Find out <strong>where to look and what to do when you get there.</strong>|Un superdeportivo en un contenedor. Una carta en una cueva. Cinco laboratorios bajo el mar. Descubre <strong>dónde buscar y qué hacer al llegar.</strong>|コンテナに眠るスーパーカー、洞窟に隠された手紙、海底の5つの研究所。<strong>探す場所から、現地ですることまで</strong>ガイドでチェック。
.actions .cta span|Reveal free clues|Ver pistas gratis|無料ヒントを見る
.under|Read a sample|Leer muestra|試し読み
.meta|54 pages • 3D book + PDF • 4 languages|54 páginas • Libro 3D y PDF • 4 idiomas|全54ページ ・ 3DブックとPDF ・ 4言語
.back span|From Ocean Beach to Key Lento. Rare cars, codes and GTA VI secrets in one guide.|De Ocean Beach a Key Lento. Coches raros, códigos y secretos de GTA VI en una sola guía.|オーシャンビーチからキー・レントまで。レア車、暗証番号、GTA VIの秘密を一冊に。
.show .hint span|Drag to rotate|Arrastra para girar|ドラッグで回転
.place .label|RARE CARS / PAGE 17|COCHES RAROS / PÁG. 17|レア車 ／ 17ページ
.place h2|WHICH<br><em>CONTAINER?</em>|¿EN QUÉ<br><em>CONTENEDOR?</em>|どのコンテナに<br><em>ある？</em>
.wrap > p|You made it to Vice City’s port to find the Black Widow Emerus. Now comes the hard part. Which of these doors is it behind?|Llegaste al puerto de Vice City en busca del Black Widow Emerus. Ahora viene lo difícil. ¿Detrás de qué puerta está?|ブラック・ウィドウ・エメラスを探してバイスシティの港へ。立ち並ぶコンテナの中で、どの扉を開ければいい？
.clue summary span|Reveal the port clue|Revelar la pista del puerto|港のヒントを表示
.clue p|Look for the yellow SCOOP container marked <strong>D-38</strong> on the east side of the port. The guide lists the cutting tool from Chapter 3 as a requirement.|Busca el contenedor amarillo de SCOOP marcado <strong>D-38</strong> al este del puerto. Según la guía, necesitas la herramienta de corte del capítulo 3.|港の東側で、<strong>D-38</strong>と書かれた黄色のSCOOPコンテナを探そう。ガイドによると、第3章の切断ツールが必要。
.wrap > small|Illustration only · Check the requirements in your version.|Ilustración orientativa · Comprueba los requisitos de tu versión.|画像はイメージです。プレイ中のバージョンで条件をご確認ください。
.place .label|UNDERWATER SECRETS / PAGE 51|SECRETOS SUBMARINOS / PÁG. 51|海底の秘密 ／ 51ページ
.place h2|WHAT’S<br><em>DOWN THERE?</em>|¿QUÉ HAY<br><em>BAJO EL MAR?</em>|海の底には<br><em>何がある？</em>
.wrap > p|Each of the five BURG labs holds a different clue. One has a safe. In another, the trail begins on a computer screen.|Cada uno de los cinco laboratorios BURG guarda una pista distinta. Uno tiene una caja fuerte. En otro, todo empieza en la pantalla de un ordenador.|5つのBURG研究所にはそれぞれ別の手がかりが。ある研究所には金庫があり、別の研究所ではパソコンの画面から謎解きが始まる。
.clue summary span|Where should I dive?|¿Dónde empiezo a bucear?|どこから潜ればいい？
.clue p|Head <strong>east of Key Lento</strong>. Find the computer in Lab 5 and read the WhatUp message for a lead on the underwater meteorite.|Ve al <strong>este de Key Lento</strong>. Busca el ordenador del laboratorio 5 y lee el mensaje de WhatUp para seguir la pista del meteorito sumergido.|<strong>キー・レントの東</strong>へ。第5研究所のパソコンでWhatUpのメッセージを読もう。海底の隕石を探す手がかりが手に入る。
.wrap > small|Illustration only · The guide gives a landmark for each lab.|Ilustración orientativa · La guía indica una referencia para cada laboratorio.|画像はイメージです。各研究所の目印をガイドで紹介しています。
#indice .label|INSIDE THE 54 PAGES|DENTRO DE LAS 54 PÁGINAS|全54ページの見どころ
#indice h2|HOW CLOSE<br>ARE YOU TO <em>100%?</em>|¿QUÉ TE FALTA<br>PARA EL <em>100%?</em>|達成率<em>100%</em>まで<br>あと何が必要？
article small|PAGES 12–15|PÁGS. 12–15|12～15ページ
article h3|What’s the safe code?|¿Cuál es la combinación?|金庫の暗証番号は？
article p|Jump straight to the code list from the interactive contents and find the combination by location.|Ve directamente a la lista desde el índice interactivo y busca la combinación por lugar.|目次から暗証番号の一覧へ。場所の名前を手がかりに番号を探せます。
article small|PAGES 27–29|PÁGS. 27–29|27～29ページ
article h3|Ready for the next chapter?|¿Puedes pasar al siguiente capítulo?|次の章に進んでも大丈夫？
article p|Check what you could miss before moving on. Compare your activity and collectible counts with the guide.|Revisa lo que podrías perderte antes de avanzar. Compara tus actividades y coleccionables con la guía.|次の章に進む前に、見逃しやすい要素を確認。アクティビティや収集品の数も照らし合わせよう。
article small|PAGE 35|PÁG. 35|35ページ
article h3|Where’s Chrissie’s letter?|¿Dónde está la carta de Chrissie?|クリッシーの手紙はどこ？
article p|Start at the railway tunnel in Manifest Canyon. The guide describes the cave entrance and what’s next to the letter.|Empieza cerca del túnel ferroviario de Manifest Canyon. La guía describe la entrada de la cueva y los objetos junto a la carta.|マニフェスト・キャニオンの鉄道トンネル付近から探索開始。洞窟の入口や手紙のそばにある物を紹介。
article small|PAGES 52–53|PÁGS. 52–53|52～53ページ
article h3|Heard a bark out at sea?|¿Oíste un ladrido en alta mar?|沖で犬の鳴き声がした？
article p|Read players’ accounts of Dog Island and follow the Four Horsemen clues. See where reports differ and what remains a mystery.|Lee los relatos sobre Dog Island y sigue las pistas de Four Horsemen. Descubre dónde difieren las versiones y qué sigue sin resolverse.|ドッグアイランドの目撃談と「Four Horsemen」の手がかり。証言が食い違う点や未解決の謎も区別しています。
.sample .label|FREE PREVIEW|MUESTRA GRATIS|無料サンプル
.sample h2|TRY BEFORE<br><em>YOU BUY.</em>|LEE ANTES<br><em>DE COMPRAR.</em>|購入前に<br><em>試し読み</em>
.sample > div:first-child > p|Read three free tips. Navigate Vice City, explore the mangroves or test which car earns a place in your garage.|Lee tres consejos gratis. Oriéntate en Vice City, explora los manglares o pon a prueba los coches de tu garaje.|ヒントを3つ無料で公開。街の歩き方、マングローブの探索、愛車の選び方を試し読みできます。
#editions strong|Available in Portuguese|Disponible en portugués|ポルトガル語版をご用意しています
#editions p|Japanese, English and Spanish editions are in preparation.|Ediciones en japonés, inglés y español en preparación.|日本語版・英語版・スペイン語版は準備中です。
[data-page="3"]|Vice City|Vice City|バイスシティ
[data-page="4"]|Islands & mangroves|Islas y manglares|島とマングローブ
[data-page="6"]|Garage|Garaje|ガレージ
.sampleOpen span|Enlarge preview|Ampliar muestra|サンプルを拡大
.offer p|Full guide coming soon · No sign-up to preview|Venta próximamente · Muestra sin registro|販売開始までお待ちください。試し読みは登録不要です。
.preview .hint|Tap the page to enlarge|Toca la página para ampliarla|タップでページを拡大
#faq h2|FAQ|PREGUNTAS|よくある質問
#faq summary|Can I read on my phone?|¿Puedo leer en el móvil?|スマホでも読めますか？
#faq p|Yes. The PDF has a clickable table of contents and works offline after download. Zoom in to read tables.|Sí. El PDF tiene un índice interactivo y se puede leer sin conexión tras descargarlo. Usa el zoom para las tablas.|はい。PDFにはリンク付きの目次があり、ダウンロード後はオフラインでも読めます。表は拡大してご覧ください。
#faq summary|Does it contain spoilers?|¿Hay spoilers?|ネタバレはありますか？
#faq p|Yes. The first eight pages focus on exploration. Chapter details, secrets and progress appear from page 9.|Sí. Las ocho primeras páginas tratan de exploración. A partir de la página 9 hay detalles de capítulos, secretos y progreso.|はい。最初の8ページは探索が中心で、9ページ以降に各章の内容や秘密、進行に関する情報が含まれます。
#faq summary|Do codes work in every version?|¿Funcionan los códigos en todas las versiones?|どのバージョンでも使えますか？
#faq p|There’s no guarantee. This fan guide includes community reports that haven’t all been retested. Check your platform and patch first.|No hay garantía. La guía incluye aportes de la comunidad que no se han vuelto a comprobar en todos los casos. Revisa tu plataforma y versión.|保証はありません。ファンからの情報には再検証していないものも含まれます。機種とゲームのバージョンをご確認ください。
#faq summary|How do I access the full book?|¿Cómo accedo al libro completo?|本編を読むには？
#faq p|Sales haven’t started yet. Preview without signing up. Early access readers can use the reader area.|La venta aún no ha comenzado. Puedes ver la muestra sin registrarte. Si tienes acceso anticipado, entra en Mis lecturas.|現在は販売開始前です。サンプルは登録不要です。先行アクセス用のパスワードをお持ちの方は読者ページへ。
footer|© 2026 Code Community. Independent fan guide, unaffiliated with Rockstar Games or Take-Two. GTA and Grand Theft Auto belong to their respective owners.|© 2026 Code Community. Guía independiente de fans sin afiliación con Rockstar Games ni Take-Two. GTA y Grand Theft Auto pertenecen a sus respectivos titulares.|© 2026 Code Community. Rockstar Games、Take-Twoとは関係のない非公式ファンガイドです。GTAおよびGrand Theft Autoの権利は各権利者に帰属します。
#reader h2|READER AREA|MIS LECTURAS|読者ページ
#reader label|Access password|Contraseña|パスワード
form button|Sign in|Entrar|ログイン
#inside p|Leonida Sem Fake • 54 pages|Leonida Sem Fake • 54 páginas|Leonida Sem Fake ・ 全54ページ
#openBook|Read in 3D|Leer en 3D|3Dで読む
#inside a|Download PDF|Descargar PDF|PDFをダウンロード
#exit|Sign out|Salir|ログアウト
#prev|Previous|Anterior|前へ
#next|Next|Siguiente|次へ
`
const messages={
pt:['Verificando…','Tente novamente em alguns minutos.','Senha incorreta. Tente novamente.','Acesso indisponível agora.','Verifique sua conexão.','Não foi possível sair.','Entre novamente para abrir a página.','Página','Escolha o idioma','Idioma','Tocar música','Pausar música','Fechar','Girar livro em 3D','Capa do guia','Ampliar página','Ver oferta · US$ 15','Use a senha recebida após a confirmação da compra na Área do leitor.','Guia de GTA VI','Áudio indisponível'],
en:['Checking…','Try again in a few minutes.','Wrong password. Try again.','Access unavailable.','Check your connection.','Unable to sign out.','Sign in again to read this page.','Page','Choose your language','Language','Play music','Pause music','Close','Rotate 3D book','Guide cover','Enlarge page','View offer · US$ 15','Use the password supplied after purchase in the reader area.','GTA VI guide','Audio unavailable'],
es:['Verificando…','Inténtalo en unos minutos.','Contraseña incorrecta.','Acceso no disponible.','Comprueba tu conexión.','No se pudo cerrar la sesión.','Vuelve a iniciar sesión para ver la página.','Página','Elige tu idioma','Idioma','Reproducir música','Pausar música','Cerrar','Girar libro 3D','Portada de la guía','Ampliar página','Ver oferta · US$ 15','Usa en Mis lecturas la contraseña recibida tras confirmar la compra.','Guía de GTA VI','Audio no disponible'],
ja:['確認中…','数分後にお試しください。','パスワードが違います。','現在ご利用いただけません。','ネット接続をご確認ください。','ログアウトできませんでした。','再度ログインしてください。','ページ','言語を選択','言語','音楽を再生','音楽を一時停止','閉じる','3Dブックを回転','ガイドの表紙','ページを拡大','購入情報 · US$ 15','購入確認後に届いたパスワードを読者ページに入力してください。','GTA VI 攻略ガイド','オーディオを再生できません']}
let sale='/checkout',available=false
const counts={},localized=translations.trim().split('\n').map(line=>{
 const [selector,en,es,ja]=line.split('|'),i=counts[selector]||0;counts[selector]=i+1
 const el=document.querySelectorAll(selector)[i]
 if(!el)throw Error(selector)
 return {el,pt:el.innerHTML,en,es,ja}
})
const chooser=$('#languages'),music=$('#music'),song=$('audio')
song.volume=.32
function reflect(){music.setAttribute('aria-pressed',String(!song.paused));music.title=msg(song.paused?10:11);music.setAttribute('aria-label',music.title)}
song.onpause=song.onplay=reflect
music.onclick=async()=>{if(song.paused){try{await song.play()}catch{alert(msg(19))}}else song.pause()}
function applyLanguage(code){
 language=code;document.documentElement.lang=code==='pt'?'pt-BR':code
 localized.forEach(row=>row.el.innerHTML=row[code])
 document.title='Leonida Sem Fake | '+msg(18)
 $('#lang span').textContent=code.toUpperCase();$('#lang').setAttribute('aria-label',msg(9));$('#choose').textContent=msg(8)
 $('.login').setAttribute('aria-label',$('.login span').textContent)
 document.querySelectorAll('.close').forEach(b=>b.setAttribute('aria-label',msg(12)))
 spin.setAttribute('aria-label',msg(13));$('.face img').alt=msg(14);$('#zoom').setAttribute('aria-label',msg(15));$('#large img').alt=msg(15)
 sel.setAttribute('aria-label',msg(7));flip.setAttribute('aria-label',msg(18))
 const active=$('.tabs [aria-pressed=true]')||tabs[0];pic.alt=msg(7)+' '+active.dataset.page+' • '+active.textContent
 if(sale){let a=$('.actions .cta');a.href=sale;a.querySelector('span').textContent=msg(16);a.querySelector('svg').innerHTML='<use href="#pages"/>';$('.under').href='#amostra';$('#status').textContent=msg(17)}
 reflect();renderExtras();preview(active);localOffer()
}
const tour={
pt:['Garagem','Onde procurar o Hornet Growler?','Em Ocean Beach, confira o segundo piso do estacionamento. A página 17 indica o que levar no capítulo 3.','Mergulho','Onde fica o laboratório 2?','A leste de Little Hardin Island. A página 51 dá uma pista sobre o que procurar no fundo, abaixo da estrutura.','PRA ONDE VOCÊ<br><em>VAI AGORA?</em>','Um carro raro no porto ou um mistério no fundo do mar? Escolha sua próxima busca com o guia aberto ao lado do jogo.','Ler três páginas grátis','Guia completo em breve • Edição em português','Fechar pista'],
en:['Garage','Looking for the Hornet Growler?','Check the second level of the Ocean Beach parking garage. Page 17 lists what you’ll need in Chapter 3.','Dive','Where is Lab 2?','East of Little Hardin Island. Page 51 gives a clue about the seabed beneath the structure.','WHERE WILL YOU<br><em>GO NEXT?</em>','A rare car at the port or a mystery on the ocean floor? Pick your next search with the guide open beside your game.','Read three free pages','Full guide coming soon • Portuguese edition','Close clue'],
es:['Garaje','¿Dónde buscar el Hornet Growler?','Revisa la segunda planta del aparcamiento de Ocean Beach. La página 17 te indica qué llevar en el capítulo 3.','Buceo','¿Dónde está el laboratorio 2?','Al este de Little Hardin Island. En la página 51 hay una pista sobre el fondo marino bajo la estructura.','¿CUÁL ES TU<br><em>PRÓXIMA PARADA?</em>','¿Un coche raro en el puerto o un misterio bajo el mar? Elige tu próxima búsqueda con la guía abierta mientras juegas.','Leer tres páginas gratis','Venta próximamente • Edición en portugués','Cerrar pista'],
ja:['ガレージ','ホーネット・グロウラーはどこ？','オーシャンビーチの駐車場の2階をチェック。第3章で必要な物は17ページに掲載。','ダイビング','第2研究所はどこ？','リトル・ハーディン島の東へ。施設の下の海底を探すヒントは51ページにあります。','次はどこへ<br><em>行こう？</em>','港のレア車、それとも海底の謎？ ゲームの横でガイドを開いて、次の目的地を選ぼう。','3ページ無料で読む','近日販売予定 ・ ポルトガル語版','ヒントを閉じる']}
const points=[...document.querySelectorAll('.place')].map((area,i)=>{
 let node=document.createElement('div')
 node.className='discovery'
 node.innerHTML='<button class="pin" aria-expanded="false" aria-controls="note'+i+'"><b aria-hidden="true">+</b><span></span></button><div class="note" id="note'+i+'" hidden><strong></strong><p></p></div>'
 area.append(node)
 const pin=node.querySelector('button'),note=node.lastChild
 function open(on){
  note.hidden=!on;pin.setAttribute('aria-expanded',on);pin.querySelector('b').textContent=on?'−':'+'
  if(on&&!reduced.matches)note.animate([{opacity:0,transform:'translate(-50%,9px)'},{opacity:1,transform:'translate(-50%,0)'}],250)
 }
 pin.onclick=()=>open(note.hidden)
 document.addEventListener('click',e=>{if(!node.contains(e.target))open(false)})
 node.onkeydown=e=>{if(e.key==='Escape'){open(false);pin.focus()}}
 return node
})
function renderExtras(){
 const words=tour[language]
 points.forEach((node,i)=>{
  const k=i*3
  node.querySelector('.pin span').textContent=words[k]
  node.querySelector('strong').textContent=words[k+1]
  node.querySelector('p').textContent=words[k+2]
 })
 $('#night h2').innerHTML=words[6];$('#night p').textContent=words[7]
 $('#night a span').textContent=sale?msg(16):words[8]
 $('#night a').href=sale||'#amostra'
 $('#night small').textContent=sale?$('#editions strong').textContent:words[9]
 if(window.ScrollTrigger)requestAnimationFrame(()=>ScrollTrigger.refresh())
}

const dictionary={
 pt:['Original em português e três adaptações resumidas.','Pagamento único. Inclui os quatro PDFs com índice clicável e leitura em 3D.','As vendas ainda não abriram. Explore as três dicas grátis, sem cadastro.','Ler amostra','Guarde a senha abaixo antes de pagar. Ela libera a Área do leitor após a confirmação da Stripe.','Salvei minha senha','Ir para a Stripe','Na volta, procure o hotel pelas linhas da fachada. Antes de sair de Ocean Beach, vire a câmera para a praia e tire uma foto. Compare a vista depois de andar duas quadras.','Nos mangues, procure um vão entre duas árvores. Fotografe a margem, siga por um minuto e volte. Compare a curva da água com a foto antes de avançar.','Faça três voltas com cada carro. Descarte o melhor e o pior tempo. Se os tempos do meio empatarem, fique com o carro que exigiu menos correções nas curvas.'],
 en:['Portuguese original and three condensed adaptations.','One payment includes four PDFs with linked contents and a 3D reader.','Sales are not open yet. Try three free tips without signing up.','Read sample','Save this password before paying. Use it in the reader area once Stripe confirms payment.','I saved my password','Continue to Stripe','Before leaving Ocean Beach, turn toward the beach and take a photo. Walk two blocks inland. On your return, use the hotel façade and your photo to find the same corner.','Find a gap between two mangrove trees. Take a photo of the bank, walk for one minute and return. Compare the waterline with your photo before moving on.','Drive three laps in each car. Drop the fastest and slowest times. If the middle times match, pick the car that needed fewer corrections in turns.'],
 es:['Original en portugués y tres adaptaciones resumidas.','Pago único por cuatro PDF con índice interactivo y lector 3D.','La venta aún no ha comenzado. Lee tres consejos gratis sin registrarte.','Leer muestra','Guarda esta contraseña antes de pagar. Úsala en Mis lecturas cuando Stripe confirme el pago.','Guardé mi contraseña','Ir a Stripe','Antes de salir de Ocean Beach, gira hacia la playa y haz una foto. Camina dos manzanas hacia el interior. Al volver, reconoce la esquina por la fachada del hotel y la foto.','Busca un hueco entre dos mangles. Fotografía la orilla, camina un minuto y vuelve. Compara la curva del agua con tu foto antes de avanzar.','Da tres vueltas con cada coche. Descarta el mejor y el peor tiempo. Si los tiempos centrales coinciden, elige el coche con menos correcciones en las curvas.'],
 ja:['ポルトガル語原版と3言語の翻訳ダイジェスト版。','買い切りで目次リンク付きPDF全4言語版と3Dビューアーをご利用いただけます。','現在は販売開始前です。登録不要で3つのヒントをお読みいただけます。','試し読み','購入前にこのパスワードを保存してください。Stripeの決済確認後、読者ページで使用します。','パスワードを保存しました','Stripeで支払う','オーシャンビーチから出発する前に海を向いて写真を撮ろう。内陸へ2ブロック進み、帰りはホテルの外観と写真を手がかりに同じ角を探してみよう。','マングローブの木の隙間を目印に岸辺を撮影。1分進んで戻り、水際の形を写真と見比べてからさらに先へ進もう。','車ごとに3周し、最速と最遅のタイムを除く。中間タイムが同じなら、カーブでのハンドル修正が少なかった車を選ぼう。']}
function preview(b){
 const c=document.createElement('canvas');c.width=840;c.height=1260
 const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,380,1260)
 g.addColorStop(0,'#093d58');g.addColorStop(.57,'#1b1230');g.addColorStop(1,'#57173f')
 ctx.fillStyle=g;ctx.fillRect(0,0,840,1260);ctx.fillStyle='#ffca79'
 ctx.font='bold 30px sans-serif';ctx.fillText('LEONIDA SEM FAKE     /     0'+(tabs.indexOf(b)+1),68,102)
 ctx.fillStyle='#ff6296';ctx.fillRect(68,157,695,7);ctx.fillStyle='white';ctx.font='bold 70px sans-serif';ctx.fillText(b.textContent,68,300,690)
 ctx.font='42px sans-serif'
 let line='',y=425
 for(const token of dictionary[language][7+tabs.indexOf(b)].match(language==='ja'?/./gu:/\S+\s*/g)){
 if(ctx.measureText(line+token).width>685){ctx.fillText(line,68,y);line='';y+=66}
 line+=token}
 ctx.fillText(line,68,y);ctx.fillStyle='#ffca79';ctx.font='bold 27px sans-serif';ctx.fillText('CODE COMMUNITY   /   GTA VI',68,1170)
 pic.src=c.toDataURL()
}
const order=$('#order'),pay=$('#pay'),saved=$('#saved')
function localOffer(){
 const d=dictionary[language],langs=$('.locales').textContent
 $('#editions strong').textContent=langs;$('#editions p').textContent=d[0]
 $('#night small').textContent=langs;$('.offer p').textContent=d[0]
 $('#terms').textContent=d[1]+' '+d[0]
 $('#inside a').href='/livro?lang='+language
 $('#availability').textContent=$('#status').textContent=d[available?4:2]
 $('#access').hidden=!available;$('#read').hidden=available;$('#read').textContent=d[3];$('#access span').textContent=d[5];pay.textContent=d[6]
}
function openOrder(){
 if(!$('#code').value)$('#code').value=Array.from(crypto.getRandomValues(new Uint8Array(20)),b=>b.toString(16).padStart(2,'0')).join('')
 order.showModal()
}
saved.onchange=()=>pay.disabled=!saved.checked
pay.onclick=async()=>{
 pay.disabled=true
 try{
 const r=await fetch('/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({senha:$('#code').value})})
 const {url}=await r.json()
 if(!r.ok||new URL(url).origin!=='https://checkout.stripe.com')throw Error()
 location.assign(url)
 }catch{$('#availability').textContent=msg(3);pay.disabled=false}
}
$('#read').onclick=()=>{order.close();history.replaceState(null,'','/#amostra');$('#amostra').scrollIntoView()}
document.addEventListener('click',e=>{if(e.target.closest('a[href="/checkout"]')){e.preventDefault();history.pushState(null,'','/checkout');openOrder()}})
order.onclose=()=>{if(location.pathname==='/checkout')history.replaceState(null,'','/')}
window.onpopstate=()=>location.pathname==='/checkout'?openOrder():order.close()
window.addEventListener('load',()=>{
 const act=()=>{if(location.pathname==='/checkout')openOrder();else if(location.search==='?reader=1')reader.showModal()}
 if(chooser.open)chooser.addEventListener('close',act,{once:true});else act()
})

const validLang=s=>['en','pt','es','ja'].includes(s)
let pref
try{pref=localStorage.getItem('leonida-lang')}catch{}
const inferred=navigator.language.slice(0,2)
applyLanguage(validLang(pref)?pref:validLang(inferred)?inferred:'pt')
tabs[0].click()
$('#lang').onclick=()=>chooser.showModal()
chooser.onclick=null
chooser.querySelectorAll('button').forEach(b=>b.onclick=()=>{
 applyLanguage(b.dataset.lang)
 try{localStorage.setItem('leonida-lang',language)}catch{}
 chooser.close()
 
})
if(!validLang(pref))chooser.showModal()
const pointer=document.createElement('div')
pointer.className='halo';pointer.setAttribute('aria-hidden','true');document.body.append(pointer)
const fine=matchMedia('(hover:hover) and (pointer:fine)')
document.addEventListener('pointermove',e=>{
 if(!fine.matches||reduced.matches||e.pointerType==='touch'||document.querySelector('dialog[open]')){pointer.style.opacity=0;return}
 pointer.style.opacity=1;pointer.style.transform='translate3d('+e.clientX+'px,'+e.clientY+'px,0)'
 pointer.classList.toggle('over',!!e.target.closest('a,button,summary,select'))
},{passive:true})
document.documentElement.onpointerleave=window.onblur=()=>pointer.style.opacity=0
document.addEventListener('pointerdown',e=>{
 if(reduced.matches||!e.target.closest('button,a,summary'))return
 const dot=document.createElement('i');dot.className='ripple';dot.style.left=e.clientX+'px';dot.style.top=e.clientY+'px'
 const host=e.target.closest('dialog')||document.body;host.append(dot)
 dot.animate([{transform:'scale(.4)',opacity:1},{transform:'scale(4)',opacity:0}],360).onfinish=()=>dot.remove()
})
if('IntersectionObserver' in window){
 const show=new IntersectionObserver(items=>items.forEach(({isIntersecting,target})=>{
 if(!isIntersecting)return
 show.unobserve(target)
 if(!reduced.matches)target.animate([{opacity:0,transform:'translateY(26px)'},{opacity:1,transform:'translateY(0)'}],{duration:620,easing:'cubic-bezier(.2,.7,.25,1)'})
 }),{threshold:.08})
 document.querySelectorAll('.rows article,#faq h2').forEach(s=>show.observe(s))
}

const hero=$('.hero'),vista=$('.vista'),sky=$('.hero canvas'),teaser=$('.preview'),layers=$('.show')
let pointerX=0,pointerY=0,ac
function sound(high=false){
 if(song.paused||document.hidden)return
 try{
  ac??=new (window.AudioContext||window.webkitAudioContext)()
  if(ac.state==='suspended')ac.resume()
  let t=ac.currentTime
  ;(high?[554.37,830.61]:[440]).forEach((f,i)=>{
   let o=ac.createOscillator(),gain=ac.createGain(),at=t+i*.057
   o.frequency.value=f;gain.gain.setValueAtTime(.0001,at)
   gain.gain.exponentialRampToValueAtTime(.022,at+.009)
   gain.gain.exponentialRampToValueAtTime(.0001,at+.23)
   o.connect(gain).connect(ac.destination);o.start(at);o.stop(at+.24)
  })
 }catch{}
}
document.addEventListener('click',e=>{
 if(e.target.closest('.pin,summary,.cta,.tabs button,#openBook,#prev,#next,.spin'))sound(!!e.target.closest('.pin,.cta'))
})
document.addEventListener('pointermove',e=>{
 if(!fine.matches||reduced.matches)return
 const button=e.target.closest('.cta')
 if(button){
 const rect=button.getBoundingClientRect()
 button.style.setProperty('--mx',Math.max(-9,Math.min(9,(e.clientX-rect.left-rect.width/2)*.13))+'px')
 button.style.setProperty('--my',((e.clientY-rect.top-rect.height/2)*.2)+'px')
 }
},{passive:true})
document.addEventListener('pointerout',e=>{
 let c=e.target.closest('.cta')
 if(c&&!c.contains(e.relatedTarget)){c.style.removeProperty('--mx');c.style.removeProperty('--my')}
})
function glow(){
 if(!window.THREE||reduced.matches||navigator.connection?.saveData||!window.WebGLRenderingContext)return false
 const gl=sky.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'low-power',failIfMajorPerformanceCaveat:true})
 if(!gl)return false
 const T=window.THREE,renderer=new T.WebGLRenderer({canvas:sky,context:gl,alpha:true}),scene=new T.Scene(),cam=new T.PerspectiveCamera(52,1,.1,50)
 const geom=new T.BufferGeometry(),pos=[],colors=[]
 for(let i=0;i<240;i++){
  pos.push(Math.random()*20-10,Math.random()*10-5,Math.random()*5-2.5)
  colors.push(...[[1,.8,.38],[.45,1,1],[1,.36,.65]][i%3])
 }
 geom.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geom.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,uniforms:{time:{value:0},ratio:{value:1}},vertexShader:`
 uniform float time; uniform float ratio; varying vec3 tint; varying float strength;
 void main(){
 vec3 p=position;
 p.y=mod(p.y+5.+time*(.045+.009*p.z),10.)-5.;
 p.x+=sin(time*.37+position.x)*.21;
 vec4 v=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*v;
 gl_PointSize=ratio*(7.+2.3*p.z)*7./max(1.,-v.z);
 tint=color; strength=.48+.32*sin(position.y*9.+time*1.45);
 }`,fragmentShader:`
 varying vec3 tint;varying float strength;
 void main(){float d=length(gl_PointCoord-.5);float a=1.-smoothstep(.0,.5,d);gl_FragColor=vec4(tint,strength*a*a);}`})
 const cloud=new T.Points(geom,material);scene.add(cloud);cam.position.z=8
 function size(){const w=hero.clientWidth,h=hero.clientHeight;cam.aspect=w/h;cam.updateProjectionMatrix();material.uniforms.ratio.value=Math.min(devicePixelRatio,1.5);renderer.setPixelRatio(material.uniforms.ratio.value);renderer.setSize(w,h,false)}
 size();new ResizeObserver(size).observe(hero)
 let visible=false,id,last=0
 function tick(t){
  id=requestAnimationFrame(tick);if(t-last<32)return;last=t
  material.uniforms.time.value=t*.001;cam.position.x+=(pointerX*.5-cam.position.x)*.08;cam.position.y+=(pointerY*.3-cam.position.y)*.08
  renderer.render(scene,cam)
 }
 function sync(){cancelAnimationFrame(id);if(visible&&!document.hidden&&!reduced.matches)id=requestAnimationFrame(tick);else renderer.clear()}
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync()}).observe(hero)
 document.addEventListener('visibilitychange',sync);reduced.addEventListener('change',sync)
 return true
}
try{if(!glow())flakes(sky)}catch{sky.style.display='none'}
function intro(){
 if(reduced.matches||!window.gsap||scrollY>80)return
 gsap.timeline({defaults:{ease:'power3.out'}})
 .fromTo('.copy .label',{opacity:0,y:10},{opacity:1,y:0,duration:.4})
 .fromTo('h1',{opacity:0,y:22,scale:.92},{opacity:1,y:0,scale:1,duration:.72},.08)
 .fromTo('.copy p,.actions,.meta',{opacity:0,y:16},{opacity:1,y:0,stagger:.07,duration:.48},.22)
 .fromTo('.spin',{opacity:0,rotationY:36,y:38},{opacity:1,rotationY:0,y:0,duration:.86,clearProps:'transform,opacity'},.12)
}
if(chooser.open)chooser.addEventListener('close',intro,{once:true});else intro()
if(window.gsap&&window.ScrollTrigger){
 gsap.registerPlugin(ScrollTrigger)
 const mm=gsap.matchMedia()
 mm.add('(prefers-reduced-motion: no-preference)',()=>{
  let lenis
  if(window.Lenis&&fine.matches&&innerWidth>760){
   lenis=new Lenis({lerp:.14,autoRaf:true,smoothWheel:true,anchors:false,prevent:()=>!!document.querySelector('dialog[open]')})
   lenis.on('scroll',ScrollTrigger.update)
  }
  function follow(e){
   const link=e.target.closest('a[href^="#"]')
   if(!link||!lenis||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
   const target=document.getElementById(link.hash.slice(1))
   if(!target)return
   e.preventDefault()
   if(location.protocol==='https:'||location.protocol==='http:')history.pushState(null,'',link.hash)
   lenis.scrollTo(target.getBoundingClientRect().top+window.scrollY,{duration:1.05,easing:t=>1-Math.pow(1-t,4)})
  }
  document.addEventListener('click',follow)
  function move(e){
   if(!fine.matches)return
   pointerX=e.clientX/innerWidth-.5;pointerY=e.clientY/innerHeight-.5
   gsap.to(vista,{x:-pointerX*27,y:-pointerY*20,duration:.75,overwrite:'auto'})
   gsap.to(layers,{xPercent:pointerX*3,yPercent:pointerY*2,duration:.55,overwrite:'auto'})
  }
  function reset(){
   pointerX=pointerY=0
   gsap.to(vista,{x:0,y:0,overwrite:'auto'})
   gsap.to(layers,{xPercent:0,yPercent:0,overwrite:'auto'})
  }
  hero.addEventListener('pointermove',move);hero.addEventListener('pointerleave',reset)
  gsap.to('.sundown',{opacity:1,ease:'none',scrollTrigger:{trigger:hero,start:'top -8%',end:'bottom 23%',scrub:.45}})
  gsap.to('.daylight',{scale:1.12,ease:'none',scrollTrigger:{trigger:hero,start:'top top',end:'bottom top',scrub:.6}})
  gsap.to('.show',{rotation:-6,scale:1.075,scrollTrigger:{trigger:hero,start:'top top',end:'bottom 48%',scrub:.48}})
  for(let area of document.querySelectorAll('.place')){
   gsap.from(area.querySelectorAll('.label,h2,.wrap>p,.clue,small'),{y:26,opacity:0,stagger:.08,duration:.6,ease:'power2.out',scrollTrigger:{trigger:area.querySelector('.wrap'),start:'top 95%',once:true}})
  }
  const opening=gsap.timeline({scrollTrigger:{trigger:teaser,start:'top 99%',end:'top 46%',scrub:.38}})
  opening.fromTo('#zoom',{rotationY:-32,rotationZ:5,scale:.78},{rotationY:-5,rotationZ:0,scale:1,ease:'power2.out',duration:1},0)
   .fromTo('.jacket',{'--open':'0deg'},{'--open':'-95deg',ease:'power2.inOut',duration:.69},.1).fromTo('.jacket',{opacity:1},{opacity:0,duration:.16},.58)
  function showPage(){gsap.set('.jacket',{visibility:'hidden'})}
  teaser.addEventListener('click',showPage);$('.tabs').addEventListener('click',showPage)
  gsap.fromTo('#night',{'--sky':'-6%'},{'--sky':'5%',ease:'none',scrollTrigger:{trigger:'#night',start:'top bottom',end:'bottom top',scrub:.55}})
  gsap.from('.endcopy>*',{opacity:0,y:22,duration:.65,stagger:.08,scrollTrigger:{trigger:'.endcopy',start:'top 95%',once:true}})
  return ()=>{lenis?.destroy();document.removeEventListener("click",follow);hero.removeEventListener('pointermove',move);hero.removeEventListener('pointerleave',reset);teaser.removeEventListener('click',showPage);$('.tabs').removeEventListener('click',showPage);gsap.set(vista,{clearProps:'transform'});gsap.set(layers,{clearProps:'transform'})}
 })
 document.querySelectorAll('details').forEach(d=>d.addEventListener('toggle',()=>ScrollTrigger.refresh()))
 window.addEventListener('load',()=>ScrollTrigger.refresh())
}
function progress(){$('.readbar').style.scale=Math.min(1,Math.max(0,scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight)))+' 1'}
window.addEventListener('scroll',progress,{passive:true});progress()
