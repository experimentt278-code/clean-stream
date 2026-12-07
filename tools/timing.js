const puppeteer=require('puppeteer-core');const path=require('path');
(async()=>{
 const t0=Date.now();
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
 const p=await b.newPage();
 p.on('pageerror',e=>console.log('[pageerror]',e.message));
 p.on('requestfailed',r=>console.log('[reqfail]',r.url(),r.failure()&&r.failure().errorText));
 await p.goto('http://127.0.0.1:8766/',{waitUntil:'domcontentloaded'});
 await p.waitForFunction('window.__app && window.__app.ready===true',{timeout:90000});
 console.log('ready ms',Date.now()-t0);
 const t1=Date.now();
 const r=await p.evaluate(async()=>{
   const blob=await fetch('samples/plastic_Plastic_649.jpg').then(r=>r.blob());
   const bm=await createImageBitmap(blob);
   const s=performance.now(); const res=await window.__app.classify(bm); const e=performance.now();
   return {material:res.material,conf:res.conf,ms:Math.round(e-s)};
 });
 console.log('classify',JSON.stringify(r),'total ms',Date.now()-t1);
 await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
