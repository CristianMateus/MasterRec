// Runs inside the temporary Edge page, using the same canvas renderer as the program.
export async function checkDancers() {
  const { createFollowerAlerts } = await import('/follower-alerts.mjs');
  const { dancerTheme, dancerFrame } = await import('/alert-dancers.mjs');
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const sheet = document.createElement('canvas');
  sheet.width = 1080;
  sheet.height = 660;
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#283044';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  const cases = [[undefined, 'follow'], ['Rosa', 'rose'], ['Corazón', 'heart'],
    ['Caja de regalo', 'gift'], ['Monedas', 'coins'], ['Estrella', 'dance']];
  const rows = cases.map(([giftName, theme], i) => {
    const alerts = createFollowerAlerts({ gifts: !!giftName });
    const event = { type: i ? 'tiktok' : 'kick', name: 'Nora', giftName, count: 3, demo: true };
    check(dancerTheme(event) === theme, theme);
    check(alerts.push(event), 'enqueue');
    if (!i) check(!alerts.push(event), 'duplicate follow');
    return alerts;
  });
  const start = performance.now();
  rows.forEach((alerts, i) => {
    check(alerts.tick(start), 'missing sound cue');
    check(!alerts.tick(start + 960), 'duplicate sound cue');
    alerts.draw(ctx, i % 2 * 540, Math.floor(i / 2) * 220, 540, 220, {});
  });
  const calls = [];
  const spy = { globalAlpha: 1, save() {}, restore() {}, drawImage(...args) { calls.push(args); } };
  for (const [w, h] of [[1920,1080], [1080,1920]]) {
    for (const size of [0,64,96,128]) {
      for (const alerts of rows) {
        calls.length = 0;
        alerts.draw(spy, 0, 0, w, h, {}, false, size);
        check(calls.length === (size ? 2 : 1), 'visibility');
        for (const [,x,y,width,height] of calls)
          check(x >= 0 && y >= -1e-6 && x+width <= w+1e-6 && y+height <= h+1e-6, 'bounds');
        const [, ,top, ,height] = calls[0];
        if (size) check(calls[1][2]+calls[1][4] <= top + height*16/148 + 1e-6, 'card overlap');
      }
    }
  }
  for (const [,theme] of cases) {
    const sprite = dancerFrame(theme, 0);
    check(sprite === dancerFrame(theme, 800), 'uncached loop');
    check(sprite !== dancerFrame(theme, 200), 'static sprite');
  }
  calls.length = 0;
  for (const alerts of rows) {
    check(!alerts.tick(start + 5500), 'unexpected next cue');
    alerts.draw(spy, 0, 0, 640, 240, {});
  }
  check(!calls.length, 'animation after expiry');
  return sheet.toDataURL();
}
