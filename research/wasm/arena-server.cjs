// Private research server. Never published or bound to a public interface.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {build}=require('../shogi/arena/build.cjs');
const dir=path.resolve(process.argv[2]),port=Number(process.argv[3]||18766);
assert(Number.isInteger(port)&&port>=1024&&port<=65535);
const pkg=JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8'));
assert.equal(pkg.version,'1.1.12');
const files=new Map([
 ['/stockfish.js',path.join(dir,'stockfish.js')],
 ['/stockfish.wasm',path.join(dir,'stockfish.wasm')],
 ['/stockfish.worker.js',path.join(dir,'stockfish.worker.js')],
 ['/teacher-client.js',path.join(__dirname,'teacher-client.js')]
]);
const page=build(true,'wasm');
http.createServer((req,res)=>{
 if(req.headers.host!=='127.0.0.1:'+port||req.method!=='GET'){res.writeHead(403);return res.end();}
 const url=new URL(req.url,'http://127.0.0.1');
 const headers={'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp','Cross-Origin-Resource-Policy':'same-origin','Cache-Control':'no-store'};
 if(url.pathname==='/'){res.writeHead(200,{...headers,'Content-Type':'text/html; charset=utf-8'});return res.end(page);}
 if(!files.has(url.pathname)){res.writeHead(404);return res.end();}
 res.writeHead(200,{...headers,'Content-Type':url.pathname.endsWith('.wasm')?'application/wasm':'text/javascript'});
 fs.createReadStream(files.get(url.pathname)).on('error',()=>res.destroy()).pipe(res);
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
