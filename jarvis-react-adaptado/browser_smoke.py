import subprocess, os, secrets, base64, json
from playwright.sync_api import sync_playwright
password=secrets.token_hex(24)
p=subprocess.Popen(['node','server.mjs'],env=dict(os.environ,DASHBOARD_PASSWORD=password,PORT='18911'),stdout=subprocess.PIPE)
try:
 print(p.stdout.readline())
 # Test signal only. No voice recordings or service keys in CI.
 data=bytes([0,1,0,255])*60000
 with sync_playwright() as engine:
  b=engine.chromium.launch(args=['--no-sandbox','--enable-unsafe-swiftshader'])
  page=b.new_page(http_credentials={'username':'max','password':password},service_workers='block')
  page.on('pageerror',lambda e:print(str(e)[:100]))
  page.add_init_script("""window.stats={nodes:0,nonzero:0,stops:0};const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop;AudioBufferSourceNode.prototype.start=function(...args){if(this.buffer){stats.nodes++;if(this.buffer.getChannelData(0).some(v=>v!==0))stats.nonzero++}return start.apply(this,args)}; AudioBufferSourceNode.prototype.stop=function(...args){stats.stops++;return stop.apply(this,args)}""")
  def api(route):
   path=route.request.url.split('18911')[-1]
   if path=='/api/voice/status':return route.fulfill(json={'jarvis':True})
   if path=='/api/caju/messages':return route.fulfill(json={'messages':[],'responses':[{'id':'x','em':'2026-12-31','de':'Caju','texto':'Teste local privado'}]})
   if path=='/api/voice':
    frames=[dict(type='audio',pcm=base64.b64encode(data[i:i+16000]).decode()) for i in range(0,len(data),16000)]
    frames.append(dict(type='done',samples=len(data)//2))
    return route.fulfill(content_type='application/x-ndjson',body=''.join(json.dumps(f)+'\n' for f in frames))
   return route.continue_() if route.request.url.startswith("http://127.0.0.1:18911/") else route.abort()
  page.route('**/*',api)
  page.set_default_timeout(15000)
  page.goto('http://127.0.0.1:18911/')
  page.get_by_text('recados pro Caju',exact=True).click()
  page.get_by_text('Teste local privado',exact=False).first.wait_for()
  page.get_by_role('button',name='Ouvir').last.click()
  page.wait_for_function('stats.nonzero>0')
  assert page.evaluate('stats.nonzero')>0
  page.get_by_role('button',name='Ouvir').last.click()
  page.wait_for_function('stats.stops>0')
  assert page.evaluate('stats.stops')>0
  b.close()
finally:p.terminate()
