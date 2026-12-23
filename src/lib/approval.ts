export function requestApproval(title: string, detail: string): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog')
    dialog.style.cssText = 'max-width:760px;width:90vw;max-height:85vh;background:#07151c;color:#d9faff;border:1px solid #22ced8;border-radius:12px;padding:22px;z-index:10000'
    const heading = document.createElement('h2'); heading.textContent = title
    const content = document.createElement('pre'); content.textContent = detail
    content.style.cssText = 'white-space:pre-wrap;overflow:auto;max-height:55vh;user-select:text;font-size:14px'
    const deny = document.createElement('button'); deny.textContent = 'Deny'; deny.autofocus = true
    const allow = document.createElement('button'); allow.textContent = 'Approve once'
    for (const button of [deny, allow]) button.style.cssText = 'padding:12px 20px;margin:12px 12px 0 0;cursor:pointer'
    dialog.append(heading, content, deny, allow)
    let done = false
    const finish = (approved: boolean) => {
      if (done) return
      done = true; clearTimeout(timer)
      window.removeEventListener('jarvis-cancel-approvals', cancel)
      dialog.remove(); resolve(approved)
    }
    const cancel = () => finish(false)
    const timer = setTimeout(cancel, 115000)
    deny.onclick = cancel; allow.onclick = () => finish(true)
    dialog.oncancel = (event) => { event.preventDefault(); cancel() }
    window.addEventListener('jarvis-cancel-approvals', cancel)
    document.body.append(dialog); dialog.showModal(); deny.focus()
  })
}

