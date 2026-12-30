// Isolated content script. Only the extension panel can request an insertion.
(() => {
  const editable = 'textarea, [contenteditable="true"], [contenteditable="plaintext-only"]';
  function isReply(el) {
    const label = ["placeholder","aria-label","aria-placeholder","data-placeholder","data-contents-placeholder","data-text"]
      .map(key => el.getAttribute(key) || "").join(" ").trim();
    if (/search|subject|whisper|internal|private note|comment|caption|edit message/i.test(label) ||
        el.closest('[role="search"],[inert],[aria-hidden="true"],[aria-disabled="true"],[aria-readonly="true"]') ||
        el.disabled || el.readOnly || !el.getClientRects().length ||
        getComputedStyle(el).visibility !== "visible") return false;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= innerHeight ||
        rect.right <= 0 || rect.left >= innerWidth) return false;
    const {hostname,pathname} = location;
    switch (hostname) {
      case "dashboard.tawk.to":
        return /\breply\b/i.test(label) ||
          (!label && !!el.closest('.chat-input, .chat-message-input, .chat-reply, [data-testid="chat-input"]') &&
           !el.closest('.whisper, .is-whisper'));
      case "mail.google.com":
        return el.matches('[contenteditable="true"]') &&
          (/message body/i.test(label) || el.matches('.Am.Al.editable, [g_editable="true"].editable'));
      case "web.telegram.org":
        return el.matches('#editable-message-text, .input-message-input') &&
          !el.closest('.popup, .modal, [role="dialog"]');
      case "web.whatsapp.com":
        return !!el.closest('#main footer') && el.matches('[role="textbox"],textarea');
      case "business.facebook.com":
        if (!pathname.includes("/inbox")) return false;
        return /\b(reply|message|respond)\b/i.test(label) ||
          (!label && el.matches('[data-lexical-editor="true"][role="textbox"]'));
      case "facebook.com":
      case "www.facebook.com":
        if (!pathname.startsWith("/messages/")) return false;
        break;
      case "www.messenger.com":
      case "messenger.com":
        break;
      default: return false;
    }
    return /\b(message|reply)\b/i.test(label) || el.matches('[role="textbox"][data-lexical-editor="true"]');
  }

  // Opt in only. Restrict suggestions to generic English support language.
  // No arbitrary message, contact details or chat history leaves the page.
  chrome.runtime.onConnect?.addListener(port=>{
    if (port.name!=="rea-learning" || port.sender?.id!==chrome.runtime.id ||
        !port.sender.url?.startsWith(chrome.runtime.getURL(""))) return;
    const vocabulary=new Set(("a an the your our you we i my it its that this there for of from on in to with and or as at by is are was have has been be will can could would may do did does " +
      "hello hi welcome thank thanks very much kindly please sorry apologies help assist assistance more further anything else today us me let know how what when which where why if any also " +
      "share send provide confirm check try again wait hold while look into investigate update get back shortly soon patience understanding inconvenience experiencing issue error message showing " +
      "screenshot screen shot picture photo copy proof payment transaction deposit withdrawal account number reference ticket bet slip betting game cash out balance amount date time details registered phone mobile name " +
      "restart refresh clear cache browser page app application log login open click select option button link follow steps instructions team support resolved pending successful received processed request " +
      "not yet still now already able see find below above here once moment few minutes good day morning afternoon evening great nice enjoy luck winbucks").split(" "));
    let typed=null, timer;
    function input(e){
      const field=e.target;
      if (!field.matches?.(editable)) return;
      if (e.isTrusted && e.inputType==="insertText" && e.data && isReply(field) && !last)
        typed=field;
      else if (!e.isTrusted || e.inputType==="insertFromPaste") typed=null;
    }
    function attempt(e){
      if (!e.isTrusted || !typed || document.visibilityState!=="visible") return;
      if (e.type==="keydown") {
        if (e.target!==typed || e.key!=="Enter" || e.shiftKey || e.isComposing) return;
      } else {
        const button=e.target.closest?.('button,[role=button]');
        if (!button || !/^send( message)?$/i.test((button.getAttribute("aria-label")||button.title||button.innerText).trim())) return;
      }
      const field=typed;
      if (!field.isConnected || !isReply(field) || last?.field===field) return;
      const read=()=>field instanceof HTMLTextAreaElement ? field.value : field.innerText;
      const phrase=read().trim().replace(/\s+/g," ");
      const words=phrase.toLowerCase().match(/[a-z]+/g)||[];
      if (phrase.length>200 || words.length<5 || /[^a-z ,.?!]/i.test(phrase) ||
          words.some(word=>!vocabulary.has(word))) return;
      const url=location.href;
      clearTimeout(timer);
      timer=setTimeout(()=>{
        if (field.isConnected && url===location.href && !read().trim()) {
          typed=null;
          port.postMessage({phrase});
        }
      },180);
    }
    const events={input,keydown:attempt,click:attempt};
    for(const [event,fn] of Object.entries(events)) document.addEventListener(event,fn,true);
    port.onDisconnect.addListener(()=>{
      clearTimeout(timer);
      for(const [event,fn] of Object.entries(events)) document.removeEventListener(event,fn,true);
    });
  });

  // Only the most recent insert in this document is eligible for correction.
  let last = null;
  let queue = Promise.resolve();
  const forget = () => { last = null; };
  for (const event of ["pagehide", "hashchange", "popstate"]) window.addEventListener(event, forget);
  document.addEventListener("input", event => {
    if (last?.field.contains(event.target)) forget();
  }, true);

  // Select only REA's suffix. Keep the original DOM, including links and emphasis.
  function suffixRange(field, text) {
    const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const expected = text.replace(/[\r\n]/g, "");
    let remaining = expected.length;
    for (const node of nodes.reverse()) {
      if (remaining > node.length) {
        remaining -= node.length;
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(field);
      range.setStart(node, node.length - remaining);
      return range.toString() === expected ? range : null;
    }
    return null;
  }

  async function insert(text, url, append) {
    if (document.visibilityState !== "visible" || location.href !== url) return "changed";
    const fields = [...document.querySelectorAll(editable)].filter(isReply);
    if (fields.length !== 1) return fields.length ? "multiple" : "missing";
    const field = fields[0];
    const plain = field instanceof HTMLTextAreaElement;
    const read = () => plain ? field.value : field.innerText;
    const snapshot = () => plain ? field.value : field.innerHTML;
    const before = snapshot();
    if (field.querySelector('img,video,audio,[contenteditable="false"],.gmail_quote,.gmail_signature')) return "draft";
    field.focus({preventScroll:true});
    if (document.activeElement !== field || location.href !== url || !isReply(field) || before !== snapshot()) return "changed";
    const original = read();
    const replace = !append && last?.field === field && last.url === url && last.snapshot === before;
    const prefix = replace ? last.prefix : original.trim() ? original : "";
    const separator = !replace && prefix && !prefix.endsWith("\n") ? "\n" : "";
    const addition = separator + text;
    const expected = prefix + addition;
    if (plain && field.maxLength >= 0 && expected.length > field.maxLength) return "length";
    const nodes = plain ? [] : Array.from(field.childNodes,node=>node.cloneNode(true));
    const prior = last;
    forget();
    if (plain) {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      setter.call(field, expected);
      field.setSelectionRange(expected.length, expected.length);
      field.dispatchEvent(new InputEvent("input", {bubbles:true, inputType:"insertText", data:addition}));
    } else {
      const range = replace && prefix ? suffixRange(field, prior.text) : document.createRange();
      if (!range) return "draft";
      if (!replace || !prefix) {
        range.selectNodeContents(field);
        if (prefix) range.collapse(false);
      }
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      // Lexical manages its own document state and handles plain text paste.
      let handled = false;
      if (field.hasAttribute("data-lexical-editor")) {
        const data = new DataTransfer();
        data.setData("text/plain", addition);
        handled = !field.dispatchEvent(new ClipboardEvent("paste", {
          clipboardData:data, bubbles:true, cancelable:true,
        }));
      }
      if (!handled && snapshot() === before && document.activeElement === field && location.href === url) {
        for (const [index, line] of addition.split(/\r?\n/).entries()) {
          if (document.activeElement !== field || location.href !== url ||
              !field.contains(selection.anchorNode)) return "unconfirmed";
          if (index) document.execCommand("insertLineBreak");
          if (line) document.execCommand("insertText", false, line);
        }
      }
    }
    const record = { token:crypto.randomUUID(), nodes, original, before, field, url, prefix:prefix + separator, text, snapshot:snapshot() };
    last = record;
    await new Promise(resolve => setTimeout(resolve, 80));
    if (!field.isConnected || location.href !== url) return "unconfirmed";
    const normalize = value => value.replace(/[\u200b\ufeff]/g,"").replace(/\s+/g," ").trim();
    if (normalize(read()) !== normalize(expected)) {
      forget();
      return "unconfirmed";
    }
    record.snapshot = snapshot();
    return {status:replace ? "replaced" : prefix ? "appended" : "inserted", token:record.token};
  }

  async function undo(token) {
    const saved = last;
    if (!saved || saved.token !== token) return false;
    const {field,url,original,snapshot} = saved;
    const plain = field instanceof HTMLTextAreaElement;
    const safe = () => last===saved && document.visibilityState==="visible" && location.href===url &&
      field.isConnected && isReply(field) && (plain ? field.value : field.innerHTML)===snapshot &&
      [...document.querySelectorAll(editable)].filter(isReply).length===1;
    if (!safe()) return false;
    field.focus({preventScroll:true});
    if (!safe() || document.activeElement!==field) return false;
    forget();
    if (plain) {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(field,original);
      field.dispatchEvent(new InputEvent("input",{bubbles:true,inputType:"historyUndo"}));
    } else {
      // Restore the exact pre-insertion subtree, including formatting. Lexical
      // owns its document, so route the change through its paste handler.
      if (field.hasAttribute("data-lexical-editor")) {
        const selection = window.getSelection();
        selection.selectAllChildren(field);
        if (original.trim()) {
          const data = new DataTransfer();
          data.setData("text/plain",original);
          data.setData("text/html",saved.before);
          field.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true}));
        } else document.execCommand("delete");
      } else {
        field.replaceChildren(...saved.nodes.map(node=>node.cloneNode(true)));
        field.dispatchEvent(new InputEvent("input",{bubbles:true,inputType:"historyUndo"}));
      }
    }
    await new Promise(resolve=>setTimeout(resolve,80));
    return (plain ? field.value : field.innerText)===original;
  }

  chrome.runtime.onMessage.addListener((request, sender, respond) => {
    if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(""))) return;
    if (request?.action==="rea_undo") {
      queue=queue.then(()=>undo(request.token)).catch(()=>false);
      queue.then(respond);
      return true;
    }
    if (request?.action !== "rea_insert_reply" ||
        typeof request.text !== "string" || !request.text.trim()) return;
    queue = queue.then(() => insert(request.text, request.url, request.append === true))
      .catch(() => "unconfirmed");
    queue.then(respond);
    return true;
  });
})();

