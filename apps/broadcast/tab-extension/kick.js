// Read only the paired popout. No cookies, chat posting or background requests.
(() => {
  const path=location.pathname;
  if (!/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?popout\/[^/]+\/chat\/?$/i.test(path)) return;
  const room='kick:'+path.split('/').at(path.endsWith('/')?-3:-2).toLowerCase();
  let key, root, previous=new WeakMap();
  const queue=[];
  function read(row) {
    const user=row.querySelector('.chat-entry-username,button.inline.font-bold,button[data-prevent-expand],button[title]');
    const name=(user?.getAttribute('title') || user?.textContent || '').trim().replace(/:$/,'').slice(0,48);
    const body=row.querySelector('.chat-entry-content') ||
      [...row.querySelectorAll('.break-all,span.font-normal,div.font-normal')].find(el=>
        user && !el.contains(user) && (user.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING));
    const message=body?.textContent.trim().replace(/^:\s*/,'').slice(0,250);
    return name && message ? {name,message} : null;
  }
  chrome.runtime.onMessage.addListener((request,sender,reply)=>{
    if (sender.id!==chrome.runtime.id) return;
    if (request?.readKick && (location.pathname!==path || (request.room && request.room!==room)))
      return void reply({wrongRoom:true});
    if (location.pathname!==path) return;
    const chat=document.querySelector('#chatroom-messages');
    if (request==='kick-ready') return void reply(chat && room);
    if (!request?.readKick || !chat) return;
    lastRead=Date.now();
    const initial=key!==request.readKick || root!==chat;
    if (initial) {
      key=request.readKick;
      root=chat;
      previous=new WeakMap();
      queue.length=0;
    }
    // Kick can reuse a scroll slot for another message. Compare row content.
    const rows=chat.querySelectorAll('[data-index],[data-chat-entry]');
    for (let i=Math.max(0,rows.length-60);i<rows.length;i++) {
      const row=rows[i];
      if (row.querySelector('[data-index],[data-chat-entry]') || row.closest('[hidden],[aria-hidden="true"]')) continue;
      const text=row.textContent;
      if (previous.get(row)===text) continue;
      previous.set(row,text);
      if (initial) continue;
      const item=read(row);
      if (item) queue.push(item);
    }
    if (queue.length>120) queue.splice(0,queue.length-120);
    reply({events:queue.splice(0,12)});
  });
  let lastRead = 0;
  function announceReader() {
    if (Date.now()-lastRead > 7000 && chrome.runtime?.id)
      void chrome.runtime.sendMessage({resumeLive:'kick'}).catch(()=>{});
  }
  window.addEventListener('pageshow',announceReader);
  setInterval(announceReader,8000);
  announceReader();
})();
