const puppeteer=require('puppeteer-core'), fs=require('fs');
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
 const p=await b.newPage();
 p.on('pageerror',e=>console.log('[err]',e.message));
 p.on('error',e=>console.log('[crash]',e.message));
 await p.goto('http://127.0.0.1:8770/',{waitUntil:'domcontentloaded'});
 await p.waitForFunction('window.__app && window.__app.ready===true',{timeout:60000});
 const t0=Date.now();
 const st=await p.evaluate(()=>window.__app.selftest());
 console.log('ms',Date.now()-t0,'allMatch',st.allMatch);
 for(const r of st.results) console.log(`${r.match?'ok  ':'DIFF'} ${r.file.slice(0,40).padEnd(40)} true=${r.trueClass.padEnd(20)} exp=${r.expected.padEnd(20)} got=${r.got.padEnd(20)} ${r.conf}`);
 fs.writeFileSync('/downloads/cleanstream/work/selftest_result.json',JSON.stringify(st,null,1));
 await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
