import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const [, , output, ffmpeg] = process.argv;
const browser = await chromium.launch({ channel:'msedge', headless:true });
try {
  const page = await browser.newPage();
  const code = await readFile(new URL('../web/potaje-news.mjs',import.meta.url),'utf8');
  await page.evaluate(async code => {
    window.news = await import(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));
  },code);
  for (const [name,w,h] of [['horizontal',1280,720],['vertical',720,1280]]) {
    const encoder = spawn(ffmpeg,['-loglevel','error','-f','image2pipe','-framerate','30','-i','-','-an','-pix_fmt','yuv420p','-c:v','libx264','-crf','16','-movflags','+faststart','-y',join(output,'Potaje-News-'+name+'.mp4')],{windowsHide:true,stdio:['pipe','ignore','inherit']});
    const done = once(encoder,'close');
    for(let i=0;i<120;i++){
      const png = await page.evaluate(([w,h,t])=>{
        const canvas=document.createElement('canvas');
        canvas.width=w;canvas.height=h;
        const c=canvas.getContext('2d');
        c.fillStyle='#101934';c.fillRect(0,0,w,h);
        window.news.drawNews(c,t);
        return canvas.toDataURL().split(',')[1];
      },[w,h,i/30]);
      const data=Buffer.from(png,'base64');
      if(i===62) await writeFile(join(output,name+'.png'),data);
      if(!encoder.stdin.write(data)) await once(encoder.stdin,'drain');
    }
    encoder.stdin.end();
    if ((await done)[0]!==0) throw Error(name);
  }
} finally { await browser.close(); }
