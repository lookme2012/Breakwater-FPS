import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import * as esbuild from 'esbuild'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const {outputFiles}=await esbuild.build({entryPoints:['src/main.js'],format:'iife',minify:true,bundle:true,platform:'browser',target:'es2021',write:false,legalComments:'inline'})
const html=fs.readFileSync('index.html','utf8')
const css=fs.readFileSync('src/style.css','utf8')
const assets={}
for(const a of fs.readdirSync('assets')){
 if(!/\.(webp|glb|png)$/.test(a)||a.startsWith('stone'))continue
 const mime={'.png':'image/png','.webp':'image/webp','.glb':'model/gltf-binary'}[path.extname(a)]
 assets[a]=[mime,fs.readFileSync(path.join('assets',a)).toString('base64')]
}
const embedded='(()=>{const data='+JSON.stringify(assets)+';const urls={};window.BW_ASSET=(file)=>{if(urls[file])return urls[file];let [type,b64]=data[file],raw=atob(b64);const b=new Uint8Array(raw.length);for(let i=0;i<b.length;i++)b[i]=raw.charCodeAt(i);delete data[file];return urls[file]=URL.createObjectURL(new Blob([b],{type}))}})();'
const license=fs.readFileSync(new URL('../LICENSE',import.meta.resolve('three')),'utf8')
const projectLicense=fs.readFileSync('LICENSE','utf8')
const app=html.replace(/<link rel="stylesheet"[^>]*>[\s\S]*?<\/script>/,()=>'<style>'+css+'</style>')
 .replace('<script type="module" src="./src/main.js"></script>',()=>'<script>'+embedded+'\n'+outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>\n<!-- Breakwater | https://github.com/lookme2012/Breakwater-FPS\n'+projectLicense+'\nThree.js\n'+license+'\nCC0 models and textures from Poly Haven. See CREDITS.md.\nNVIDIA SimReady, CC BY 4.0 https://creativecommons.org/licenses/by/4.0/\nhttps://huggingface.co/datasets/nvidia/simready-assets\nModified meshes (simplified, recolored and converted to GLB) cabinet_drum_flammable_a02, construction_fireSafetyPoint_trolley_a01, barrier_fence_metal_a02.\n-->')
fs.writeFileSync('断潮行动.html',app)
console.log('Offline release',Object.keys(assets).length,'assets,',Math.round(Buffer.byteLength(app)/1048576*10)/10,'MiB')
