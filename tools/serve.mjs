import http from 'node:http'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('..',import.meta.url))
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.glb':'model/gltf-binary'}
const port=Number(process.env.PORT||8732)
http.createServer(async(req,res)=>{
 try{
  const raw=decodeURIComponent(new URL(req.url,'http://127.0.0.1/').pathname)
  const target=path.resolve(root,'.'+(raw==='/'?'/index.html':raw))
  const rel=path.relative(root,target)
  const type=mime[path.extname(target)]
  if(!type||rel.startsWith('..')||path.isAbsolute(rel)||!['GET','HEAD'].includes(req.method))throw Error()
  const content=await readFile(target)
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','Content-Length':content.length})
  res.end(req.method==='HEAD'?undefined:content)
 }catch{res.writeHead(404);res.end()}
}).listen(port,'127.0.0.1',()=>console.log('Breakwater   http://127.0.0.1:'+port+'/'))
