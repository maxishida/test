import subprocess, os, secrets, base64, json
from playwright.sync_api import sync_playwright
password=secrets.token_hex(24)
p=subprocess.Popen(['node','server.mjs'],env=dict(os.environ,DASHBOARD_PASSWORD=password,PORT='0'),stdout=subprocess.PIPE)
try:
 origin='http://127.0.0.1:'+str(int(p.stdout.readline().split()[-1]))
 # Test signal only. No voice recordings or service keys in CI.
 data=bytes([0,1,0,255])*240000
 with sync_playwright() as engine:
  b=engine.chromium.launch(args=['--no-sandbox','--enable-unsafe-swiftshader'])
  page=b.new_page(viewport={"width":900,"height":700},device_scale_factor=0.5,http_credentials={'username':'max','password':password},service_workers='block')
  errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)[:100]))
  page.add_init_script('''
    window.nativeCalls = 0
    for (const name of ['speechSynthesis', 'SpeechSynthesisUtterance']) {
      Object.defineProperty(window, name, {get(){nativeCalls++; throw Error('native speech')}})
    }
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream
    window.SpeechRecognition = class {
      start() {
        this.onresult({results:[Object.assign([{transcript:window.phrase || 'Caju, atualizar receita'}],{isFinal:true})]})
        this.onend()
        this.onend()
      }
      stop() {}
    }
  ''')
  questions=[]
  speech=[]
  offline=False
  page.add_init_script("""window.stats={nodes:0,nonzero:0,stops:0};const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop;AudioBufferSourceNode.prototype.start=function(...args){if(this.buffer){stats.nodes++;if(this.buffer.getChannelData(0).some(v=>v!==0))stats.nonzero++}return start.apply(this,args)}; AudioBufferSourceNode.prototype.stop=function(...args){stats.stops++;return stop.apply(this,args)}""")
  def api(route):
   path=route.request.url.split(origin)[-1]
   if path=='/api/voice/status':return route.fulfill(json={'jarvis':not offline,'detail':'GPU offline'})
   if path=='/api/agents/logs':
    return route.fulfill(json=[dict(de='Codex',texto='Dot, mensagem citada no log.',em='2027-01-01T01:00:00Z',id='l')])
   if path=='/api/caju/messages':
    if route.request.method=='POST':
     questions.append(route.request.post_data_json)
     return route.fulfill(json={'message':{'id':'q'}})
    if len(questions)>1:return route.fulfill(json={'messages':[],'responses':[]})
    return route.fulfill(json={'messages':[],'responses':[{'id':'x','em':'2026-12-31','de':'Caju','texto':'Teste local privado','respondeA':'q'}]})
   if path=='/api/voice':
    speech.append(route.request.post_data_json['text'])
    if offline:return route.fulfill(status=503,json={'detail':'GPU offline'})
    frames=[dict(type='audio',pcm=base64.b64encode(data[i:i+16000]).decode()) for i in range(0,len(data),16000)]
    frames.append(dict(type='done',samples=len(data)//2))
    return route.fulfill(content_type='application/x-ndjson',body=''.join(json.dumps(f)+'\n' for f in frames))
   return route.continue_() if route.request.url.startswith(origin+'/') else route.abort()
  page.route('**/*',api)
  page.set_default_timeout(30000)
  assert page.goto(origin+'/').ok
  page.get_by_text('recados e logs',exact=True).click()
  page.get_by_text('Teste local privado',exact=False).first.wait_for()
  page.get_by_role('button',name='Ouvir',exact=True).last.evaluate('(button)=>button.click()')
  page.wait_for_function('stats.nonzero>0',polling=100)
  print('first PCM',flush=True)
  assert page.evaluate('stats.nonzero')>0
  page.get_by_role('button',name='Ouvir',exact=True).last.evaluate('(button)=>button.click()')
  page.wait_for_function('stats.stops>0',polling=100)
  print('cancel OK',flush=True)
  assert page.evaluate('stats.stops')>0
  page.get_by_role('button',name='Fechar').click()
  offline=True
  speech.clear()
  page.get_by_role('button',name='Falar com o Jarvis').click()
  page.locator('.caju-sent').filter(has_text='Caju: Teste local privado').first.wait_for()
  page.locator('.caju-voice').filter(has_text='somente texto').wait_for()
  page.wait_for_timeout(1800)
  assert questions==[{'text':'atualizar receita','via':'voz','destino':'Caju'}],questions
  assert speech==['Teste local privado'],speech
  offline=False
  before=page.evaluate('stats.nonzero')
  page.evaluate("window.dispatchEvent(new Event('focus'))")
  page.locator('.caju-voice').filter(has_text='Jarvis PT ativo').wait_for()
  page.get_by_text('recados e logs',exact=True).click()
  page.get_by_role('button',name='Ouvir',exact=True).last.click()
  page.wait_for_function('before => stats.nonzero > before',arg=before,polling=100)
  assert speech==['Teste local privado']*2
  page.get_by_role('button',name='Fechar').click()
  page.evaluate("window.phrase='Jarvis, leia os logs do Codex'")
  page.get_by_role('button',name='Falar com o Jarvis').click()
  page.locator('.caju-sent').filter(has_text='mensagem citada no log').wait_for()
  assert len(questions)==1
  page.evaluate("window.phrase='Dot, revise os testes'")
  page.get_by_role('button',name='Falar com o Jarvis').click()
  page.locator('.caju-sent').filter(has_text='fila de Dot').wait_for()
  assert questions[1:]==[{'text':'revise os testes','via':'voz','destino':'Dot'}]
  assert page.evaluate('nativeCalls')==0
  assert not errors,errors
  print('Chromium: PCM, interrupt, one Caju turn, offline text, zero native calls OK')
  b.close()
finally:p.terminate()
