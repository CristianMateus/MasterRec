// Each character has a coat, ear shape and a pose drawn in local pixel coordinates.
const ink = '#291d42', cream = '#fff3da', gold = '#ffcd47', pink = '#ff547f';
const characters = {
  rose: ['#ffa781', 'cat', p => {
    p(1, 0, 8, 2, ink);
    p(2, 0, 6, 1, '#43bc76');
    p(4, -2, 2, 2, '#78e176');
    p(7, -3, 5, 5, ink);
    p(8, -4, 3, 7, ink);
    p(8, -3, 3, 5, '#ed305c');
    p(7, -2, 5, 3, '#ed305c');
    p(8, -2, 2, 1, '#ffacc2');
    p(9, -1, 2, 1, '#ac1649');
  }],
  heart: ['#ffafd6', 'bunny', (p, t) => {
    for (const side of [-1, 1]) {
      const x = side * 11, y = -8 + Math.round(2 * side * Math.sin(t));
      p(x-2,y,2,1,pink); p(x+1,y,2,1,pink);
      p(x-2,y+1,5,2,pink); p(x-1,y+3,3,1,pink); p(x,y+4,1,1,pink);
      p(x-1,y+1,1,1,cream);
    }
  }],
  gift: ['#ac9aff', 'bear', p => {
    p(-5, 3, 10, 7, ink); p(-4, 4, 8, 5, pink);
    p(-5, 4, 10, 2, '#ff8e9b');
    p(-1, 3, 2, 6, gold); p(-3, 2, 2, 2, gold); p(1, 2, 2, 2, gold);
  }],
  coins: ['#71e1c6', 'cat', (p, t) => {
    for (const side of [-1, 1]) {
      const y = -3 + Math.round(6 * side * Math.cos(t)), x = 11 * side;
      p(x-3,y,6,5,ink); p(x-2,y-1,4,7,ink);
      p(x-2,y,4,5,gold); p(x-1,y+1,1,3,cream);
    }
  }],
  follow: ['#ffd578', 'bear', (p, t) => {
    const x = 10 + Math.round(2 * Math.sin(t * 2));
    p(7, 0, 4, 5, ink); p(8, 0, 2, 4, gold);
    p(x-3,-5,6,6,ink); p(x-2,-4,4,4,cream); p(x-1,-3,2,2,pink);
    p(-12,-7,5,1,gold); p(-10,-9,1,5,gold);
    p(x-2,-10,1,3,pink); p(x+1,-9,2,1,'#71e1c6');
  }],
  dance: ['#87caff', 'bunny', (p, t) => {
    const y = Math.round(2 * Math.sin(t));
    p(9,-8+y,5,2,gold); p(12,-7+y,2,5,gold); p(10,-3+y,4,3,gold);
  }]
};

export function dancerTheme(item) {
  if (!item.giftName) return 'follow';
  const name = item.giftName.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  if (/\b(rosas?|roses?)\b|🌹/u.test(name)) return 'rose';
  if (/corazon|heart|❤|💖/u.test(name)) return 'heart';
  if (/coin|moneda|🪙/u.test(name)) return 'coins';
  if (/regalo|gift|caja|box|🎁/u.test(name)) return 'gift';
  return 'dance';
}

const frames = new Map();
export function dancerFrame(theme, elapsed) {
  const frame = Math.floor(elapsed * 30 / 1000) % 24;
  const key = theme + frame;
  if (frames.has(key)) return frames.get(key);
  const canvas = new OffscreenCanvas(32, 32);
  const c = canvas.getContext('2d');
  const [coat, ears, pose] = characters[theme];
  const t = frame * Math.PI / 12;
  const sway = Math.round(2 * Math.sin(t)), hop = Math.round(2 * Math.abs(Math.sin(t)));
  function p(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  c.translate(16, 20);
  for (const s of [-1, 1]) {
    const foot = 9 - (s * sway > 0 ? hop : 0);
    p(s*4-3,foot-1,6,4,ink); p(s*4-2,foot,4,2,cream);
  }
  c.translate(sway, -hop);
  p(-6,0,12,10,ink); p(-5,1,10,8,coat); p(-3,4,6,5,cream);
  for (const s of [-1, 1]) {
    const hand = 3 + s * sway;
    p(s*7-2,hand-2,5,5,ink); p(s*7-1,hand-1,3,3,coat);
    const top = ears === 'bunny' ? -15 : -11;
    const x = s*5-2;
    p(x,top,5,-4-top,ink); p(x+1,top+1,3,-5-top,coat);
    if (ears === 'cat') p(x+1,top-1,3,1,ink);
    if (ears === 'bunny') p(x+2,top+2,1,5,'#ff87a7');
  }
  p(-8,-6,16,7,ink); p(-6,-8,12,11,ink);
  p(-7,-5,14,5,coat); p(-5,-7,10,9,coat); p(-3,-2,6,4,cream);
  for (const s of [-1, 1]) {
    p(s*4-1,-4,2,frame === 18 ? 1 : 3,ink);
    p(s*5-1,-1,2,1,pink);
  }
  p(-1,-1,2,1,ink); p(0,0,1,1,ink);
  pose(p,t);
  frames.set(key, canvas);
  return canvas;
}
