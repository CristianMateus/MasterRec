// Shared by the two local servers. No application state or animation loop.
const colors = { pink: '#ff2799', blue: '#009fff', purple: '#a34aff', red: '#ff2639', warm: '#ffdcac' };
const fonts = { round: '"Trebuchet MS", sans-serif', script: '"Segoe Script", cursive',
  mono: 'Consolas, monospace', classic: 'Georgia, serif' };
export const neonDefaults = {
  text: '@usuario', preset: 'pink', color: colors.pink, font: 'round', thickness: 4,
  brightness: 90, frame: true, power: true, flicker: false, pulse: false
};

// Keep expensive shadows out of the frame loop. Keys survive cloned program boxes.
const sprites = new Map();
function tubes(text, font, thickness, frame, color) {
  const key = JSON.stringify([text, font, thickness, frame, color]);
  if (sprites.has(key)) {
    const sprite = sprites.get(key);
    sprites.delete(key);
    sprites.set(key, sprite);
    return sprite;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 360;
  const c = canvas.getContext('2d');
  c.font = '150px ' + (Object.hasOwn(fonts, font) ? fonts[font] : fonts.round);
  c.lineJoin = 'round';
  const m = c.measureText(text);
  const width = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const scale = Math.min(1, 950 / Math.max(1, width), 144 / Math.max(1, height));
  const tube = Math.max(1, Math.min(9, Number(thickness) || 4));
  c.beginPath();
  c.roundRect(72, 72, 1056, 216, 54);
  function stroke(ink, size, blur) {
    c.strokeStyle = ink;
    c.shadowColor = color;
    c.shadowBlur = blur;
    c.lineWidth = size;
    if (frame) c.stroke();
    c.save();
    c.translate(600, 180);
    c.scale(scale, scale);
    c.strokeText(text, m.actualBoundingBoxLeft - width / 2, m.actualBoundingBoxAscent - height / 2);
    c.restore();
  }
  stroke(color, tube * 2.4, 36);
  stroke(color, tube * 2, 16);
  stroke(color, tube * 1.6, 7);
  stroke('#fffafc', tube * .72, 0);
  if (sprites.size >= 10) sprites.delete(sprites.keys().next().value);
  sprites.set(key, canvas);
  return canvas;
}

export function drawNeon(ctx, data, x, y, w, h, now) {
  const { text, power, brightness, pulse, flicker, preset, font, thickness, frame, color } = data;
  if (!power || !brightness || typeof text !== 'string' || !text.trim() || !(w > 0 && h > 0)) return;
  const rgb = preset === 'rgb';
  const ink = rgb ? '#ff2020' : /^#[a-f0-9]{6}$/i.test(color) ? color : colors.pink;
  const sprite = tubes(text.trim().slice(0, 100), font, thickness, frame, ink);
  const time = now || 0;
  const phase = time % 6700;
  const dim = flicker && (phase < 65 || (phase > 150 && phase < 200));
  ctx.save();
  try {
    ctx.globalAlpha *= Math.min(1, Math.max(0, brightness / 100)) *
      (pulse ? .88 + .12 * Math.sin(time / 620) : 1) * (dim ? .42 : 1);
    if (rgb) ctx.filter = 'hue-rotate(' + (time / 32 % 360) + 'deg) saturate(180%)';
    ctx.drawImage(sprite, x, y, w, h);
  } finally { ctx.restore(); }
}

export function neonEditor(panel, change, english = false) {
  const fields = new Map();
  const t = (es, en) => english ? en : es;
  function field(key, title, type, options) {
    const label = document.createElement('label');
    const input = document.createElement(type === 'select' ? 'select' : 'input');
    input.dataset.neon = key;
    if (type === 'select') {
      for (const [value, name] of Object.entries(options)) input.add(new Option(name, value));
    } else {
      input.type = type;
      Object.assign(input, options);
    }
    if (type === 'checkbox') label.append(input, title);
    else label.append(title, input);
    panel.append(label);
    fields.set(key, input);
    input.oninput = () => {
      const value = type === 'checkbox' ? input.checked : type === 'range' ? input.valueAsNumber : input.value;
      const patch = { [key]: value };
      if (key === 'preset' && colors[value]) patch.color = fields.get('color').value = colors[value];
      if (key === 'color') patch.preset = fields.get('preset').value = 'custom';
      change(patch, input);
    };
  }
  field('text', t('Texto', 'Text'), 'text', { maxLength: 100, placeholder: '@usuario' });
  field('preset', t('Estilo', 'Preset'), 'select', {
    pink: t('Rosa neón', 'Neon pink'), blue: t('Azul eléctrico', 'Electric blue'),
    purple: t('Morado', 'Purple'), red: t('Rojo', 'Red'), warm: t('Blanco cálido', 'Warm white'),
    rgb: t('RGB animado', 'Animated RGB'), custom: t('Personalizado', 'Custom')
  });
  field('color', 'Color', 'color');
  field('font', t('Tipografía', 'Font'), 'select', { round: 'Trebuchet', script: 'Segoe Script', mono: 'Consolas', classic: 'Georgia' });
  field('thickness', t('Grosor', 'Thickness'), 'range', { min: 1, max: 9 });
  field('brightness', t('Brillo', 'Brightness'), 'range', { min: 0, max: 100 });
  field('power', t('Encendido', 'Power'), 'checkbox');
  field('frame', t('Marco', 'Frame'), 'checkbox');
  field('pulse', t('Pulso suave', 'Soft pulse'), 'checkbox');
  field('flicker', t('Parpadeo', 'Flicker'), 'checkbox');
  return data => {
    panel.hidden = !data;
    if (!data) return;
    for (const [key, input] of fields) {
      const value = data[key] ?? neonDefaults[key];
      if (input.type === 'checkbox') input.checked = value;
      else if (input.value !== String(value)) input.value = value;
    }
  };
}
