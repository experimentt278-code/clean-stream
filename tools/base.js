const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
 const p=await b.newPage();
 await p.setViewport({width:430,height:900,deviceScaleFactor:2});
 p.on('error',e=>console.log('[crash]',e.message));
 await p.setContent('<h1 style="font-family:sans-serif">hello</h1>');
 await p.screenshot({path:'/downloads/cleanstream/shots/base.png'});
 console.log('baseline ok');
 const mem = await p.evaluate(()=>performance.memory? {used:Math.round(performance.memory.usedJSHeapSize/1e6)}:null);
 console.log('mem',JSON.stringify(mem));
 await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
