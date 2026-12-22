const ink = '#101934', cream = '#fff2d1', gold = '#ffbc36', red = '#f23d35';
const clamp = n => Math.max(0, Math.min(1, n));
const ease = n => 1 - (1 - clamp(n)) ** 3;

// One timeline for both outputs. All dimensions here are in design units.
export function drawNews(c, seconds, subtitle = '') {
  if (seconds < 0 || seconds >= 4) return;
  const { width, height } = c.canvas;
  const portrait = height > width;
  const scale = Math.min(width / 1000, height / 1040);
  const w = width / scale, h = height / scale;
  c.save();
  c.translate(width / 2, height / 2);
  c.scale(scale, scale);
  const box = (x,y,a,b,color,r=0) => {
    c.fillStyle = color;
    c.beginPath(); c.roundRect(x,y,a,b,r); c.fill();
  };
  const word = (s,y,size,color,max=930) => {
    c.fillStyle = color;
    c.font = '1000 ' + size + 'px "Arial Black", system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText(s,0,y,max);
  };
  const t = seconds;
  const reveal = ease(t/.38), exit = clamp((t-3.54)/.46) ** 2;
  c.beginPath(); c.rect(-w/2, -h/2+h*exit, w, h*(reveal-exit)); c.clip();
  box(-w/2,-h/2,w,h,ink);
  c.save();
  c.rotate(-.18);
  for(let n=-16;n<=16;n++) box(-1500,n*98+(t*48)%98,3000,2,'#223253');
  c.restore();
  for(const side of [-1,1]) {
    const y = side*(h/2-54);
    box(-w/2,y-28,w,56,side>0 ? gold : red);
    for(let i=-4;i<=4;i++){
      c.save(); c.translate(i*486-side*(t*84%486),y);
      word('✦   P O T A J E   C A R C E L A R I O',9,24,side>0?ink:cream,443);
      c.restore();
    }
  }
  c.translate(0,portrait ? -40 : 0);
  c.save();
  c.translate(0,(portrait ? -285 : -181)+500*(1-ease((t-.12)/.48)));
  const k = (portrait?1.4:1) * (.92+.08*ease(t));
  c.scale(k,k);
  c.rotate(.04*Math.sin(t*5));
  // A spinning globe comes to a boil.
  c.save();
  c.beginPath(); c.rect(-145,-155,290,160); c.clip();
  c.beginPath(); c.arc(0,-12,137,0,2*Math.PI); c.clip();
  box(-140,-150,280,280,gold);
  c.lineWidth=5; c.strokeStyle='#cc642c';
  for(let i=0;i<8;i++){
    c.beginPath(); c.ellipse(0,-12,137*Math.abs(Math.sin(i*Math.PI/8+t)),137,0,0,2*Math.PI); c.stroke();
  }
  for(let i=-2;i<=2;i++) box(-140,-12+i*44,280,5,'#cc642c');
  c.restore();
  box(-193,3,386,28,cream,14);
  box(-154,-7,308,119,ink,[6,6,82,82]);
  box(-145,0,290,101,red,[4,4,74,74]);
  box(-158,-9,316,18,cream,9);
  for(const x of [-46,46]) box(x-10,29,20,31,ink,10);
  c.beginPath(); c.arc(0,48,19,0,Math.PI); c.lineWidth=8; c.strokeStyle=ink; c.stroke();
  c.save();
  const pop = ease((t-.48)/.36);
  c.translate(0,-24-132*pop+6*Math.sin(9*t)); c.rotate(-.14*pop);
  box(-147,-25,294,33,cream,[32,32,3,3]); box(-31,-47,62,24,red,10);
  c.restore();
  c.restore();
  c.save();
  c.translate(-w*(1-ease((t-.34)/.47)),portrait?49:0);
  c.rotate(-.048);
  word('POTAJE',114,219,red,850);
  word('POTAJE',101,219,cream,850);
  c.translate(w*(1-ease((t-.57)/.43)),0);
  box(-373,133,746,191,red,10);
  word('NEWS',294,212,cream,695);
  c.restore();
  if(subtitle && t>1.05){
    c.globalAlpha=clamp((t-1.05)*4);
    word(subtitle,portrait?502:398,36,gold,880);
  }
  c.restore();
}

export function introSettings(scene, episode, fallback = '') {
  const text = value => typeof value === 'string' ? value.trim().slice(0,48) : '';
  return {
    enabled: episode?.intro === 'on' || (episode?.intro !== 'off' && scene?.intro === true),
    subtitle: text(episode?.subtitle) || text(scene?.subtitle) || text(fallback)
  };
}

export function introClock(seconds) {
  const value=Math.max(0,Math.ceil(seconds));
  return String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');
}
export function drawIntro(ctx,elapsed,subtitle,seconds=0) {
  if (!seconds) return drawNews(ctx,elapsed,subtitle);
  if (elapsed<0 || elapsed>=seconds) return;
  const {width,height}=ctx.canvas;
  const size=Math.min(width*.15,height*.13);
  ctx.save();
  try {
    ctx.fillStyle=ink;
    ctx.fillRect(0,0,width,height);
    ctx.translate(width*.16,height*.025);
    ctx.scale(.68,.68);
    drawNews(ctx,1.8+Math.sin(elapsed)*.5,subtitle);
  } finally {ctx.restore();}
  ctx.save();
  try {
    ctx.textAlign='center';
    ctx.fillStyle=cream;
    ctx.font='700 '+size*.25+'px system-ui';
    ctx.fillText('COMENZAMOS EN',width/2,height*.75,width*.9);
    ctx.fillStyle=gold;
    ctx.font='bold '+size+'px monospace';
    ctx.fillText(introClock(seconds-elapsed),width/2,height*.75+size*1.15,width*.9);
  } finally {ctx.restore();}
}

export function introPreview() {
  const dialog = document.querySelector('#intro-dialog');
  const canvas = document.querySelector('#intro-canvas');
  const context = canvas.getContext('2d');
  let animation, subtitle, seconds;
  function play(vertical) {
    cancelAnimationFrame(animation);
    canvas.width = vertical ? 360 : 640;
    canvas.height = vertical ? 640 : 360;
    const start = performance.now();
    function frame(now) {
      const t = (now-start)/1000;
      context.fillStyle = '#101934';
      context.fillRect(0,0,canvas.width,canvas.height);
      drawIntro(context,t >= (seconds||4) ? (seconds?seconds-.01:2) : t,subtitle,seconds);
      if (dialog.open && t < (seconds||4)) animation = requestAnimationFrame(frame);
    }
    frame(start);
  }
  document.querySelector('#intro-horizontal').onclick = () => play(false);
  document.querySelector('#intro-vertical').onclick = () => play(true);
  document.querySelector('#intro-close').onclick = () => dialog.close();
  dialog.onclose = () => cancelAnimationFrame(animation);
  return (text,duration=0) => {
    seconds = duration;
    subtitle = text;
    dialog.showModal();
    play(false);
  };
}
