const s=require('sharp'),O=__dirname+'/../../public/img/hop-qua/',N=440;require('fs').mkdirSync(O,{recursive:true});
(async()=>{for(const m of [1,2,3]){const f=i=>`ra/${m}-${String(i).padStart(2,'0')}.png`;
const im=await Promise.all([...Array(30)].map((_,i)=>s(f(i)).resize(N,N,{kernel:'lanczos3'}).png().toBuffer()));
await s({create:{width:N*6,height:N*5,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(im.map((input,i)=>({input,left:(i%6)*N,top:Math.floor(i/6)*N}))).webp({quality:72,alphaQuality:80,effort:6}).toFile(O+m+'.webp');
await s(f(5)).resize(360,360).webp({quality:80}).toFile(O+m+'-0.webp');await s(f(29)).resize(N,N).webp({quality:82}).toFile(O+m+'-mo.webp')}})()
