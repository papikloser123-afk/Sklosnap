
const express = require("express");
const app = express();

const page = `<!doctype html>
<html lang="cs">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>SkloSnap 2.0</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#101820;color:#eef3f6;font:16px system-ui,sans-serif}
main{max-width:760px;margin:auto;padding:22px}
.panel{background:#1b2933;border:1px solid #344650;border-radius:16px;padding:18px;margin:14px 0}
h1{margin:0 0 8px}
p{color:#bdcbd2;line-height:1.5}
input,button{font:inherit;border-radius:10px;padding:12px;width:100%;margin:7px 0}
input{background:#0e171d;color:white;border:1px solid #52636d}
button{border:0;background:#64d5b0;color:#09221b;font-weight:700}
button:disabled{opacity:.5}
#status{white-space:pre-wrap;color:#b9e8d8}
.result{line-height:1.6}
.muted{font-size:13px;color:#aab8bf}
a{color:#64d5b0}
</style>
</head>
<body>
<main>
<h1>SkloSnap 2.0</h1>
<p>Bez API klíče. Rozpoznávání fotografií přímo v telefonu.</p>

<section class="panel">
<label>Fotografie předmětu (1–3)</label>
<input id="photos" type="file" accept="image/*" capture="environment" multiple>
<label>Výrobce (nepovinné)</label>
<input id="maker" placeholder="Např. Moser">
<button id="go">Rozpoznat předmět</button>
<div id="status">AI model se načte při prvním použití.</div>
</section>

<section class="panel" id="output" hidden>
<h2>Výsledek analýzy</h2>
<div id="result" class="result"></div>
</section>

<section class="panel">
<h3>Uložené položky</h3>
<div id="saved"></div>
</section>

<script type="module">
import { pipeline }
from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

const $=s=>document.querySelector(s);
const saved=JSON.parse(localStorage.getItem('sklosnap_items')||'[]');
let classifier=null;

function esc(s){
return String(s??'').replace(/[&<>"']/g,c=>({
'&':'&amp;','<':'&lt;','>':'&gt;',
'"':'&quot;',"'":'&#39;'
}[c]));
}

function render(){
$('#saved').innerHTML=saved.length?
saved.map((x,i)=>\`
<p><b>\${esc(x.name)}</b><br>
\${esc(x.price)}
<button style="width:auto" data-delete="\${i}">Smazat</button>
</p>\`).join(''):'Zatím zde nic není.';
}

$('#saved').addEventListener('click',e=>{
const i=e.target.dataset.delete;
if(i===undefined)return;
saved.splice(Number(i),1);
localStorage.setItem('sklosnap_items',JSON.stringify(saved));
render();
});

$('#go').onclick=async()=>{
const files=[...$('#photos').files].slice(0,3);
if(!files.length){
$('#status').textContent='Nejdříve vyber fotografii.';
return;
}

$('#go').disabled=true;
$('#status').textContent='Připravuji AI model...';

try{
if(!classifier){
classifier=await pipeline(
'image-classification',
'onnx-community/mobilenet_v2_1.0_224'
);
}

const results=[];

for(let i=0;i<files.length;i++){
$('#status').textContent=
'Analyzuji fotografii '+(i+1)+' z '+files.length+'...';

const url=URL.createObjectURL(files[i]);
const img=new Image();

try{
await new Promise((resolve,reject)=>{
img.onload=resolve;
img.onerror=reject;
img.src=url;
});

const predictions=await classifier(url);
results.push(predictions);
}finally{
URL.revokeObjectURL(url);
}
}

const predictions=results[0];
if(!predictions?.length)throw Error('AI nic nerozpoznala.');

const best=predictions[0];
const maker=$('#maker').value.trim();
const name=best.label;
const confidence=Math.round(best.score*100);

const query=encodeURIComponent(
(maker?maker+' ':'')+name
);

const item={
name:name,
price:'Cena zatím neověřena',
date:new Date().toLocaleDateString('cs-CZ')
};

$('#output').hidden=false;

$('#result').innerHTML=\`
<p><b>Rozpoznaný předmět:</b> \${esc(name)}</p>
<p><b>Pravděpodobnost modelu:</b> \${confidence}%</p>
<p><b>Výrobce:</b> \${maker?esc(maker):'Nepodařilo se určit'}</p>
<p><b>Materiál:</b> Nelze spolehlivě určit</p>
<p><b>Orientační cena:</b> Zatím nezjištěna</p>
<h3>Další možnosti rozpoznání</h3>
\${predictions.slice(1,5).map(x=>\`
<p>\${esc(x.label)} – \${Math.round(x.score*100)} %</p>
\`).join('')}
<p><a target="_blank" rel="noopener"
href="https://www.google.com/search?q=\${query}">
Vyhledat podobné výrobky a ceny
</a></p>
<p class="muted">
Model rozpoznává obecné obrazové kategorie.
Výsledek není potvrzením výrobce ani skutečné tržní ceny.
</p>
\`;

saved.unshift(item);
localStorage.setItem('sklosnap_items',JSON.stringify(saved));
render();

$('#status').textContent='Analýza dokončena.';
}catch(e){
console.error(e);
$('#status').textContent='Chyba: '+e.message+
'\\nZkontroluj internetové připojení a zkus to znovu.';
}finally{
$('#go').disabled=false;
}
};

render();
</script>
</main>
</body>
</html>`;

app.get("/",(req,res)=>res.type("html").send(page));
app.get("/api/health",(req,res)=>res.json({ok:true,ai:"browser"}));

const port=process.env.PORT||3000;
app.listen(port,()=>console.log("SkloSnap běží na portu "+port));
