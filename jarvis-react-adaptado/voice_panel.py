"""Direct dashboard adapter. Start after validating licenses and the restored profile."""
import asyncio
import base64
import json
import time
import uuid

PANEL = "https://caju-jarvis-pwa.onrender.com"
PATH = "/api/gpu/voice"
LOCAL = "http://127.0.0.1:3900"


async def run_voice_panel(key, profile_id, profile_name, *, profile_ok, licenses_ok, idle=600):
    import aiohttp
    if key is None or not profile_ok or not licenses_ok:
        raise RuntimeError("Voice prerequisites not met")
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=12)) as http:
        async def local(path):
            async with http.get(LOCAL + path, allow_redirects=False) as res:
                res.raise_for_status()
                return await res.json()

        async def send(op, **data):
            body = json.dumps(dict(op=op, profile=profile_id, name=profile_name, **data),
                              separators=(',', ':')).encode()
            now, nonce = str(int(time.time())), str(uuid.uuid4())
            raw = '\n'.join(['JARVIS-GPU-1', now, nonce, 'POST', PATH, '']).encode() + body
            headers = {'x-caju-time': now, 'x-caju-nonce': nonce,
                       'x-caju-signature': base64.b64encode(key.sign(raw)).decode(),
                       'Content-Type': 'application/json'}
            async with http.post(PANEL + PATH, data=body, headers=headers, allow_redirects=False) as res:
                if res.status in (401,403):
                    raise PermissionError("Worker public key not registered")
                res.raise_for_status()
                return await res.json()

        async def synth(text):
            rows = await local('/profiles')
            if isinstance(rows, dict):
                rows = rows.get('profiles', [])
            if sum(p.get('id') == profile_id and p.get('name') == profile_name for p in rows) != 1:
                raise ValueError("Profile mismatch")
            pcm = bytearray()
            rate = 24000
            async with http.ws_connect(LOCAL + '/ws/tts', heartbeat=20) as ws:
                await ws.send_json(dict(text=text, voice=profile_id, language='pt', engine='omnivoice'))
                async for packet in ws:
                    if packet.type == aiohttp.WSMsgType.BINARY:
                        pcm.extend(packet.data)
                        if len(pcm) > 5900000:
                            raise ValueError("Audio too large")
                    elif packet.type == aiohttp.WSMsgType.TEXT:
                        event = json.loads(packet.data)
                        if event.get('type') == 'error':
                            raise RuntimeError('Local synthesis failed')
                        rate = int(event.get('sample_rate',rate))
                        if event.get('type') == 'done':
                            if rate != 24000 or not pcm or len(pcm)%2:
                                raise ValueError('Unexpected audio format')
                            return base64.b64encode(pcm).decode()
            raise RuntimeError('Stream closed before done')

        health = await local('/health')
        if 'cuda' not in str(health.get('device','')).lower() or health.get('engine') != 'omnivoice':
            raise RuntimeError('OmniVoice CUDA unavailable')
        last, failures = time.monotonic(), 0
        try:
            while time.monotonic()-last < idle:
                try:
                    job = (await send('poll',ready=True,device='cuda')).get('job')
                    failures = 0
                except (aiohttp.ClientError, asyncio.TimeoutError):
                    failures += 1
                    if failures >= 6:
                        raise
                    await asyncio.sleep(min(2**failures, 15))
                    continue
                if not job:
                    await asyncio.sleep(1.5)
                    continue
                if job.get('voice') != profile_id or not 0 < len(job.get('text','')) <= 500:
                    raise ValueError('Invalid voice job')
                pcm = await asyncio.wait_for(synth(job['text']),timeout=74)
                await send('result',id=job['id'],done=True,rate=24000,pcm=pcm)
                last = time.monotonic()
        finally:
            try:
                await send('offline')
            except Exception:
                pass
