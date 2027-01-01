const express = require("express");
const multer = require("multer");
const app = express();
const upload = multer({storage: multer.memoryStorage(), limits:{fileSize:12*1024*1024, files:3}});

const page = `<!doctype html>
<html lang="cs">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>SkloSnap – identifikace předmětů</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#101820;color:#eef3f6;font:16px system-ui,sans-serif}
main{max-width:760px;margin:auto;padding:22px}.panel{background:#1b2933;border:1px solid #344650;border-radius:16px;padding:18px;margin:14px 0}
h1{margin:0 0 8px}p{color:#bdcbd2;line-height:1.5}input,button,textarea{font:inherit;border-radius:10px;padding:12px;width:100%;margin:7px 0}
input,textarea{background:#0e171d;color:white;border:1px solid #52636d}button{border:0;background:#64d5b0;color:#09221b;font-weight:700}
button:disabled{opacity:.5}#status{white-space:pre-wrap;color:#b9e8d8}.result{line-height:1.55}.muted{font-size:13px;color:#aab8bf}
</style></head>
<body><main>
<h1>SkloSnap</h1><p>Vyfoť nebo nahraj předmět. AI se pokusí určit, co to je, výrobce a orientační cenu.</p>
<section class="panel">
<label for="photos">Fotografie předmětu (1–3)</label>
<input id="photos" type="file" accept="image/*" capture="environment" multiple>
<label for="maker">Výrobce (nepovinné)</label><input id="maker" placeholder="Např. Moser">
<button id="go">Rozpoznat předmět</button><div id="status"></div>
</section>
<section class="panel" id="output" hidden><h2>Výsledek analýzy</h2><div id="result" class="result"></div><p class="muted">Cena je orientační odhad AI, nikoli ověřená prodejní cena.</p></section>
<section class="panel"><h3>Uložené položky</h3><div id="saved"></div></section>
<script>
const $=s=>document.querySelector(s);
const saved=JSON.parse(localStorage.getItem('sklosnap_items')||'[]');
function render(){ $('#saved').innerHTML=saved.length?saved.map((x,i)=>\`<p><b>\${esc(x.name||'Neurčený předmět')}</b><br>\${esc(x.price||'Cena nezjištěna')} <button style="width:auto;padding:6px 10px" onclick="removeItem(\${i})">Smazat</button></p>\`).join(''):'Zatím zde nic není.'}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
window.removeItem=i=>{saved.splice(i,1);localStorage.setItem('sklosnap_items',JSON.stringify(saved));render()};
$('#go').onclick=async()=>{
 const files=[...$('#photos').files].slice(0,3);if(!files.length){$('#status').textContent='Nejdříve vyber alespoň jednu fotografii.';return}
 $('#go').disabled=true;$('#status').textContent='Analyzuji fotografie… může to chvíli trvat.';
 try{const fd=new FormData();files.forEach(f=>fd.append('photos',f));fd.append('maker',$('#maker').value);
 const r=await fetch('/api/identify',{method:'POST',body:fd});const data=await r.json();if(!r.ok)throw Error(data.error||'Analýza se nezdařila.');
 $('#output').hidden=false;$('#result').innerHTML=\`<p><b>Název:</b> \${esc(data.name)}</p><p><b>Výrobce:</b> \${esc(data.manufacturer)}</p><p><b>Období:</b> \${esc(data.period)}</p><p><b>Materiál:</b> \${esc(data.material)}</p><p><b>Orientační cena:</b> \${esc(data.price_estimate)}</p><p><b>Stav:</b> \${esc(data.condition)}</p><p><b>Popis:</b> \${esc(data.description)}</p><p><b>Jistota:</b> \${esc(data.confidence)}</p>\`;
 const item={name:data.name,price:data.price_estimate};saved.unshift(item);localStorage.setItem('sklosnap_items',JSON.stringify(saved));render();$('#status').textContent='Hotovo. Výsledek byl uložen v tomto prohlížeči.';
 }catch(e){$('#status').textContent='Chyba: '+e.message+'\\nZkontroluj, zda je server správně nastaven.'}finally{$('#go').disabled=false}
};
render();
</script></main></body></html>`;

app.get("/", (req,res)=>res.type("html").send(page));
app.get("/api/health",(req,res)=>res.json({ok:true}));
app.post("/api/identify",upload.array("photos",3),async(req,res)=>{
  try{
    if(!process.env.GEMINI_API_KEY) return res.status(503).json({error:"Na serveru zatím není nastaven AI klíč."});
    if(!req.files?.length) return res.status(400).json({error:"Nebyla nahrána fotografie."});
    const maker=String(req.body.maker||"").slice(0,200);
    const parts=[{text:`Analyzuj fotografie předmětu. Dodatečný údaj o výrobci: ${maker||"neuveden"}. Odpověz pouze validním JSON objektem s poli name, manufacturer, period, material, price_estimate, condition, description, confidence. U ceny uveď orientační rozpětí a měnu CZK, nebo napiš nelze spolehlivě odhadnout. Nezaměňuj odhad za ověřenou prodejní cenu. Pokud identifikace není jistá, výslovně to uveď.`}];
    for(const f of req.files) parts.push({inline_data:{mime_type:f.mimetype,data:f.buffer.toString("base64")}});
    const url=`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
    const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contents:[{parts}],generationConfig:{responseMimeType:"application/json"}})});
    const payload=await response.json();
    if(!response.ok) return res.status(502).json({error:payload.error?.message||"AI služba vrátila chybu."});
    const raw=payload.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("")||"{}";
    res.json(JSON.parse(raw));
  }catch(e){res.status(500).json({error:"Analýzu se nepodařilo dokončit: "+e.message});}
});
const port=process.env.PORT||3000;
app.listen(port,()=>console.log("SkloSnap běží na portu "+port));
