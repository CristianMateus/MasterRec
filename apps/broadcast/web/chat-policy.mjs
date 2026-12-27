// Recent IDs survive eviction from the on-screen list. For TikTok's DOM reader
// there is no stable ID, so compare a short-lived author/text fingerprint too.
const normalize = value => value.normalize('NFKC').replace(/\p{Cf}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();

export function chatGate() {
  const seen = new Map();
  const remember = (key, value) => {
    if (seen.size >= 512) seen.delete(seen.keys().next().value);
    seen.set(key, value);
  };
  return {
    reset: () => seen.clear(),
    accept(item, now = performance.now()) {
      if (item.id && now - seen.get(item.id) < 120000) return false;
      if (item.id) remember(item.id, now);
      const key = JSON.stringify([item.type, normalize(item.name).replace(/^@/, ''), normalize(item.message)]);
      const last = seen.get(key);
      if (last && now - last.time < 12000 && (!item.id || !last.id)) return false;
      remember(key, { time: now, id: item.id });
      return true;
    }
  };
}

export const phrases = ['Hola', 'Hi', 'Sí', 'No', 'Hola a todos', 'Buenas', 'Buenas noches', 'Buenos días', 'Saludos',
  'Buen directo', 'Buena partida', 'Qué buena jugada', 'Vamos', 'Grande', 'Gracias', 'GG', 'Jajaja'];
const simple = text => normalize(text).normalize('NFD').replace(/\p{M}/gu, '').replace(/^[¡!¿?., ]+|[¡!¿?., ]+$/g, '');
const approved = new Map(phrases.map(text => [simple(text), text]));

// Keep the fixed phrase mode separate from free text moderation.
// Compare likely pronunciations without altering the text sent to the voice.
// Keep token boundaries for short words so "vehículo" and "computadora" remain safe.
const letterNames = new Map(Object.entries({
  pe:'p', te:'t', hache:'h', eme:'m', ene:'n', erre:'r', jota:'j', de:'d', ce:'c', ele:'l', ge:'g'
}));
function disguisedInsult(key) {
  const tokens = key.replace(/[013457]/g,c=>({0:'o',1:'i',3:'e',4:'a',5:'s',7:'t'})[c])
    .match(/[a-z]+/g) ?? [];
  const spelled = tokens.map(token=>letterNames.get(token) ?? token).join(' ');
  for (const line of [tokens.join(' '),spelled]) {
    const parts = line.replace(/\by\b/g,'').replace(/h/g,'').replace(/ +/g,' ').trim();
    const joined = parts.replaceAll(' ','').replace(/(.)\1+/g,'$1');
    if (/(?<!com)pu(?:y|i)?t[ao]|mierda|pendej|marik[ao]|marica|verga|malparid|ijuepu|ijodepu|cabron|joder|mamada|chinga/.test(joined)) return true;
    if (/\b(?:c+ *u+ *l+ *o+|p+ *e+ *n+ *e+|p+ *i+ *t+ *o+|z+ *o+ *r *r+ *a+|p+ *e+ *r *r+ *a+)s?\b/.test(parts)) return true;
  }
  return false;
}

export function chatSpeech(value) {
  const text = normalize(value);
  const key = simple(text);
  const folded = key.replace(/[013457@$]/g, c => ({0:'o',1:'i',3:'e',4:'a',5:'s',7:'t','@':'a','$':'s'})[c])
    .replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
  const blocked = !key || text.length > 160 || disguisedInsult(key) || /https?:|www\.|@|[\p{L}\d]\.[a-z]{2,}|[<>]|(?:\d[\s-]*){7}/u.test(text) ||
    /mierda|(?<!com)put[ao]|pendej|marica|mariko|gonorea|hijuep|hijodepu|malparid|culiar|verga|vagina|porno|sexo|folar|chupala|mamada|cabron|carajo|joder|fuck|shit|bitch/.test(folded) ||
    /(?<![\p{L}\d])(hp|hpta|mk|hdp|culo|tetas|pito|pene|polla|coño|concha|paja|pedo|mierda|ass|dick|porn|cum|puta|gay de mierda)(?![\p{L}\d])/iu.test(text) ||
    /hpta|hpt[a-z]|mrda|mierd|marik|malpar|mamag[uv]|mamon|chinga|chingad|pinche|gonore|cojones|pajero|culer|zora|prostitut|fuk|fack|niger|fagot|suckmy|kys|matate|temato|tevoyamatar|suicid|violacion|violador|desnuda|desnudo|nudes|onlyfans|whatsap|telegram|discord\.g/.test(folded) ||
    /(?:^|\W)(?:p[\W_]*u[\W_]*t[\W_]*[ao]|c[\W_]*u[\W_]*l[\W_]*o|c[o0]ñ[o0]|idiota|imbecil|estupido|perra|zorra|maldito|bastardo|negro de mierda|retardado|maricon|hijoputa|pinga|chingar)(?:$|\W)/.test(key) ||
    /[🤬🖕🍆🍑💦🔞]|(?:\d\D*){8}|\b(?:punto|dot)\s+(?:com|net|org)\b/u.test(text);
  return { blocked, phrase: blocked ? undefined : approved.get(key) };
}

// Only use a short, filtered display name in free speech mode.
export function socialSpeech(item, names) {
  if (item.type !== 'tiktok' || (!item.follower && !item.join)) return;
  const candidate = names && filteredSpeech(item.name);
  const name = candidate && /^[a-záéíóúüñ]+(?:[ -][a-záéíóúüñ]+){0,2}$/i.test(candidate)
    && candidate.length <= 24 ? candidate : '';
  if (item.follower) return name ? '¡Nuevo seguidor! Gracias, ' + name + '.' : '¡Gracias por seguirme!';
  return name ? name + ' se unió al directo.' : '¡Te damos la bienvenida al directo!';
}

export function filteredSpeech(value) {
  if (chatSpeech(value).blocked) return;
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu, '')
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F]/gu, ' ').trim().replace(/\s+/g, ' ');
  if (chatSpeech(text).blocked || !/[a-záéíóúüñ]/i.test(text) ||
      /[^a-záéíóúüñ0-9 ¡!¿?,.:'"…-]/i.test(text) || /(.)\1{5}/i.test(text)) return;
  return text;
}