// Only a connected panel can receive a selection. Preserve a highlighted
// phrase across the first click of a double-click, which collapses the range.
chrome.runtime.onConnect?.addListener(port => {
  const escalation=port.name==="rea-escalation";
  if ((!escalation && port.name!=="rea-form-selection") || port.sender?.id!==chrome.runtime.id ||
      !port.sender.url?.startsWith(chrome.runtime.getURL(""))) return;
  const url=location.href;
  const confirm=!["mail.google.com","web.whatsapp.com"].includes(location.hostname);
  const excluded='input, textarea, select, button, [contenteditable]:not([contenteditable=false]), [role="textbox"]';
  let prior;
  function allowed(event) {
    return event.isTrusted && event.button===0 && document.visibilityState==="visible" &&
      location.href===url && !event.target.closest(excluded);
  }
  function inside(range,event) {
    return Array.from(range.getClientRects()).some(rect=>
      event.clientX>=rect.left && event.clientX<=rect.right &&
      event.clientY>=rect.top && event.clientY<=rect.bottom);
  }
  function capture(event) {
    if (event.detail===2) return;
    prior=null;
    const selection=window.getSelection();
    if (!allowed(event) || !selection?.rangeCount || selection.isCollapsed) return;
    const range=selection.getRangeAt(0);
    if (inside(range,event) && range.toString().length<=4000) prior=range.cloneRange();
  }
  function selected(event) {
    if (!allowed(event)) return;
    const selection=window.getSelection();
    const range=prior && inside(prior,event) ? prior :
      selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : null;
    prior=null;
    if (!range || !inside(range,event) || range.startContainer.parentElement?.closest(excluded) ||
        range.endContainer.parentElement?.closest(excluded)) return;
    const text=range.toString().trim();
    if (escalation && /^\d+$/.test(text) && range.startContainer===range.endContainer) {
      const raw=range.startContainer.textContent;
      const left=raw.slice(0,range.startOffset), right=raw.slice(range.startOffset+text.length);
      // Never interpret a fragment of a timestamp or decimal as an amount.
      if (/\d[.,:/-]$/.test(left) || /^[.,:/-]\d/.test(right)) return;
    }
    if (text && text.length<=(escalation?100:4000)) port.postMessage({url,text});
  }
  const action=confirm?"dblclick":"mouseup";
  if (confirm) document.addEventListener("mousedown",capture,true);
  document.addEventListener(action,selected,true);
  port.onDisconnect.addListener(()=>{
    document.removeEventListener("mousedown",capture,true);
    document.removeEventListener(action,selected,true);
  });
  if (!escalation) port.postMessage({url,ready:true});
});
