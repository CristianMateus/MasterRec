import { confirmAction } from './dialogs.mjs';
// The dialog only tracks IDs. Recheck the live program at confirmation time.
export function setupSceneManager({scenes,trash,current,protectedReason,usage,apply}) {
  const el = id => document.getElementById('sm-'+id);
  const dialog = document.getElementById('scene-manager');
  const selected = new Set();
  let deleted=false, busy=false;
  const collection = () => deleted ? trash : scenes;
  const chosen = () => [...collection().values()].filter(s=>selected.has(s.id));
  const fold = text => text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const visible = () => [...collection().values()].filter(s=>fold(s.name).includes(fold(el('search').value.trim())));
  const reason = scene => deleted ? '' : scenes.size===1 ? 'Debe quedar al menos una escena' : protectedReason(scene);
  function update() {
    const items=chosen();
    const last=!deleted && items.length===scenes.size;
    const blocked=items.map(reason).find(Boolean);
    const next=!deleted && selected.has(current().id) && [...scenes.values()].find(s=>!selected.has(s.id));
    const hidden=items.length-visible().filter(s=>selected.has(s.id)).length;
    const messages=[items.length+' seleccionadas'];
    if (hidden) messages.push(hidden+' fuera del filtro');
    if (last) messages.push('Deja al menos una escena sin marcar.');
    else if (blocked) messages.push(blocked);
    else if (next) messages.push('Se activará «'+next.name+'».');
    el('info').textContent=messages.join(' · ');
    el('delete').disabled=busy || !items.length || last || !!blocked;
    el('delete').textContent=(deleted?'Eliminar definitivamente':'Eliminar')+' ('+items.length+')';
    el('restore').hidden=!deleted;
    el('restore').disabled=busy || !items.length;
    el('none').disabled=!items.length;
    const matches=visible();
    el('all').disabled=!matches.some(s=>!reason(s));
    el('all').textContent=!deleted && matches.length===scenes.size ? 'Todas excepto la actual' :
      matches.length<collection().size ? 'Seleccionar resultados' : 'Seleccionar todas';
  }
  function render() {
    el('active').textContent='Escenas ('+scenes.size+')';
    el('trash').textContent='Papelera ('+trash.size+')';
    el('trash').setAttribute('aria-pressed',deleted);
    el('active').setAttribute('aria-pressed',!deleted);
    el('help').textContent=deleted?'Restaura las escenas con sus ajustes y enlaces originales. La eliminación definitiva no se puede deshacer.':
      'Marca una o varias escenas para enviarlas a la papelera. Se conservan los archivos y las grabaciones.';
    const list=el('list');
    list.replaceChildren();
    for (const scene of visible()) {
      const row=document.createElement('label'), check=document.createElement('input');
      const title=document.createElement('span'), detail=document.createElement('small');
      check.type='checkbox';
      check.value=scene.id;
      check.checked=selected.has(scene.id);
      const lock=reason(scene);
      check.disabled=!!lock && !check.checked;
      check.onchange=()=>{if (check.checked) selected.add(scene.id);else selected.delete(scene.id);update();};
      title.textContent=scene.name;
      const formats=[scene.outputs.horizontal.enabled?'16:9':'',scene.outputs.vertical.enabled?'9:16':''];
      detail.textContent=[scene===current()?'Actual':'',...formats,usage(scene),lock].filter(Boolean).join(' · ');
      title.append(detail);
      row.append(check,title);
      list.append(row);
    }
    if (!list.childElementCount) list.textContent=collection().size?'Sin resultados':'La papelera está vacía.';
    update();
  }
  function show(mode) {
    deleted=mode;
    selected.clear();
    el('search').value='';
    render();
  }
  el('search').oninput=render;
  el('active').onclick=()=>show(false);
  el('trash').onclick=()=>show(true);
  el('all').onclick=()=>{
    const matches=visible().filter(s=>!reason(s));
    const keepCurrent=!deleted && matches.length===scenes.size;
    for (const s of matches) {
      if (keepCurrent && s===current()) selected.delete(s.id);
      else selected.add(s.id);
    }
    render();
  };
  el('none').onclick=()=>{selected.clear();render();};
  el('close').onclick=()=>dialog.close();
  dialog.oncancel=e=>{if (busy) e.preventDefault();};
  async function submit(action) {
    const items=chosen();
    if (busy || !items.length || items.some(reason) || (!deleted && items.length===scenes.size)) return render();
    const names=items.slice(0,8).map(s=>'• '+s.name+(usage(s)?' · '+usage(s):''));
    if (items.length>8) names.push('… y '+(items.length-8)+' más');
    const verb=action==='purge'?'Eliminar definitivamente':'Mover a la papelera';
    const warning=items.some(usage)?action==='purge'?'\nTendrás que reasignar las escenas en los segmentos y secuencias vinculados.':
      '\nLos segmentos y secuencias vinculados quedarán sin escena hasta que la restaures o los edites.':'';
    if (action!=='restore' && !await confirmAction('¿'+verb+' '+items.length+(items.length===1?' escena':' escenas')+'?\n'+names.join('\n')+warning)) return;
    busy=true;
    dialog.inert=true;
    let problem;
    try {
      await apply(action,items);
      dialog.close();
    } catch(error) { problem=error.message; }
    finally {busy=false;dialog.inert=false;}
    if (problem) { render();el('info').textContent=problem; }
  }
  el('delete').onclick=()=>submit(deleted?'purge':'remove');
  el('restore').onclick=()=>submit('restore');
  for (const id of ['delete-scene','manage-scenes']) document.getElementById(id).onclick=()=>{
    show(false);
    dialog.showModal();
  };
}
