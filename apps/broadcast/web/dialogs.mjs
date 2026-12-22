// Native <dialog> keeps keyboard focus inside Broadcast, even on top of another editor.
function ask(message,kind,initial='') {
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog');
    dialog.className='studio-question';
    dialog.setAttribute('aria-labelledby','studio-question-title');
    const deleting=kind==='confirm' && /eliminar|quitar|papelera|borrar/i.test(message);
    dialog.innerHTML='<form method="dialog"><h2 id="studio-question-title"></h2><p></p><input maxlength="120"><div class="actions"><button type="button" data-cancel>Cancelar</button><button type="submit" value="ok" data-accept></button></div></form>';
    const input=dialog.querySelector('input'),cancel=dialog.querySelector('[data-cancel]'),accept=dialog.querySelector('[data-accept]');
    dialog.querySelector('p').textContent=message;
    dialog.querySelector('h2').textContent=kind==='alert'?'Aviso':kind==='prompt'?'Guardar plantilla':deleting?'Confirmar eliminación':'Confirmar cambio';
    dialog.dataset.danger=String(deleting);
    input.hidden=kind!=='prompt';
    input.value=initial;
    input.setAttribute('aria-label',message);
    cancel.hidden=kind==='alert';
    cancel.onclick=()=>dialog.close();
    accept.textContent=deleting?'Eliminar':kind==='prompt'?'Guardar':kind==='alert'?'Entendido':'Continuar';
    dialog.onclose=()=>{
      const ok=dialog.returnValue==='ok';
      dialog.remove();
      resolve(kind==='prompt'?(ok?input.value:null):ok);
    };
    document.body.append(dialog);
    dialog.showModal();
    if (!input.hidden) {input.focus();input.select();}
    else (cancel.hidden?accept:cancel).focus();
  });
}
export const confirmAction=message=>ask(message,'confirm');
export const notifyUser=message=>ask(message,'alert');
export const requestName=(message,value)=>ask(message,'prompt',value);
