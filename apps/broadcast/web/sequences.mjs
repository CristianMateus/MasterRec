export const actions = {
  title: 'Cortinilla', hold: 'Título hasta continuar', wait: 'Esperar', pause: 'Esperar botón', effect: 'Animar fuente',
  dim: 'Oscurecer y bajar audio', sound: 'Reproducir y esperar sonido', bed: 'Sonido en paralelo', wheel: 'Presentar ruleta',
  spin: 'Girar y esperar resultado', result: 'Tiempo elegido en Ruleta', clear: 'Retirar ruleta', scene: 'Cambiar escena', reset: 'Restaurar efectos'
};

export const presets = {
  'Rueda de la Fortuna': [
    ['dim', '55'], ['title', '¡LA RUEDA DE LA FORTUNA!', 1600], ['wheel'], ['pause'],
    ['spin'], ['result', '', 5000], ['clear', '', 450], ['reset']
  ],
  'Apertura': [['title', '¡Comenzamos!', 2100]],
  'Suspenso': [['dim', '55'], ['title', '¿Quién ganará?', 1800]],
  'Celebración': [['title', '¡Tenemos ganador!', 2000]],
  'Pausa': [['hold', 'Ya regreso']],
  'Despedida': [['title', '¡Gracias por acompañarme!', 2400]]
};

export function newCue(name, steps) {
  return { id: crypto.randomUUID(), name, steps: steps.map(([type, value = '', ms = 600]) => ({ type, value, ms })) };
}

// Advance once per production tick, never once per canvas. A pause consumes one explicit press.
export function sequence(steps, execute, finish) {
  let index = 0, deadline = 0, paused = false, busy = false, closed = false;
  function stop(error) {
    if (closed) return;
    closed = true;
    finish(error);
  }
  function tick(now) {
    if (closed || busy || paused || now < deadline) return;
    try {
      while (index < steps.length) {
        const step = steps[index++];
        if (step.type === 'pause') {
          paused = true;
          return;
        }
        const result = execute(step, now);
        if (step.type === 'hold') {
          paused = true;
          return;
        }
        if (result?.then) {
          busy = true;
          result.then(() => { busy = false; }, stop);
          return;
        }
        if (result > 0) {
          deadline = now + result;
          return;
        }
      }
      stop();
    } catch (error) { stop(error); }
  }
  return {
    tick, stop,
    get paused() { return paused; },
    resume(now) {
      if (!paused || closed) return;
      paused = false;
      tick(now);
    }
  };
}
