let current: HTMLElement | undefined

export function notify(message:string) {
  current?.remove()
  const toast = document.createElement('div')
  toast.className = 'app-notice'
  toast.setAttribute('role','status')
  toast.textContent = message
  const host = document.querySelector('dialog[open]') ?? document.body
  host.append(toast)
  current = toast
  window.setTimeout(()=>toast.remove(),4500)
}

export function ask(message:string, action='Excluir') {
  return new Promise<boolean>(resolve=>{
    const dialog = document.createElement('dialog')
    dialog.className = 'app-question'
    const title = document.createElement('h2')
    title.textContent = message
    dialog.setAttribute('aria-label',message)
    const actions = document.createElement('div')
    const cancel = document.createElement('button')
    cancel.textContent = 'Cancelar'
    cancel.onclick = ()=>dialog.close()
    const confirm = document.createElement('button')
    confirm.textContent = action
    confirm.onclick = ()=>dialog.close('yes')
    actions.append(cancel,confirm)
    dialog.append(title,actions)
    dialog.onclose = ()=>{
      dialog.remove()
      resolve(dialog.returnValue==='yes')
    }
    document.body.append(dialog)
    dialog.showModal()
  })
}
