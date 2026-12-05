"""Build both Pages environments from independent branch snapshots."""
import hashlib
import json
import shutil
import struct
import sys
import zlib
from pathlib import Path

stable, preview, public = map(Path, sys.argv[1:4])
FILES = ("index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png")

def test_icon(path, size):
    # Dependency-free PNG: purple background and a white T.
    pixels = bytearray()
    for y in range(size):
        pixels.append(0)
        for x in range(size):
            mark = (.20*size <= x < .80*size and .22*size <= y < .38*size or
                    .42*size <= x < .58*size and .22*size <= y < .80*size)
            pixels.extend((250, 244, 255) if mark else (100, 55, 142))
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" +
        chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)) +
        chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b""))

def build(source, dest, is_test):
    dest.mkdir(parents=True, exist_ok=True)
    for filename in FILES:
        shutil.copyfile(source / filename, dest / filename)
    manifest = json.loads((dest / "manifest.webmanifest").read_text(encoding="utf-8"))
    manifest.update(id="/gen-oh/test/index.html" if is_test else "/gen-oh/index.html", start_url="./index.html", scope="./",
                    name="幻王 TEST" if is_test else "幻王",
                    short_name="幻王 TEST" if is_test else "幻王")
    (dest / "manifest.webmanifest").write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    page = dest / "index.html"
    html = page.read_text(encoding="utf-8")
    label = "幻王 TEST" if is_test else "幻王"
    html = html.replace("<title>幻王 | 対局ラボ</title>", "<title>"+label+" | 対局ラボ</title>")
    html = html.replace("<h1>幻王</h1>", "<h1>"+label+"</h1>")
    html = html.replace("<small>CPU対戦プロトタイプ</small>", "<small>"+("試作環境 / develop" if is_test else "本番環境 / main")+"</small>")
    html = html.replace("a.download='gen-oh-'", "a.download='"+("gen-oh-test-" if is_test else "gen-oh-release-")+"'")
    page.write_text(html, encoding="utf-8")
    if is_test:
        for size in (192, 512):
            test_icon(dest / ("icon-"+str(size)+".png"), size)
    digest = hashlib.sha256(b"".join((dest / f).read_bytes() for f in FILES)).hexdigest()[:16]
    prefix = "gen-oh-test-" if is_test else "gen-oh-release-"
    worker = """const PREFIX=__PREFIX__, CACHE=PREFIX+__DIGEST__;
const SCOPE=new URL(self.registration.scope);
const TEST=__TEST__;
const ASSETS=['./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const INDEX=new URL('./index.html',SCOPE).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>(k.startsWith(PREFIX)&&k!==CACHE)||(!TEST&&k==='gen-oh-lab-v021')).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==SCOPE.origin||!u.pathname.startsWith(SCOPE.pathname))return;
  if(!TEST&&u.pathname.startsWith(new URL('./test/',SCOPE).pathname))return;
  if(e.request.mode==='navigate'&&(u.pathname===SCOPE.pathname||u.pathname===new URL(INDEX).pathname)){
    e.respondWith(fetch(e.request).catch(async()=>{const c=await caches.open(CACHE);return await c.match(INDEX)||Response.error();}));return;
  }
  if(ASSETS.some(a=>new URL(a,SCOPE).href===u.href))e.respondWith(caches.open(CACHE).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)));
});
"""
    worker = worker.replace("__PREFIX__", json.dumps(prefix)).replace("__DIGEST__",json.dumps(digest)).replace("__TEST__",str(is_test).lower())
    (dest / "sw.js").write_text(worker, encoding="utf-8")

if public.exists():
    raise SystemExit("Output directory must not exist")
if (stable / "release-ready").is_file():
    build(stable, public, False)
else:
    public.mkdir(parents=True)
    (public / "index.html").write_text("""<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>幻王 | 本番環境</title><body style="font-family:system-ui;background:#f4f1e8;color:#172a2b;padding:2rem"><h1>幻王</h1><p>本番環境：正式版の公開前です。</p><p><a href="./test/">幻王 TEST（試作環境）へ</a></p><script>if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});</script></body></html>""", encoding="utf-8")
    # Retire any previous root prototype worker without touching TEST caches.
    (public / "sw.js").write_text("""self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k==='gen-oh-lab-v021'||k.startsWith('gen-oh-release-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim()).then(()=>self.registration.unregister())));""", encoding="utf-8")
build(preview, public / "test", True)
(public / ".nojekyll").touch()
