// Only the paired worker can request a search or select a previously shown row.
(() => {
  const choices = new Map();
  const text = node => node?.textContent?.replace(/\s+/g,' ').trim().slice(0,120) || '';
  const visible = node => node.getClientRects().length && !node.closest('[hidden],[aria-hidden="true"]');
  const searchRows = () => [...document.querySelectorAll(
    ':is(ytmusic-search-page, ytmusic-search-page-renderer, ytmusic-browse-response) :is(ytmusic-responsive-list-item-renderer, ytmusic-card-shelf-renderer)'
  )].filter(visible);
  const normalize = value => (value || '').trim().replace(/\s+/g,' ').normalize('NFC').toLowerCase();
  const queryNow = () => location.pathname.startsWith('/search') && normalize(new URL(location.href).searchParams.get('q'));
  const searchInput = () => [...document.querySelectorAll(
    'ytmusic-search-box input, ytmusic-search-box-renderer input, ytmusic-nav-bar input[type="search"], input[role="combobox"][aria-autocomplete]'
  )].find(node => !node.disabled && visible(node));
  function track(row) {
    const anchor = row.querySelector('.title a[href*="watch?"], a.title[href*="watch?"], #title a[href*="watch?"]');
    if (!anchor) return;
    const id = new URL(anchor.href).searchParams.get('v');
    const title = text(anchor);
    const artist = text(row.querySelector('.secondary-flex-columns a, .subtitle a, .flex-columns .flex-column:nth-child(2) a')) ||
      text(row.querySelector('.secondary-flex-columns, .subtitle')).split(' • ')[0];
    if (id && title) return {id,title,artist};
  }
  async function waitFor(check, expires) {
    while (Date.now() < expires) {
      const result = check();
      if (result) return result;
      await new Promise(resolve => setTimeout(resolve,150));
    }
  }
  async function search({query,expires}) {
    choices.clear();
    const term = normalize(query);
    const before = new Map(searchRows().map(row => [row,track(row)?.id]));
    const same = queryNow() === term;
    if (!same) {
      let box = searchInput();
      if (!box) {
        document.querySelector('ytmusic-nav-bar #search-button, ytmusic-search-box #search-icon')?.click();
        box = await waitFor(searchInput,Math.min(expires,Date.now()+1800));
      }
      if (!box) return {error:'noInput'};
      box.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(box,query);
      box.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,data:query,inputType:'insertText'}));
      await new Promise(resolve => setTimeout(resolve,250));
      if (normalize(box.value) !== term || Date.now() >= expires) return {error:'changed'};
      if (queryNow() !== term) {
        for (const type of ['keydown','keypress','keyup']) box.dispatchEvent(new KeyboardEvent(type,{
          key:'Enter',code:'Enter',keyCode:13,which:13,bubbles:true,composed:true,cancelable:true
        }));
      }
    }
    let previous;
    const rows = await waitFor(() => {
      if (queryNow() !== term) return;
      const found = searchRows().map(row => ({row, info:track(row)})).filter(({info}) => info);
      if (!found.length || (!same && found.every(({row,info}) => before.get(row) === info.id))) return;
      const signature = found.map(({info})=>info.id).join(',');
      if (signature === previous) return found;
      previous = signature;
    },Math.min(expires,Date.now()+8500));
    if (!rows) return {error:queryNow() === term ? 'empty' : 'search'};
    const matches = [];
    const ids = new Set();
    for (const {row,info} of rows) {
      if (ids.has(info.id)) continue;
      ids.add(info.id);
      const choice = crypto.randomUUID();
      choices.set(choice,{row,info,query:term,until:Date.now()+120000});
      const detail = text(row.querySelector('.secondary-flex-columns, .subtitle'));
      matches.push({choice,title:info.title,artist:info.artist,detail});
      if (matches.length === 12) break;
    }
    return {matches};
  }
  // Overlay menus may hide the search page from the accessibility tree while open.
  const popupSelector = 'ytmusic-menu-popup-renderer, ytmusic-menu-popup, ytmusic-popup-container, ' +
    'tp-yt-iron-dropdown, tp-yt-paper-listbox, [role="menu"], [role="listbox"], [popover]';
  function rendered(node) {
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 &&
      rect.top < innerHeight && rect.left < innerWidth && getComputedStyle(node).visibility === 'visible';
  }
  const addLabel = /^(?:(?:añadir|agregar|añadir canción|agregar canción) a (?:la )?(?:cola|fila)(?: de reproducción)?|add to (?:the )?queue)$/i;
  const nextLabel = /^(?:reproducir a continuación|reproducir después|reproducir como siguiente|play next)$/i;
  function labelKind(value) {
    if (!value || value.length > 90) return;
    const label = normalize(value).replace(/[\u200b-\u200f\ufeff]/g,'');
    if (nextLabel.test(label)) return 'next';
    if (addLabel.test(label)) return 'end';
  }
  // A popup can be mounted anywhere, including outside the focused search page.
  // Match its exact text nodes first. Clicking the outer renderer skips inner handlers.
  function menuState(next) {
    const options = new Map();
    const roots = [document.body];
    let menu = false;
    function record(node, kind) {
      if (!kind || !(node instanceof HTMLElement) || !rendered(node)) return;
      if (node.closest('ytmusic-player-queue, ytmusic-player-bar, a[href], [disabled], [aria-disabled="true"]')) return;
      options.set(node,kind);
    }
    for (const root of roots) {
      const walker = document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.nodeType === Node.TEXT_NODE) {
          const kind = labelKind(node.data);
          if (kind) record(node.parentElement,kind);
          continue;
        }
        if (node.shadowRoot) roots.push(node.shadowRoot);
        const label = node.getAttribute('aria-label') || node.getAttribute('title');
        if (label) record(node,labelKind(label));
        if (node.matches('ytmusic-menu-service-item-renderer, [role="menuitem"]') && rendered(node)) menu = true;
      }
    }
    const wanted = next ? 'next' : 'end';
    const entries = [...options].filter(([node]) => ![...options.keys()].some(other => other !== node && node.contains(other)));
    const candidates = [];
    for (const [node,kind] of entries) {
      // Unknown containers need both queue commands in the same small subtree.
      let grouped = false;
      for (let parent = node.parentNode, depth = 0; parent && parent !== document.body && depth < 7;
           parent = parent.parentNode, depth++) {
        if (parent.querySelector('ytmusic-search-page,ytmusic-player-bar,ytmusic-player-queue')) break;
        if (entries.some(([other,otherKind]) => otherKind !== kind && parent.contains(other))) {
          grouped = true;
          break;
        }
      }
      if (!grouped && !node.closest(popupSelector) && !node.getRootNode().host?.closest(popupSelector)) continue;
      menu = true;
      if (kind === wanted) candidates.push(node);
    }
    return {open:menu, action:candidates.length === 1 ? candidates[0] : null,
      error:candidates.length > 1 ? 'ambiguous' : menu ? 'menu' : entries.length ? 'isolated' : 'noPopup'};
  }
  function menuTrigger(row) {
    const buttons = [...row.querySelectorAll(
      'ytmusic-menu-renderer button, ytmusic-menu-renderer #button, yt-icon-button.dropdown-trigger, ' +
      'button[aria-haspopup="menu"], button[aria-label], yt-icon-button[aria-label]'
    )];
    const named = buttons.find(node => /(?:más (?:opciones|acciones)|more (?:options|actions)|menú de acción|action menu)/i
      .test(node.getAttribute('aria-label') || node.title));
    if (named) return named;
    const trigger = row.querySelector('ytmusic-menu-renderer .dropdown-trigger, ytmusic-menu-renderer #button-shape, [aria-haspopup="menu"]');
    if (trigger) return trigger.querySelector('button') || trigger;
    const anonymous = buttons.filter(node => node.closest('ytmusic-menu-renderer') &&
      !node.hasAttribute('aria-label') && !node.title);
    return anonymous.length === 1 ? anonymous[0] : undefined;
  }
  function playerState() {
    const bar = document.querySelector('ytmusic-player-bar');
    const media = document.querySelector('ytmusic-player #movie_player video, ytmusic-player video, #movie_player video, ytmusic-player audio');
    const title = text(bar?.querySelector('.title'));
    const artist = text(bar?.querySelector('.byline a')) || text(bar?.querySelector('.byline')).split(' • ')[0];
    const link = bar?.querySelector('a.title[href*="watch?"], .title a[href*="watch?"]');
    const id = link && new URL(link.href).searchParams.get('v');
    return {media,title,artist,id};
  }
  async function startTrack(row,info,expires) {
    // Use the selected result's own play control, never a page-wide Play or Mix button.
    const scope = 'ytmusic-responsive-list-item-renderer, ytmusic-card-shelf-renderer';
    const buttons = [...row.querySelectorAll('button, [role="button"], ytmusic-play-button-renderer')]
      .filter(node => node.closest(scope) === row && !node.closest('[disabled],[aria-disabled="true"],[hidden]'));
    const play = buttons.find(node => /^(play|reproducir)$/i.test(text(node) || node.getAttribute('aria-label') || '')) ??
      buttons.find(node => node.matches('ytmusic-play-button-renderer'));
    if (!play) return {error:'noPlay'};
    (play.querySelector('button, #play-button') || play).click();
    const started = await waitFor(() => {
      const {media,title,artist,id} = playerState();
      if (!media || media.paused || media.ended || media.readyState < 2 || document.querySelector('.ad-showing')) return;
      if (id) return id === info.id;
      return normalize(title) === normalize(info.title) && (!info.artist || normalize(artist) === normalize(info.artist));
    },Math.min(expires,Date.now()+10500));
    return started ? {added:true,started:true} : {error:'startUnconfirmed'};
  }
  async function add({choice,expires,next}) {
    const selected = choices.get(choice);
    choices.clear();
    if (!selected) return {error:'stale'};
    const {row,info,query,until} = selected;
    const valid = () => Date.now() < Math.min(expires,until) && queryNow() === query &&
      row.isConnected && track(row)?.id === info.id;
    if (!valid()) return {error:'stale'};
    const queue = () => [...document.querySelectorAll('ytmusic-player-queue ytmusic-player-queue-item')];
    const matches = item => {
      const link = item.querySelector('a[href*="watch?"]');
      if (link) return new URL(link.href).searchParams.get('v') === info.id;
      const artist = text(item.querySelector('.byline, #byline, .subtitle')).split(' • ')[0];
      return text(item.querySelector('.song-title, #song-title, .title')) === info.title &&
        (!info.artist || artist === info.artist);
    };
    const current = rows => {
      const marked = rows.filter(item => item.matches('[selected]:not([selected="false"]), [aria-current="true"], [playing]:not([playing="false"])'));
      return marked.length === 1 ? marked[0] : null;
    };
    const before = queue();
    const playing = current(before);
    if (!visible(row)) return {error:'stale'};
    const {media,title} = playerState();
    const empty = !title && !before.length && (!media || (media.paused && !media.currentSrc && !media.srcObject));
    const finished = media?.ended && (!before.length || (playing && playing === before.at(-1)));
    if (!document.querySelector('.ad-showing') && (empty || finished)) return startTrack(row,info,expires);
    if (!before.length || (next && !playing)) return {error:'queue'};
    if (before.some(matches)) return {error:'duplicate'};
    const button = menuTrigger(row);
    if (!button) return {error:'trigger'};
    if (menuState(next).open) return {error:'openMenu'};
    button.click();
    let state;
    const action = await waitFor(() => {
      state = menuState(next);
      return state.action;
    }, Math.min(expires,Date.now()+4500));
    if (!action) return {error:state?.error || 'noPopup'};
    if (!valid() || (next && current(queue()) !== playing)) return {error:'stale'};
    if (queue().some(matches)) return {error:'duplicate'};
    action.click();
    const confirmed = await waitFor(() => {
      const rows = queue();
      if (!next) return rows.some(matches);
      const active = current(rows);
      const following = active && rows[rows.indexOf(active)+1];
      return following && matches(following);
    }, Math.min(expires,Date.now()+6500));
    if (confirmed) return {added:true};
    if (next && queue().some(matches)) return {error:'position'};
    return {error:action.isConnected && rendered(action) ? 'clickIgnored' : 'unconfirmed'};
  }
  let busy = false;
  chrome.runtime.onMessage.addListener((message,sender,reply) => {
    const job = message?.musicJob;
    if (sender.id !== chrome.runtime.id || !job) return;
    if (busy || !(job.expires > Date.now())) { reply({error:'busy'}); return; }
    busy = true;
    (job.choice ? add(job) : search(job)).catch(()=>({error:'unsupported'}))
      .then(reply).finally(()=>{busy=false;});
    return true;
  });
})();
