import { useEffect, useState } from 'react'
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Download } from 'lucide-react'

type Release = { version?: string; size?: number }
const updater = registerPlugin<{
  checkUpdate(): Promise<Release>
  download(): Promise<void>
  install(): Promise<{ permission: boolean }>
  addListener(event: 'progress', callback: (data: { percent: number }) => void): Promise<PluginListenerHandle>
}>('NottaiUpdater')

export function AppUpdate() {
  const [installed, setInstalled] = useState('')
  const [release, setRelease] = useState<Release>({})
  const [ready, setReady] = useState(false)
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const android = Capacitor.getPlatform() === 'android'

  useEffect(() => {
    if (!android) return
    App.getInfo().then(info => setInstalled(info.version)).catch(() => setInstalled(''))
    const listener = updater.addListener('progress', data => setProgress(data.percent))
    return () => { listener.then(handle => handle.remove()) }
  }, [android])

  async function update() {
    setMessage('')
    try {
      if (!release.version) {
        setBusy('Verificando…')
        const latest = await updater.checkUpdate()
        setRelease(latest)
        if (!latest.version) setMessage('Nenhuma atualização disponível.')
        return
      }
      if (!ready) {
        setProgress(0)
        setBusy('Baixando')
        await updater.download()
        setReady(true)
      }
      setBusy('Abrindo instalador…')
      const result = await updater.install()
      setMessage(result.permission
        ? 'Autorize o Nottai a instalar apps. Depois, volte aqui e toque em Instalar.'
        : 'Confirme a atualização no instalador do Android.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha na atualização. Tente novamente.')
      setRelease({})
      setReady(false)
    } finally {
      setBusy('')
    }
  }

  return <section className="flat-card p-4 space-y-3">
    <div className="flex items-center gap-3">
      <span className="rounded-full p-3" style={{background:'var(--lime-panel)'}}><Download size={18}/></span>
      <div>
        <h2 className="font-semibold">Atualização do Nottai</h2>
        <p className="text-xs" style={{color:'var(--muted)'}}>
          {android ? installed && 'Versão instalada ' + installed : 'Disponível no aplicativo Android.'}
        </p>
      </div>
    </div>
    <div aria-live="polite" className="text-sm">
      {release.version && <p>{release.version} · {((release.size || 0) / 1048576).toFixed(1)} MB</p>}
      {message && <p>{message}</p>}
    </div>
    {android && <button className="primary-action w-full" disabled={!!busy} onClick={update}>
      {busy === 'Baixando' ? 'Baixando ' + progress + '%' :
        busy || (ready ? 'Instalar' : release.version ? 'Baixar e instalar' : 'Verificar atualizações')}
    </button>}
  </section>
}
