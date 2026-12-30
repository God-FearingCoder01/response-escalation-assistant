// Listen only while the extension has an escalation open.
chrome.runtime.onConnect.addListener(port => {
  if (port.name !== "rea-escalation" || port.sender?.id !== chrome.runtime.id ||
      !port.sender.url?.startsWith(chrome.runtime.getURL(""))) return;
  const cells = 'td,[role="gridcell"],[role="cell"],.dx-data-row > *, .k-table-td';
  function selected(event) {
    if (!event.isTrusted || event.button !== 0 || document.visibilityState !== "visible") return;
    const target = event.target;
    if (target.closest('textarea,select,[contenteditable=true]')) return;
    let text, label="", cell;
    if (target instanceof HTMLInputElement) {
      if (!["text","tel","search"].includes(target.type) || !target.selectionEnd) return;
      text=target.value.slice(target.selectionStart,target.selectionEnd);
      if (text!==target.value) return;
      label=target.labels?.[0]?.innerText || target.getAttribute("aria-label") || target.placeholder || "";
    } else {
      const selection=window.getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) return;
      const start=selection.anchorNode.parentElement;
      const end=selection.focusNode.parentElement;
      cell=start?.closest(cells);
      if (cell!==end?.closest(cells)) return;
      text=selection.toString().trim();
      if (cell) {
        const full=cell.innerText.trim();
        // A double-click may select only the day or one group of digits.
        if (event.detail===2 && full.includes(text)) text=full;
        else if (text.replace(/\s/g,"")!==full.replace(/\s/g,"")) return;
        const table=cell.closest("table");
        const column=cell.getAttribute("aria-colindex") || (cell.cellIndex>=0 ? String(cell.cellIndex+1) : "");
        const grid=cell.closest(".dx-datagrid,.k-grid") || cell.closest('[role="grid"]');
        const header=table?.tHead?.rows[0]?.cells[cell.cellIndex] ||
          (column && /^\d+$/.test(column) && grid?.querySelector('[role="columnheader"][aria-colindex="'+column+'"]'));
        label=cell.getAttribute("data-field") || header?.innerText || cell.getAttribute("aria-label")?.match(/^Column\s+([^,]+)/i)?.[1] || "";
      } else if (/^\d+$/.test(text) && start?.innerText.trim()!==text) {
        const range=selection.getRangeAt(0);
        if (range.startContainer===range.endContainer) {
          const raw=range.startContainer.textContent;
          if (/[\d/.:,]/.test(raw[range.startOffset-1]||"") || /[\d/.:,]/.test(raw[range.endOffset]||"")) return;
        }
      }
    }
    text=text.trim().replace(/\s+/g," ");
    if (text && text.length<=100) port.postMessage({text,label:label.slice(0,80),url:location.href});
  }
  document.addEventListener("mouseup",selected,true);
  port.onDisconnect.addListener(()=>document.removeEventListener("mouseup",selected,true));
});
