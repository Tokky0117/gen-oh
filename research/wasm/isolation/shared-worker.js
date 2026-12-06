self.onmessage=({data})=>{
  try{
    const view=new Int32Array(data);
    const previous=Atomics.add(view,0,1);
    self.postMessage({isolated:self.crossOriginIsolated===true,sharedMemory:typeof SharedArrayBuffer==='function',previous,value:Atomics.load(view,0)});
  }catch(error){self.postMessage({error:String(error)});}
};
