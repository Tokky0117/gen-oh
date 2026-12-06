// Private research runner only; the teacher executable is never served.
const assert=require('node:assert/strict');
const fs=require('node:fs'),http=require('node:http'),{createHash}=require('node:crypto');
const {Fairy}=require('../fairy.cjs');
const {initial,legal,advance,usi,sfen}=require('../engine.cjs');
const {build}=require('./build.cjs');
const sha='41b8b4d539adfd9924929ee4a948d1a37dd1e9beaa535a811cb5e7fee9e4cb99';
async function main(){
  const executable=process.argv[2];assert(executable,'Usage: server.cjs FAIRY [PORT]');
  assert.equal(createHash('sha256').update(fs.readFileSync(executable)).digest('hex'),sha);
  const port=Number(process.argv[3]||8765);
  assert(Number.isInteger(port)&&port>=1024&&port<=65535);
  const origin='http://127.0.0.1:'+port;
  const page=build(true),fairy=new Fairy(fs.realpathSync(executable));
  try{await fairy.setup();}catch(e){fairy.close();throw e;}
  let busy=false;
  const server=http.createServer(async(req,res)=>{
    const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
    if(req.headers.host!=='127.0.0.1:'+port)return json(403,{error:'Invalid host'});
    if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(page);}
    if(req.method!=='POST'||req.url!=='/api/teacher')return json(404,{error:'Not found'});
    if(req.headers.origin!==origin||!req.headers['content-type']?.startsWith('application/json'))return json(403,{error:'Invalid origin'});
    if(busy)return json(409,{error:'教師AIが別の要求を処理中です'});
    busy=true;
    try{
      let body='';
      for await(const chunk of req){body+=chunk;if(body.length>16000)throw Error('Request too large');}
      const {moves}=JSON.parse(body);
      assert(Array.isArray(moves)&&moves.length<=512,'Invalid history');
      let state=initial();
      for(const move of moves){
        assert(typeof move==='string'&&/^(?:[1-9][a-i][1-9][a-i]\+?|[PLNSGBR]\*[1-9][a-i])$/.test(move),'Invalid move notation');
        const a=legal(state).find(a=>usi(a)===move);assert(a,'Illegal history');
        state=advance(state,a);
      }
      const actions=legal(state).map(usi);assert(actions.length,'Terminal position');
      const result=await fairy.candidates('position sfen '+sfen(state),8,state.turn,actions,3);
      assert(result.candidates.length&&result.candidates.every(c=>actions.includes(c.move)),'Illegal teacher candidate');
      json(200,result);
    }catch(e){json(400,{error:String(e.message||e)});}
    finally{busy=false;}
  });
  server.on('error',error=>{console.error(error);fairy.close();process.exitCode=1;});
  server.listen(port,'127.0.0.1',()=>console.log(origin));
  for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{fairy.close();server.close();});
}
main().catch(e=>{console.error(e);process.exitCode=1;});
