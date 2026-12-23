import { notify, ask } from '@/components/feedback'
import { calvingIntervals } from './intervals'
import { useLocation, useNavigate, useMatch } from 'react-router-dom'
import { ChevronLeft, ZoomIn, ZoomOut, Trash2, ArrowLeft, ChevronRight, Images, SlidersHorizontal } from 'lucide-react'
import './herd.css'
import React, { useMemo, useState } from 'react'
import {
  CalendarDays,
  Camera,
  Circle,
  CircleDot,
  Image,
  MoreVertical,
  Plus,
  Search,
  X
} from 'lucide-react'
import calfIcon from '../../../assets/icon/icon-bezerro-3.svg'
import cowIcon from '../../../assets/icon/icon-vaca.svg'

import type { CalvingEvent, CalvingSex, Cow } from '@/types'
import { Modal } from '@/components/Modal'

import { offlineWrites } from '@/services/offlineWrites'
import { formatTimeSince } from '@/utils/time'
import '../../styles/theme-flat.css'

type ReproductionPageProps = {
  cows: Cow[]
  calvings: CalvingEvent[]
}

const iconColor = 'var(--accent)'

const MaskIcon = ({
  src,
  size = 64,
  color = iconColor
}: {
  src: string
  size?: number
  color?: string
}) => (
  <div
    aria-hidden
    style={{
      display: 'block',
      margin: '0 auto',
      width: size,
      height: size,
      background: color,
      WebkitMaskImage: `url(${src})`,
      WebkitMaskRepeat: 'no-repeat',
      WebkitMaskSize: 'contain',
      WebkitMaskPosition: 'center',
      maskImage: `url(${src})`,
      maskRepeat: 'no-repeat',
      maskSize: 'contain',
      maskPosition: 'center'
    }}
  />
)

const formatDateBR = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('pt-BR')
}

const toDateTime = (dateStr: string) => {
  const now = new Date()
  const [year, month, day] = dateStr.split('-').map(Number)
  if ([year, month, day].some((v) => Number.isNaN(v))) return now.toISOString()
  const dt = new Date(
    year,
    (month || 1) - 1,
    day || 1,
    now.getHours(),
    now.getMinutes(),
    now.getSeconds(),
    now.getMilliseconds()
  )
  return dt.toISOString()
}

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Falha ao ler imagem'))
    reader.readAsDataURL(file)
  })

const compressImageDataUrl = async (
  dataUrl: string,
  opts: { maxDim?: number; quality?: number } = {}
): Promise<string> => {
  const maxDim = opts.maxDim ?? 1024
  const quality = opts.quality ?? 0.78

  // Se não for imagem, retorna como está.
  if (!dataUrl.startsWith('data:image/')) return dataUrl

  const img = new Image()
  const loaded = new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('Imagem inválida'))
  })
  img.src = dataUrl
  try {
    await loaded
  } catch (err) {
    console.warn('Falha ao carregar imagem para compressao, usando original', err)
    return dataUrl
  }

  const { width, height } = img
  if (!width || !height) return dataUrl

  const scale = Math.min(1, maxDim / Math.max(width, height))
  const targetW = Math.max(1, Math.round(width * scale))
  const targetH = Math.max(1, Math.round(height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext('2d')
  if (!ctx) return dataUrl

  try {
    ctx.drawImage(img, 0, 0, targetW, targetH)
  } catch (err) {
    console.warn('Falha ao reduzir imagem, usando original', err)
    return dataUrl
  }

  // JPEG costuma ficar bem menor e é o esperado para foto.
  try {
    return canvas.toDataURL('image/jpeg', quality)
  } catch {
    return dataUrl
  }
}

const getEventPhotos = (event?: CalvingEvent | null) => {
  if (!event) return []
  if (Array.isArray(event.photos) && event.photos.length) {
    return event.photos.filter((p): p is string => Boolean(p))
  }
  return event?.photoDataUrl ? [event.photoDataUrl].filter(Boolean) : []
}

const preparePhotoFromFile = async (file: File): Promise<string> => {
  const mime = (file.type || '').toLowerCase()

  if (mime.includes('heic') || mime.includes('heif')) {
    return readFileAsDataUrl(file)
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = new Image()
    const loaded = new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('Imagem invalida'))
    })
    img.src = objectUrl
    await loaded

    const { width, height } = img
    if (!width || !height) throw new Error('Sem dimensoes')

    const maxDim = 1024
    const quality = 0.78
    const scale = Math.min(1, maxDim / Math.max(width, height))
    const targetW = Math.max(1, Math.round(width * scale))
    const targetH = Math.max(1, Math.round(height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas nao disponivel')

    ctx.drawImage(img, 0, 0, targetW, targetH)
    return canvas.toDataURL('image/jpeg', quality)
  } catch (err) {
    console.warn('Compressao via object URL falhou, fallback para FileReader', err)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }

  const fallback = await readFileAsDataUrl(file)
  try {
    return await compressImageDataUrl(fallback)
  } catch (err) {
    console.warn('Falha ao reduzir imagem no fallback', err)
    return fallback
  }
}


const sexLabel = (sex: CalvingSex) => (sex === 'MACHO' ? 'Macho' : 'Fêmea')


const countLabel = (n: number) => n === 1 ? '1 parto' : n + ' partos'

function Portrait({ cow }: { cow: Cow }) {
  return <span className="portrait">{cow.photoDataUrl
    ? <img src={cow.photoDataUrl} alt="" />
    : <MaskIcon src={cowIcon} size={30} />}</span>
}

export function ReproductionPage({ cows, calvings }: ReproductionPageProps) {
  const [search, setSearch] = useState('')

  const navigate = useNavigate()
  const location = useLocation()
  const match = useMatch('/reproducao/:id')
  const selectedCow = cows.find(c => c.id === match?.params.id)
  const [order, setOrder] = useState<'recent' | 'name'>('recent')
  const listScroll = React.useRef(0)
  React.useLayoutEffect(() => {
    window.scrollTo(0, match ? 0 : listScroll.current)
  }, [match?.params.id])
  const openCow = (cow: Cow) => {
    listScroll.current = window.scrollY
    navigate('/reproducao/' + encodeURIComponent(cow.id), {state: {fromHerd: true}})
  }
  const back = () => location.state?.fromHerd ? navigate(-1) : navigate('/', {replace: true})
  const [isNewMenuOpen, setIsNewMenuOpen] = useState(false)
  const [isNewCowOpen, setIsNewCowOpen] = useState(false)
  const [isNewCalvingOpen, setIsNewCalvingOpen] = useState(false)
  const [editingCalving, setEditingCalving] = useState<CalvingEvent | null>(null)

  const calvingsByCow = useMemo(() => {
    const map = new Map<string, CalvingEvent[]>()
    for (const ev of calvings) {
      const list = map.get(ev.cowId) || []
      list.push(ev)
      map.set(ev.cowId, list)
    }
    for (const [cowId, list] of map.entries()) {
      list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      map.set(cowId, list)
    }
    return map
  }, [calvings])

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const withMeta = cows
      .map((cow) => {
        const list = calvingsByCow.get(cow.id) || []
        const last = list[0]
        return {
          cow,
          lastDate: last ? new Date(last.date).getTime() : 0,
          lastEvent: last,
          count: list.length
        }
      })
      .filter((r) => (q ? r.cow.name.toLowerCase().includes(q) : true))
      .sort((a, b) => {
        if (order === "recent" && b.lastDate !== a.lastDate) return b.lastDate - a.lastDate
        return a.cow.name.localeCompare(b.cow.name)
      })
    return withMeta
  }, [cows, calvingsByCow, search, order])

  const calvingsLast30Days = useMemo(() => {
    const now = Date.now()
    const cutoff = now - 30 * 24 * 60 * 60 * 1000

    const validCowIds = new Set(cows.map((cow) => cow.id))

    return calvings.reduce((count, calving) => {
      if (!validCowIds.has(calving.cowId)) return count
      const time = new Date(calving.date).getTime()
      if (Number.isNaN(time)) return count
      return time <= now && time >= cutoff ? count + 1 : count
    }, 0)
  }, [calvings, cows])


  return (
    <div className="herd">
      {!match ? <>
        <header className="page-heading">
          <h1>Reprodução</h1>
          <button className="primary-action" onClick={() => setIsNewMenuOpen(true)}><Plus size={18}/>Novo</button>
        </header>
        <section className="pasture">
          <div className="metric-card lime-card"><span>Vacas</span><MaskIcon src={cowIcon} size={25} color="currentColor"/><strong>{cows.length}</strong></div>
          <div className="metric-card ink-card"><span>Partos · 30 dias</span><MaskIcon src={calfIcon} size={25} color="currentColor"/><strong>{calvingsLast30Days}</strong></div>
        </section>
        <label className="herd-search">
          <Search size={19}/>
          <input type="search" placeholder="Buscar vaca pelo nome" value={search} onChange={e=>setSearch(e.target.value)}/>
        </label>
        <div className="section-heading">
          <h2>Rebanho</h2>
          <label><SlidersHorizontal size={15}/>
            <select aria-label="Ordenar rebanho" value={order} onChange={e=>setOrder(e.target.value === 'name' ? 'name' : 'recent')}>
              <option value="recent">Último parto</option><option value="name">Nome A–Z</option>
            </select>
          </label>
        </div>
        <section className="paper herd-list">
          {rows.map(({cow,lastEvent,count})=>
            <button key={cow.id} onClick={()=>openCow(cow)}>
              <Portrait cow={cow}/>
              <span className="row-info"><strong>{cow.name}</strong>
                <small>{lastEvent ? formatDateBR(lastEvent.date) + ' · ' + sexLabel(lastEvent.sex) : 'Sem partos registrados'}</small>
              </span>
              <span className="row-count">{countLabel(count)}{lastEvent && <small>{formatTimeSince(lastEvent.date)}</small>}</span>
              <ChevronRight size={17}/>
            </button>)}
          {!rows.length && <p className="empty-note">{search ? 'Nenhuma vaca encontrada.' : 'Toque em Novo para cadastrar a primeira vaca.'}</p>}
        </section>
      </> : selectedCow ? (
        <React.Fragment key={selectedCow.id}><CowProfile cow={selectedCow} events={calvingsByCow.get(selectedCow.id) || []} onClose={back}
        onEditCalving={(ev) => {
          setEditingCalving(ev)
          setIsNewCalvingOpen(true)
        }}
        onNewCalving={() => {
          setEditingCalving(null)
          setIsNewCalvingOpen(true)
        }}
      /></React.Fragment>
      ) : <div className="paper empty-note">Vaca indisponível. <button onClick={back}>Voltar ao rebanho</button></div>}
      <Modal
        open={isNewMenuOpen}
        title='Novo'
        onClose={() => setIsNewMenuOpen(false)}
        closeOnBackdrop
      >
        <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4'>
          <button
            type='button'
            onClick={() => {
              setIsNewMenuOpen(false)
              setEditingCalving(null)
              setIsNewCalvingOpen(true)
            }}
            className='w-full rounded-3xl border flex flex-col items-center justify-center text-center transition hover:brightness-110'
            style={{
              background: 'var(--surface-2)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
              padding: '18px 16px',
              minHeight: 148,
              boxShadow: '0 16px 40px -32px var(--shadow)'
            }}
          >
            <div className='flex flex-col items-center gap-px'>
              <MaskIcon src={calfIcon} size={80} />
              <div className='space-y-1'>
                <div className='text-base font-semibold'>Parto</div>
                <div className='text-xs' style={{ color: 'var(--muted)' }}>
                  Registrar parto
                </div>
              </div>
            </div>
          </button>
          <button
            type='button'
            onClick={() => {
              setIsNewMenuOpen(false)
              setIsNewCowOpen(true)
            }}
            className='w-full rounded-3xl border flex flex-col items-center justify-center text-center transition hover:brightness-110'
            style={{
              background: 'var(--surface-2)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
              padding: '18px 16px',
              minHeight: 148,
              boxShadow: '0 16px 40px -32px var(--shadow)'
            }}
          >
            <div className='flex flex-col items-center gap-px'>
              <MaskIcon src={cowIcon} size={80} />
              <div className='space-y-1'>
                <div className='text-base font-semibold'>Vaca</div>
                <div className='text-xs' style={{ color: 'var(--muted)' }}>
                  Cadastrar sem parto
                </div>
              </div>
            </div>
          </button>
        </div>
      </Modal>
      <CalvingModal
        open={isNewCalvingOpen}
        cows={cows}
        initialCowId={editingCalving?.cowId || selectedCow?.id || null}
        editing={editingCalving}
        onClose={() => {
          setIsNewCalvingOpen(false)
          setEditingCalving(null)
        }}
        onSaved={() => {
          setIsNewCalvingOpen(false)
          setEditingCalving(null)
        }}
      />

      <NewCowModal
        open={isNewCowOpen}
        onClose={() => setIsNewCowOpen(false)}
        onSaved={(cow) => {
          setIsNewCowOpen(false)
          openCow(cow)
        }}
      />
    </div>
  )
}

function CowProfile({
  cow,
  events,
  onClose,
  onNewCalving,
  onEditCalving
}: {
  cow: Cow
  events: CalvingEvent[]
  onClose: () => void
  onNewCalving: () => void
  onEditCalving: (ev: CalvingEvent) => void
}) {
  const [nameDraft, setNameDraft] = useState('')
  const [isEditingName, setIsEditingName] = useState(false)
  const [savingName, setSavingName] = useState(false)
  const [deletingCow, setDeletingCow] = useState(false)
  const [isActionsOpen, setIsActionsOpen] = useState(false)
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false)
  const [deleteInput, setDeleteInput] = useState('')
  const [photoViewer, setPhotoViewer] = useState<{
    src: string | null
    title: string
    event?: CalvingEvent
    type?: 'cow' | 'event'
  }>({
    src: null,
    title: ''
  })
  const [activeEventMenu, setActiveEventMenu] = useState<CalvingEvent | null>(null)
  const [galleryEvent, setGalleryEvent] = useState<CalvingEvent | null>(null)
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null)
  const [isCowPhotoPickerOpen, setIsCowPhotoPickerOpen] = useState(false)
  const cowPhotoCameraInputRef = React.useRef<HTMLInputElement>(null)
  const cowPhotoGalleryInputRef = React.useRef<HTMLInputElement>(null)
  const toastTimeoutRef = React.useRef<number | null>(null)
  const [toast, setToast] = useState<{ message: string; tone?: 'success' | 'error' } | null>(null)

  React.useEffect(() => {
    setNameDraft(cow?.name || '')
    setIsEditingName(false)
    setDeleteInput('')
    setIsActionsOpen(false)
  }, [cow?.id, cow?.name])

  React.useEffect(
    () => () => {
      if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current)
    },
    []
  )

  React.useEffect(() => {
    if (!galleryEvent) return
    const latest = events.find((ev) => ev.id === galleryEvent.id)
    if (!latest) {
      setGalleryEvent(null)
      return
    }
    if (latest !== galleryEvent) {
      setGalleryEvent(latest)
    }
  }, [events, galleryEvent])

  const showToast = (message: string, tone: 'success' | 'error' = 'success') => {
    if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current)
    setToast({ message, tone })
    toastTimeoutRef.current = window.setTimeout(() => setToast(null), 2600)
  }

  const canSaveName = cow && nameDraft.trim() && nameDraft.trim() !== cow.name
  const canDelete = cow && deleteInput.trim().toLowerCase() === cow.name.trim().toLowerCase()

  const saveName = async () => {
    if (!cow || !canSaveName) return
    const nextName = nameDraft.trim()
    if (!nextName) return
    setSavingName(true)
    try {
      await offlineWrites.saveCow({ ...cow, name: nextName })
      setIsEditingName(false)
      showToast('Nome atualizado')
    } catch (e) {
      console.error('Falha ao salvar nome da vaca', e)
      showToast('Não foi possível salvar o nome. Tente novamente.', 'error')
    } finally {
      setSavingName(false)
    }
  }

  const handleDeleteCow = async () => {
    if (!cow) return
    setDeletingCow(true)
    try {
      await offlineWrites.deleteCow(cow.id)
      showToast('Vaca excluída')
      onClose()
    } catch (e) {
      console.error('Falha ao apagar vaca', e)
      showToast('Não foi possível apagar. Tente novamente.', 'error')
    } finally {
      setDeletingCow(false)
    }
  }

  const openPhotoViewer = (src: string, title: string, event?: CalvingEvent, type: 'cow' | 'event' = 'event') => {
    setPhotoViewer({ src, title, event, type })
  }

  const closePhotoViewer = () => {
    setPhotoViewer({ src: null, title: '', event: undefined, type: undefined })
  }

  const updateEventPhoto = async (event: CalvingEvent, nextPhoto: string | null) => {
    try {
      await offlineWrites.saveCalving({ ...event, photoDataUrl: nextPhoto })
    } catch (e) {
      console.error('Falha ao atualizar foto do parto', e)
      showToast('Não foi possível atualizar a foto.', 'error')
    }
  }

  const handleReplacePhotoFromViewer = async (file?: File | null) => {
    if (!file || !photoViewer.src) return
    const compressed = await preparePhotoFromFile(file)
    if (photoViewer.type === 'cow' && cow) {
      await offlineWrites.saveCow({ ...cow, photoDataUrl: compressed })
      setPhotoViewer((prev) => ({ ...prev, src: compressed }))
      showToast('Foto atualizada')
      return
    }
    if (photoViewer.event) {
      await updateEventPhoto(photoViewer.event, compressed)
      setPhotoViewer((prev) => ({ ...prev, src: compressed }))
      showToast('Foto atualizada')
    }
  }

  const handleRemovePhotoFromViewer = async () => {
    if ((photoViewer.type === 'cow' || !photoViewer.src) && cow?.photoDataUrl) {
      if (!await ask('Remover a foto do perfil de '+cow.name+'?', 'Remover foto')) return
      await offlineWrites.saveCow({ ...cow, photoDataUrl: null })
      if (photoViewer.type === 'cow') closePhotoViewer()
      showToast('Foto removida')
      return
    }
    if (!photoViewer.event?.photoDataUrl) return
    const confirmRemove = await ask('Remover esta foto? O registro do parto será mantido.', 'Remover foto')
    if (!confirmRemove) return
    await updateEventPhoto(photoViewer.event, null)
    closePhotoViewer()
    showToast('Foto removida')
  }

  const openDeleteFlow = () => {
    setDeleteInput('')
    setIsActionsOpen(false)
    setIsDeleteConfirmOpen(true)
  }

  const confirmDeleteCow = async () => {
    if (!cow || !canDelete) return
    await handleDeleteCow()
    setIsDeleteConfirmOpen(false)
  }

  const triggerCowPhotoPick = (mode: 'camera' | 'gallery') => {
    const ref = mode === 'camera' ? cowPhotoCameraInputRef : cowPhotoGalleryInputRef
    setIsCowPhotoPickerOpen(false)
    const input = ref.current
    if (input) {
      input.value = ''
      input.click()
    }
  }

  const handlePickCowPhoto = async (file?: File | null) => {
    if (!cow || !file) return
    try {
      const processed = await preparePhotoFromFile(file)
      await offlineWrites.saveCow({ ...cow, photoDataUrl: processed })
      showToast('Foto atualizada')
    } catch (e) {
      console.error('Falha ao trocar foto da vaca', e)
      showToast('Não foi possível trocar a foto.', 'error')
    }
  }

  const handleDeleteEvent = async (ev: CalvingEvent) => {
    const confirmed = await ask('Excluir o parto de '+formatDateBR(ev.date)+' e suas fotos? Esta ação é permanente.')
    if (!confirmed) return
    setDeletingEventId(ev.id)
    try {
      await offlineWrites.deleteCalving(ev.id)
      showToast('Parto removido')
    } catch (e) {
      console.error('Falha ao excluir parto', e)
      showToast('Não foi possível excluir.', 'error')
    } finally {
      setDeletingEventId(null)
    }
  }

  const handleAddPhotoToEvent = async (event: CalvingEvent, photoDataUrl: string) => {
    try {
      const currentPhotos = getEventPhotos(event)
      const nextPhotos = [...currentPhotos, photoDataUrl]
      const nextEvent = { ...event, photos: nextPhotos, photoDataUrl: nextPhotos[0] ?? null }
      await offlineWrites.saveCalving(nextEvent)
      setGalleryEvent(nextEvent)
      showToast('Foto adicionada')
    } catch (e) {
      console.error('Falha ao adicionar foto do parto', e)
      showToast('Não foi possível adicionar a foto.', 'error')
    }
  }

  const handleRemovePhotoFromEvent = async (event: CalvingEvent, index: number) => {
    const photos = getEventPhotos(event)
    if (!photos.length) return
    // The gallery has its own inline confirmation.
    const nextPhotos = photos.filter((_, idx) => idx !== index)
    const nextEvent = { ...event, photos: nextPhotos, photoDataUrl: nextPhotos[0] ?? null }
    try {
      await offlineWrites.saveCalving(nextEvent)
      setGalleryEvent(nextEvent)
      showToast('Foto removida')
    } catch (e) {
      console.error('Falha ao remover foto do parto', e)
      showToast('Não foi possível remover a foto.', 'error')
    }
  }

  const intervals = calvingIntervals(events)
  const lastEvent = events[0] || null
  const breedLabel = cow?.breed || cow?.raca
  const handleAvatarClick = () => {
    if (!cow) return
    if (cow.photoDataUrl) {
      openPhotoViewer(cow.photoDataUrl, cow.name, undefined, 'cow')
    } else {
      setIsCowPhotoPickerOpen(true)
    }
  }

  return (
    <>

      <header className="page-heading">
        <button className="back-link" onClick={onClose}><ArrowLeft size={20}/>Rebanho</button>
        <button className="round-action" onClick={()=>setIsActionsOpen(true)} aria-label="Ações da vaca"><MoreVertical size={20}/></button>
      </header>
      <section className="paper identity">
        <button className="profile-photo" aria-label="Foto da vaca" onClick={handleAvatarClick}>
          <Portrait cow={cow}/><Camera size={24}/>
        </button>
        {isEditingName ? <form onSubmit={e=>{e.preventDefault(); if(canSaveName) saveName()}}>
          <input autoFocus aria-label="Nome da vaca" className="flat-input p-2 w-full" value={nameDraft} onChange={e=>setNameDraft(e.target.value)}/>
          <button type="button" onClick={()=>{setIsEditingName(false);setNameDraft(cow.name)}}>Cancelar</button>
          <button disabled={!canSaveName || savingName}>Salvar</button>
        </form> : <h1>{cow.name}</h1>}
        {breedLabel && <p>{breedLabel}</p>}
        <div className="profile-stats"><div>Partos<strong>{events.length}</strong></div>
          <div>Último parto<strong>{lastEvent ? formatDateBR(lastEvent.date) : '—'}</strong></div>
          <div>Desde o parto<strong>{lastEvent ? formatTimeSince(lastEvent.date) : '—'}</strong></div>
        </div>
        {intervals.latest ? <div className="birth-intervals">
          <div>Último intervalo<strong>{intervals.latest} dias</strong></div>
          <div>Média entre partos<strong>{intervals.average} dias</strong></div>
        </div> : <p className="mt-3 text-xs text-neutral-500">O intervalo aparece após dois partos em datas diferentes.</p>}
      </section>
      <div className="section-heading">
        <h2>Histórico de partos</h2>
        <button className="primary-action" onClick={onNewCalving}><Plus size={16}/>Novo parto</button>
      </div>
      {!events.length && <p className="paper empty-note">Nenhum parto registrado.</p>}
      {events.map((ev,i)=>{
        const photos = getEventPhotos(ev)
        return <article className="paper birth" key={ev.id}>
          <div className="birth-title">
            <span className={ev.sex==='FEMEA' ? 'calf female' : 'calf'}><MaskIcon src={calfIcon} size={27} color="currentColor"/></span>
            <div className="row-info"><strong>{sexLabel(ev.sex)}</strong><small>{formatDateBR(ev.date)} · {formatTimeSince(ev.date)}</small></div>
            <button className="round-action" aria-label={'Opções do parto de '+formatDateBR(ev.date)} onClick={()=>setActiveEventMenu(ev)}><MoreVertical size={19}/></button>
          </div>
          {intervals.previous(ev.date) && <p className="interval-note">{intervals.previous(ev.date)} dias desde o parto anterior</p>}
          <button className={photos.length ? "album" : "add-photo"} onClick={()=>setGalleryEvent(ev)}>
            {photos.length ? <>
              <img loading={i ? 'lazy':'eager'} src={photos[0]} alt={'Parto de '+cow.name+' em '+formatDateBR(ev.date)}/>
              <span><Images size={16}/>{photos.length === 1 ? 'Ver foto' : photos.length+' fotos'}</span>
            </> : <><Camera size={17}/>Adicionar foto</>}
          </button>
        </article>
      })}

      <CalvingGalleryModal cowName={cow.name}
        open={Boolean(galleryEvent)}
        event={galleryEvent}
        onClose={() => setGalleryEvent(null)}
        onAddPhoto={handleAddPhotoToEvent}
        onRemovePhoto={handleRemovePhotoFromEvent}
      />

      <ActionSheet open={isActionsOpen} onClose={() => setIsActionsOpen(false)}>
        <div className='flex flex-col gap-1'>
          <button
            type='button'
            onClick={() => {
              setIsActionsOpen(false)
              setIsEditingName(true)
            }}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110'
            style={{ color: 'var(--text)' }}
          >
            Editar nome
          </button>
          <button
            type='button'
            onClick={() => {
              setIsActionsOpen(false)
              setIsCowPhotoPickerOpen(true)
            }}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110'
            style={{ color: 'var(--text)' }}
          >
            Trocar foto da vaca
          </button>
          <button
            type='button'
            onClick={openDeleteFlow}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110'
            style={{ color: 'var(--danger)' }}
          >
            Excluir vaca...
          </button>
        </div>
      </ActionSheet>

      <ActionSheet open={Boolean(activeEventMenu)} onClose={() => setActiveEventMenu(null)}>
        <div className='flex flex-col gap-1'>
          <button
            type='button'
            onClick={() => {
              if (activeEventMenu) onEditCalving(activeEventMenu)
              setActiveEventMenu(null)
            }}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110'
            style={{ color: 'var(--text)' }}
          >
            Editar parto
          </button>
          <button
            type='button'
            onClick={() => {
              if (activeEventMenu) handleDeleteEvent(activeEventMenu)
              setActiveEventMenu(null)
            }}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110 disabled:opacity-60'
            disabled={Boolean(deletingEventId)}
            style={{ color: 'var(--danger)' }}
          >
            {deletingEventId ? 'Excluindo...' : 'Excluir'}
          </button>
        </div>
      </ActionSheet>

      <Modal
        open={isDeleteConfirmOpen}
        title={cow ? `Excluir ${cow.name}?` : 'Excluir vaca?'}
        onClose={() => setIsDeleteConfirmOpen(false)}
        closeLabel={<X size={14} />}
        closeAriaLabel='Fechar'
        closeOnBackdrop
      >
        <div className='space-y-3'>
          <div className='text-sm' style={{ color: 'var(--muted)' }}>
            Digite <b>{(cow?.name || '').toUpperCase()}</b> para confirmar a exclusão. Essa ação remove a vaca e todo o histórico.
          </div>
          <div className='space-y-2'>
            <div className='text-xs font-semibold' style={{ color: 'var(--muted)' }}>
              Confirmar nome
            </div>
            <input
              value={deleteInput}
              onChange={(e) => setDeleteInput(e.target.value)}
              autoFocus
              className='w-full h-11 rounded-xl border px-3 outline-none'
              style={{
                background: 'var(--surface-2)',
                borderColor: 'var(--border)',
                color: 'var(--text)'
              }}
              placeholder={cow?.name || 'Nome da vaca'}
            />
          </div>
          <div className='flex justify-end gap-2 pt-1'>
            <button
              type='button'
              onClick={() => setIsDeleteConfirmOpen(false)}
              className='h-10 px-4 rounded-xl text-sm font-semibold border transition hover:brightness-110'
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text)'
              }}
            >
              Cancelar
            </button>
            <button
              type='button'
              onClick={confirmDeleteCow}
              disabled={!canDelete || deletingCow}
              className='h-10 px-4 rounded-xl text-sm font-semibold border transition hover:brightness-110 disabled:opacity-60'
              style={{
                background: 'rgba(255, 90, 106, 0.16)',
                borderColor: 'var(--border)',
                color: 'var(--danger)'
              }}
            >
              {deletingCow ? 'Excluindo...' : 'Excluir'}
            </button>
          </div>
        </div>
      </Modal>

      <ActionSheet open={isCowPhotoPickerOpen} onClose={() => setIsCowPhotoPickerOpen(false)}>
        <div className='flex flex-col gap-1'>
          <button
            type='button'
            onClick={() => triggerCowPhotoPick('camera')}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110 flex items-center gap-2'
            style={{ color: 'var(--text)' }}
          >
            <Camera size={16} />
            Tirar foto
          </button>
          <button
            type='button'
            onClick={() => triggerCowPhotoPick('gallery')}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110 flex items-center gap-2'
            style={{ color: 'var(--text)' }}
          >
            <Image size={16} />
            Escolher da galeria
          </button>
          {cow?.photoDataUrl ? (
            <button
              type='button'
              onClick={() => {
                setIsCowPhotoPickerOpen(false)
                handleRemovePhotoFromViewer()
              }}
              className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110'
              style={{ color: 'var(--danger)' }}
            >
              Remover foto
            </button>
          ) : null}
          <button
            type='button'
            onClick={() => setIsCowPhotoPickerOpen(false)}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110'
            style={{ color: 'var(--muted)' }}
          >
            Cancelar
          </button>
        </div>
      </ActionSheet>

      <ImageViewerModal
        open={Boolean(photoViewer.src)}
        src={photoViewer.src}
        title={photoViewer.title}
        onClose={closePhotoViewer}
        onReplace={photoViewer.src ? handleReplacePhotoFromViewer : undefined}
        onRemove={photoViewer.src ? handleRemovePhotoFromViewer : undefined}
        canRemove={Boolean(photoViewer.type === 'cow' ? cow?.photoDataUrl : photoViewer.event?.photoDataUrl)}
      />

      {toast ? (
        <div
          className='fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full border text-sm font-semibold shadow-lg'
          style={{
            background: toast.tone === 'error' ? 'rgba(255, 90, 106, 0.16)' : 'var(--surface)',
            borderColor: 'var(--border)',
            color: toast.tone === 'error' ? 'var(--danger)' : 'var(--text)'
          }}
        >
          {toast.message}
        </div>
      ) : null}

      <input
        ref={cowPhotoCameraInputRef}
        type='file'
        accept='image/*'
        capture='environment'
        className='hidden'
        onChange={(e) => handlePickCowPhoto(e.target.files?.[0])}
      />
      <input
        ref={cowPhotoGalleryInputRef}
        type='file'
        accept='image/*'
        className='hidden'
        onChange={(e) => handlePickCowPhoto(e.target.files?.[0])}
      />
    </>
  )
}

function CalvingGalleryModal({
  cowName,
  open,
  event,
  onClose,
  onAddPhoto,
  onRemovePhoto
}: {
  open: boolean
  cowName: string
  event: CalvingEvent | null
  onClose: () => void
  onAddPhoto: (event: CalvingEvent, photoDataUrl: string) => Promise<void>
  onRemovePhoto: (event: CalvingEvent, photoIndex: number) => Promise<void>
}) {
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const cameraInputRef = React.useRef<HTMLInputElement>(null)
  const galleryInputRef = React.useRef<HTMLInputElement>(null)

  const photos = getEventPhotos(event)
  const hasPhotos = photos.length > 0

  React.useEffect(() => {
    if (!open) setIsPickerOpen(false)
  }, [open])

  React.useEffect(() => {
    setActiveIndex(0)
  }, [event?.id])

  React.useEffect(() => {
    if (!photos.length) {
      setActiveIndex(0)
      return
    }
    setActiveIndex((current) => Math.min(current, photos.length - 1))
  }, [photos.length])

  const dialog = React.useRef<HTMLDialogElement>(null)
  const frame = React.useRef<HTMLDivElement>(null)
  const swipe = React.useRef<number | null>(null)
  const [zoom, setZoom] = useState(false)
  const [confirming, setConfirming] = useState(false)

  React.useLayoutEffect(() => {
    const el = frame.current
    if (!el || !zoom) return
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
  }, [zoom])

  React.useLayoutEffect(() => {
    if (!open) return
    const viewer = dialog.current
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    viewer?.showModal()
    return () => {
      viewer?.close()
      document.body.style.overflow = previous
    }
  }, [open])

  React.useEffect(() => {
    setZoom(false)
    setConfirming(false)
  }, [activeIndex, event?.id, photos.length])

  if (!open || !event) return null

  const triggerPick = (mode: 'camera' | 'gallery') => {
    const targetRef = mode === 'camera' ? cameraInputRef : galleryInputRef
    setIsPickerOpen(false)
    const input = targetRef.current
    if (input) {
      input.value = ''
      input.click()
    }
  }

  const handlePickPhoto = async (file?: File | null) => {
    if (!file) return
    try {
      const processed = await preparePhotoFromFile(file)
      await onAddPhoto(event, processed)
      setActiveIndex(photos.length)
    } catch (e) {
      console.error('Falha ao adicionar foto do parto', e)
      notify('Não foi possível adicionar a foto. Tente novamente.')
    }
  }

  const handleRemove = async () => {
    if (!hasPhotos) return
    try {
      await onRemovePhoto(event, activeIndex)
      setActiveIndex((current) => Math.max(0, Math.min(current, photos.length - 2)))
    } catch (e) {
      console.error('Falha ao remover foto do parto', e)
      notify('Não foi possível remover a foto.')
    }
  }

  const goPrev = () => {
    if (!hasPhotos) return
    setActiveIndex((current) => (current - 1 + photos.length) % photos.length)
  }

  const goNext = () => {
    if (!hasPhotos) return
    setActiveIndex((current) => (current + 1) % photos.length)
  }

  return (
    <dialog className="birth-viewer" ref={dialog} aria-label="Fotos do parto"
      onCancel={e=>{
        e.preventDefault()
        if (isPickerOpen) setIsPickerOpen(false)
        else if (confirming) setConfirming(false)
        else if (zoom) setZoom(false)
        else onClose()
      }}
      onKeyDown={e=>{
        if (zoom || confirming || isPickerOpen) return
        if (e.key === 'ArrowLeft') goPrev()
        if (e.key === 'ArrowRight') goNext()
      }}>
      <header>
        <button aria-label="Fechar" onClick={onClose}><X size={22}/></button>
        <div><h2>{cowName}</h2><p>Parto de {formatDateBR(event.date)} · {sexLabel(event.sex)}</p></div>
        {hasPhotos && <button aria-label={zoom ? 'Reduzir foto' : 'Ampliar foto'} onClick={()=>setZoom(!zoom)}>
          {zoom ? <ZoomOut/> : <ZoomIn/>}
        </button>}
      </header>
      <div className="birth-stage">
        {hasPhotos ? <>
          <img aria-hidden="true" alt="" className="birth-blur" src={photos[activeIndex]}/>
          <div ref={frame} className={zoom ? 'birth-frame enlarged' : 'birth-frame'} key={activeIndex}
            onDoubleClick={()=>setZoom(!zoom)}
            onTouchStart={e=>{swipe.current = e.touches.length === 1 ? e.touches[0].clientX : null}}
            onTouchEnd={e=>{
              if (zoom || swipe.current === null || e.touches.length || confirming) return
              const dx = e.changedTouches[0].clientX - swipe.current
              if (Math.abs(dx)>55) dx>0 ? goPrev() : goNext()
              swipe.current=null
            }}>
            <img src={photos[activeIndex]} alt={'Foto do parto de '+cowName} draggable={false}/>
          </div>
          {photos.length>1 && !zoom && !confirming && <>
            <button aria-label="Foto anterior" onClick={goPrev}><ChevronLeft/></button>
            <button aria-label="Próxima foto" onClick={goNext}><ChevronRight/></button>
            <span aria-live="polite">{activeIndex+1} de {photos.length}</span>
          </>}
        </> : <div className="empty-note"><Camera size={38} className="mx-auto mb-3"/>Nenhuma foto deste parto</div>}
      </div>
      <footer>
        {confirming ? <>
          <strong>Remover esta foto?</strong>
          <button onClick={()=>setConfirming(false)}>Cancelar</button>
          <button className="remove-photo" onClick={()=>{setConfirming(false);handleRemove()}}>Remover</button>
        </> : <>
          {hasPhotos && <button aria-label="Remover foto" onClick={()=>setConfirming(true)}><Trash2 size={19}/></button>}
          <button className="primary-action" onClick={()=>setIsPickerOpen(true)}><Plus size={18}/>Adicionar foto</button>
        </>}
      </footer>
      <ActionSheet open={isPickerOpen} onClose={() => setIsPickerOpen(false)}>
        <div className='flex flex-col gap-1'>
          <button
            type='button'
            onClick={() => triggerPick('camera')}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110 flex items-center gap-2'
            style={{ color: 'var(--text)' }}
          >
            <Camera size={16} />
            Tirar foto
          </button>
          <button
            type='button'
            onClick={() => triggerPick('gallery')}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110 flex items-center gap-2'
            style={{ color: 'var(--text)' }}
          >
            <Image size={16} />
            Escolher da galeria
          </button>
          <button
            type='button'
            onClick={() => setIsPickerOpen(false)}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110'
            style={{ color: 'var(--muted)' }}
          >
            Cancelar
          </button>
        </div>
      </ActionSheet>

      <input
        ref={cameraInputRef}
        type='file'
        accept='image/*'
        capture='environment'
        className='hidden'
        onChange={(e) => handlePickPhoto(e.target.files?.[0])}
      />
      <input
        ref={galleryInputRef}
        type='file'
        accept='image/*'
        className='hidden'
        onChange={(e) => handlePickPhoto(e.target.files?.[0])}
      />
    </dialog>
  )
}

function ActionSheet({
  open,
  onClose,
  children
}: {
  open: boolean
  onClose: () => void
  children: React.ReactNode
}) {
  if (!open) return null
  return (
    <div
      className='fixed inset-0 z-50 flex items-end justify-center px-4 pb-6'
      style={{ background: 'rgba(0,0,0,0.4)' }}
      onClick={onClose}
    >
      <div
        className='w-full max-w-lg rounded-2xl border p-2'
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

function ImageViewerModal({
  open,
  src,
  title,
  onClose,
  onReplace,
  onRemove,
  canRemove = true
}: {
  open: boolean
  src: string | null
  title: string
  onClose: () => void
  onReplace?: (file?: File | null) => void
  onRemove?: () => void
  canRemove?: boolean
}) {
  const [isReplacePickerOpen, setIsReplacePickerOpen] = useState(false)
  const replaceCameraInputRef = React.useRef<HTMLInputElement>(null)
  const replaceGalleryInputRef = React.useRef<HTMLInputElement>(null)
  const [zoom, setZoom] = useState(1)
  const viewportRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (!open) setIsReplacePickerOpen(false)
  }, [open])

  React.useEffect(() => {
    if (open) setZoom(1)
  }, [open, src])

  const triggerReplacePick = (mode: 'camera' | 'gallery') => {
    if (!onReplace) return
    const targetRef = mode === 'camera' ? replaceCameraInputRef : replaceGalleryInputRef
    setIsReplacePickerOpen(false)
    const input = targetRef.current
    if (input) {
      input.value = ''
      input.click()
    }
  }

  const adjustZoom = (delta: number) => {
    setZoom((current) => {
      const next = Math.min(3, Math.max(1, Number((current + delta).toFixed(2))))
      return next
    })
  }

  if (!open || !src) return null
  return (
    <>
      <div
        className='fixed inset-0 z-50 flex flex-col p-4'
        style={{ background: 'var(--bg)' }}
        onClick={onClose}
      >
        <div className='flex flex-col h-full w-full max-w-5xl mx-auto' onClick={(e) => e.stopPropagation()}>
          <div className='flex items-center justify-between gap-2 pb-3'>
            <div className='text-sm font-semibold' style={{ color: 'var(--text)' }}>
              {title}
            </div>
            <div className='flex items-center gap-2 flex-wrap justify-end'>
              <div
                className='inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold'
                style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                <button
                  type='button'
                  onClick={() => adjustZoom(-0.2)}
                  className='h-7 w-7 rounded-full border flex items-center justify-center'
                  style={{ borderColor: 'var(--border)' }}
                  aria-label='Diminuir zoom'
                >
                  -
                </button>
                <span>{`${Math.round(zoom * 100)}%`}</span>
                <button
                  type='button'
                  onClick={() => adjustZoom(0.2)}
                  className='h-7 w-7 rounded-full border flex items-center justify-center'
                  style={{ borderColor: 'var(--border)' }}
                  aria-label='Aumentar zoom'
                >
                  +
                </button>
                <button
                  type='button'
                  onClick={() => setZoom(1)}
                  className='h-7 px-3 rounded-full border'
                  style={{ borderColor: 'var(--border)' }}
                >
                  Reset
                </button>
              </div>
              {onReplace && (
                <button
                  type='button'
                  onClick={() => setIsReplacePickerOpen(true)}
                  className='h-10 px-3 rounded-xl text-sm font-semibold border inline-flex items-center gap-2 transition hover:brightness-110'
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)'
                  }}
                >
                  Trocar
                </button>
              )}
              {onRemove && canRemove && (
                <button
                  type='button'
                  onClick={onRemove}
                  className='h-10 px-3 rounded-xl text-sm font-semibold border transition hover:brightness-110'
                  style={{
                    background: 'rgba(255, 90, 106, 0.16)',
                    borderColor: 'var(--border)',
                    color: 'var(--danger)'
                  }}
                >
                  Remover
                </button>
              )}
              <button
                type='button'
                onClick={onClose}
                className='h-10 w-10 rounded-full border flex items-center justify-center transition hover:brightness-110'
                style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
                aria-label='Fechar visualização'
              >
                <X size={16} />
              </button>
            </div>
          </div>
          <div
            ref={viewportRef}
            className='flex-1 overflow-auto rounded-2xl border bg-white'
            style={{ borderColor: 'var(--border)' }}
            onWheel={(e) => {
              if (!e.ctrlKey) return
              e.preventDefault()
              adjustZoom(e.deltaY > 0 ? -0.1 : 0.1)
            }}
          >
            <div className='min-h-full min-w-full flex items-center justify-center p-3'>
              <img
                src={src}
                alt={title}
                className='object-contain rounded-2xl'
                style={{ transform: `scale(${zoom})`, transformOrigin: 'center center', maxWidth: '100%', maxHeight: '100%' }}
              />
            </div>
          </div>
        </div>
      </div>

      {onReplace ? (
        <>
          <ActionSheet open={isReplacePickerOpen} onClose={() => setIsReplacePickerOpen(false)}>
            <div className='flex flex-col gap-1'>
              <button
                type='button'
                onClick={() => triggerReplacePick('camera')}
                className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110 flex items-center gap-2'
                style={{ color: 'var(--text)' }}
              >
                <Camera size={16} />
                Tirar foto
              </button>
              <button
                type='button'
                onClick={() => triggerReplacePick('gallery')}
                className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110 flex items-center gap-2'
                style={{ color: 'var(--text)' }}
              >
                <Image size={16} />
                Escolher da galeria
              </button>
              <button
                type='button'
                onClick={() => setIsReplacePickerOpen(false)}
                className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110'
                style={{ color: 'var(--muted)' }}
              >
                Cancelar
              </button>
            </div>
          </ActionSheet>

          <input
            ref={replaceCameraInputRef}
            type='file'
            accept='image/*'
            capture='environment'
            className='hidden'
            onChange={(e) => onReplace?.(e.target.files?.[0])}
          />
          <input
            ref={replaceGalleryInputRef}
            type='file'
            accept='image/*'
            className='hidden'
            onChange={(e) => onReplace?.(e.target.files?.[0])}
          />
        </>
      ) : null}
    </>
  )
}

function CalvingModal({
  open,
  cows,
  initialCowId,
  editing,
  onClose,
  onSaved
}: {
  open: boolean
  cows: Cow[]
  initialCowId: string | null
  editing: CalvingEvent | null
  onClose: () => void
  onSaved: () => void
}) {
  const [mode, setMode] = useState<'existing' | 'new'>('existing')
  const [selectedCowId, setSelectedCowId] = useState<string>('')
  const [newCowName, setNewCowName] = useState<string>('')
  const [date, setDate] = useState<string>('')
  const [sex, setSex] = useState<CalvingSex>('FEMEA')
  const [photos, setPhotos] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  React.useEffect(() => setSaveFailed(false), [open])
  const [isPhotoPickerOpen, setIsPhotoPickerOpen] = useState(false)
  const cameraInputRef = React.useRef<HTMLInputElement>(null)
  const galleryInputRef = React.useRef<HTMLInputElement>(null)

  const formatInputDate = (value: Date) => {
    const yyyy = value.getFullYear()
    const mm = String(value.getMonth() + 1).padStart(2, '0')
    const dd = String(value.getDate()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd}`
  }

  const setQuickDate = (offsetDays: number) => {
    const base = new Date()
    base.setHours(12, 0, 0, 0)
    base.setDate(base.getDate() - offsetDays)
    setDate(formatInputDate(base))
  }

  const todayValue = formatInputDate(new Date())
  const yesterdayRef = new Date()
  yesterdayRef.setDate(yesterdayRef.getDate() - 1)
  const yesterdayValue = formatInputDate(yesterdayRef)

  React.useEffect(() => {
    if (!open) {
      setIsPhotoPickerOpen(false)
      return
    }

    // Reset
    if (editing) {
      setMode('existing')
      setSelectedCowId(editing.cowId)
      setNewCowName('')
      setSex(editing.sex)
      setPhotos(getEventPhotos(editing))
      const d = new Date(editing.date)
      setDate(!Number.isNaN(d.getTime()) ? formatInputDate(d) : '')
      return
    }

    const today = new Date()
    setDate(formatInputDate(today))
    setSex('FEMEA')
    setPhotos([])
    setNewCowName('')
    setMode('existing')

    if (initialCowId) {
      setSelectedCowId(initialCowId)
    } else {
      setSelectedCowId(cows[0]?.id || '')
    }
  }, [open, editing?.id, initialCowId, cows])

  const isTodaySelected = date === todayValue
  const isYesterdaySelected = date === yesterdayValue

  const title = editing ? 'Editar parto' : 'Cadastrar novo parto'
  const primaryPhoto = photos[0]

  const handlePickPhoto = async (file?: File | null) => {
    if (!file) return
    try {
      const processed = await preparePhotoFromFile(file)
      setPhotos((prev) => {
        if (!prev.length) return [processed]
        const [, ...rest] = prev
        return [processed, ...rest]
      })
    } catch (e) {
      console.error('Falha ao preparar imagem', e)
      const reason = e instanceof Error && e.message ? ` Detalhe: ${e.message}` : ''
      notify(`Não foi possível carregar a imagem. Tente outra foto ou tire uma foto agora.${reason}`)
    }
  }

  const triggerPhotoPick = (mode: 'camera' | 'gallery') => {
    const targetRef = mode === 'camera' ? cameraInputRef : galleryInputRef
    setIsPhotoPickerOpen(false)
    const input = targetRef.current
    if (input) {
      input.value = ''
      input.click()
    }
  }

  const canSave = (() => {
    if (!date) return false
    if (mode === 'new') return !!newCowName.trim()
    return !!selectedCowId
  })()

  const save = async () => {
    if (!canSave) return
    setSaveFailed(false)
    setSaving(true)

    try {
      let cowId = selectedCowId

      if (mode === 'new') {
        const name = newCowName.trim()
        cowId = crypto.randomUUID()
        await offlineWrites.saveCow({ id: cowId, name })
      }

      const evId = editing?.id || crypto.randomUUID()
      const photoList = photos.filter(Boolean)
      const ev: CalvingEvent = {
        ...(editing || {}),
        id: evId,
        cowId,
        date: toDateTime(date),
        sex,
        photos: photoList,
        photoDataUrl: photoList[0] ?? null
      }
      await offlineWrites.saveCalving(ev)
      onSaved()
    } catch (e) {
      console.error('Falha ao salvar parto', e)
      setSaveFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const primaryLabel = editing ? 'Salvar alterações' : 'Registrar parto'

  return (
    <>
      <Modal
        open={open}
        title={title}
        onClose={onClose}
        closeOnBackdrop
        closeLabel={<X size={14} />}
        closeAriaLabel='Fechar'
      >
        <div
          className='space-y-4'
          style={{
            paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))'
          }}
        >
          <div
            className='rounded-2xl border p-4 space-y-3'
            style={{
              background: 'var(--surface-2)',
              borderColor: 'var(--border)',
              boxShadow: '0 18px 40px -32px var(--shadow)'
            }}
          >
            <div className='flex items-center justify-between gap-2'>
              <div
                className='text-[11px] font-semibold uppercase tracking-wide'
                style={{ color: 'var(--muted)', letterSpacing: '0.06em' }}
              >
                Vaca (obrigatória)
              </div>
              {!editing && (
                <button
                  type='button'
                  onClick={() => {
                    if (mode === 'existing') {
                      setMode('new')
                      setNewCowName('')
                      setSelectedCowId('')
                    } else {
                      setMode('existing')
                    }
                  }}
                  className='h-9 px-3 rounded-full text-xs font-semibold border inline-flex items-center gap-2 transition hover:brightness-110'
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)'
                  }}
                >
                  {mode === 'new' ? (
                    'Selecionar vaca'
                  ) : (
                    <>
                      <Plus size={14} />
                      Nova vaca
                    </>
                  )}
                </button>
              )}
            </div>

            {!editing ? (
              mode === 'existing' ? (
                <div className='relative'>
                  <Search
                    size={16}
                    className='absolute left-3 top-1/2 -translate-y-1/2'
                    style={{ color: 'var(--muted)' }}
                  />
                  <select
                    value={selectedCowId}
                    onChange={(e) => setSelectedCowId(e.target.value)}
                    className='w-full h-11 rounded-xl border pl-9 pr-3 outline-none appearance-none'
                    style={{
                      background: 'var(--surface-2)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)'
                    }}
                  >
                    {cows.map((cow) => (
                      <option key={cow.id} value={cow.id}>
                        {cow.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className='relative'>
                  <Search
                    size={16}
                    className='absolute left-3 top-1/2 -translate-y-1/2'
                    style={{ color: 'var(--muted)' }}
                  />
                  <input
                    value={newCowName}
                    onChange={(e) => setNewCowName(e.target.value)}
                    placeholder='Nome da vaca...'
                    className='w-full h-11 rounded-xl border pl-9 pr-3 outline-none'
                    style={{
                      background: 'var(--surface-2)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)'
                    }}
                  />
                </div>
              )
            ) : (
              <div
                className='rounded-xl border px-3 py-2 text-sm'
                style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--muted)' }}
              >
                Vaca do registro:{' '}
                <b style={{ color: 'var(--text)' }}>{cows.find((c) => c.id === editing.cowId)?.name || 'Vaca'}</b>
              </div>
            )}
          </div>

          <div
            className='rounded-2xl border p-4 space-y-4'
            style={{
              background: 'var(--surface-2)',
              borderColor: 'var(--border)',
              boxShadow: '0 18px 40px -32px var(--shadow)'
            }}
          >
            <div
              className='text-[11px] font-semibold uppercase tracking-wide'
              style={{ color: 'var(--muted)', letterSpacing: '0.06em' }}
            >
              Informações do parto
            </div>

            <div className='space-y-2'>
              <div className='flex items-center justify-between gap-3 flex-wrap'>
                <div
                  className='text-[11px] font-semibold uppercase tracking-wide'
                  style={{ color: 'var(--muted)', letterSpacing: '0.06em' }}
                >
                  Data do parto (obrigatória)
                </div>
                <div className='flex items-center gap-2'>
                  <button
                    type='button'
                    onClick={() => setQuickDate(0)}
                    className='h-9 px-4 rounded-full text-xs font-semibold border transition'
                    style={{
                      background: isTodaySelected ? 'var(--accent)' : 'var(--surface)',
                      borderColor: isTodaySelected ? 'var(--accent)' : 'var(--border)',
                      color: isTodaySelected ? 'var(--accent-ink)' : 'var(--text)',
                      boxShadow: isTodaySelected ? '0 12px 32px -22px var(--shadow)' : 'none'
                    }}
                  >
                    Hoje
                  </button>
                  <button
                    type='button'
                    onClick={() => setQuickDate(1)}
                    className='h-9 px-4 rounded-full text-xs font-semibold border transition'
                    style={{
                      background: isYesterdaySelected ? 'var(--accent)' : 'var(--surface)',
                      borderColor: isYesterdaySelected ? 'var(--accent)' : 'var(--border)',
                      color: isYesterdaySelected ? 'var(--accent-ink)' : 'var(--text)',
                      boxShadow: isYesterdaySelected ? '0 12px 32px -22px var(--shadow)' : 'none'
                    }}
                  >
                    Ontem
                  </button>
                </div>
              </div>
              <div className='relative'>
                <CalendarDays
                  size={16}
                  className='absolute left-3 top-1/2 -translate-y-1/2'
                  style={{ color: 'var(--muted)' }}
                />
                <input
                  type='date'
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className='w-full h-12 rounded-xl border pl-10 pr-3 outline-none text-sm'
                  style={{
                    background: 'var(--surface-2)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)'
                  }}
                />
              </div>
            </div>

            <div className='space-y-2'>
              <div
                className='text-[11px] font-semibold uppercase tracking-wide'
                style={{ color: 'var(--muted)', letterSpacing: '0.06em' }}
              >
                Sexo
              </div>
              <div className='grid grid-cols-2 gap-2'>
                <button
                  type='button'
                  onClick={() => setSex('MACHO')}
                  className='h-12 rounded-full border px-4 text-sm font-semibold flex items-center justify-center gap-2 transition'
                  style={{
                    background: sex === 'MACHO' ? 'rgba(124, 205, 42, 0.12)' : 'var(--surface-2)',
                    borderColor: sex === 'MACHO' ? 'var(--accent)' : 'var(--border)',
                    color: sex === 'MACHO' ? 'var(--text)' : 'var(--muted)',
                    boxShadow: sex === 'MACHO' ? '0 12px 32px -22px var(--shadow)' : 'none'
                  }}
                >
                  <CircleDot size={16} />
                  Macho
                </button>
                <button
                  type='button'
                  onClick={() => setSex('FEMEA')}
                  className='h-12 rounded-full border px-4 text-sm font-semibold flex items-center justify-center gap-2 transition'
                  style={{
                    background: sex === 'FEMEA' ? 'rgba(124, 205, 42, 0.12)' : 'var(--surface-2)',
                    borderColor: sex === 'FEMEA' ? 'var(--accent)' : 'var(--border)',
                    color: sex === 'FEMEA' ? 'var(--text)' : 'var(--muted)',
                    boxShadow: sex === 'FEMEA' ? '0 12px 32px -22px var(--shadow)' : 'none'
                  }}
                >
                  <Circle size={16} />
                  Fêmea
                </button>
              </div>
            </div>
          </div>

          <div
            className='rounded-2xl border p-4 space-y-3'
            style={{
              background: 'var(--surface-2)',
              borderColor: 'var(--border)',
              boxShadow: '0 18px 40px -32px var(--shadow)'
            }}
          >
            <div
              className='text-[11px] font-semibold uppercase tracking-wide'
              style={{ color: 'var(--muted)', letterSpacing: '0.06em' }}
            >
              Foto
            </div>

            {primaryPhoto ? (
              <div
                className='rounded-xl border overflow-hidden relative'
                style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
              >
                {photos.length > 1 ? (
                  <div
                    className='absolute top-3 left-3 text-[11px] font-semibold px-2 py-1 rounded-full border'
                    style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  >
                    {`1/${photos.length}`}
                  </div>
                ) : null}
                <img src={primaryPhoto} alt='Preview da foto' className='w-full h-48 object-cover' />
                <div className='absolute inset-x-3 bottom-3 flex justify-end gap-2'>
                  <button
                    type='button'
                    onClick={() => setIsPhotoPickerOpen(true)}
                    className='h-10 px-4 rounded-full text-sm font-semibold border inline-flex items-center gap-2 transition hover:brightness-110'
                    style={{
                      background: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)'
                    }}
                  >
                    Trocar
                  </button>
                  <button
                    type='button'
                    onClick={() => setPhotos((prev) => prev.slice(1))}
                    className='h-10 px-4 rounded-full text-sm font-semibold border transition hover:brightness-110'
                    style={{
                      background: 'rgba(255, 90, 106, 0.16)',
                      borderColor: 'var(--border)',
                      color: 'var(--danger)'
                    }}
                  >
                    Remover
                  </button>
                </div>
              </div>
            ) : (
              <button
                type='button'
                onClick={() => setIsPhotoPickerOpen(true)}
                className='h-12 px-4 rounded-xl border inline-flex items-center gap-2 transition hover:brightness-110 text-sm font-semibold'
                style={{
                  background: 'var(--surface-2)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)'
                }}
              >
                <Camera size={18} />
                Adicionar foto (opcional)
              </button>
            )}
          </div>

          <div className='space-y-2 pt-1'>
            <button
              type='button'
              onClick={save}
              disabled={!canSave || saving}
              className='w-full h-12 rounded-full text-sm font-semibold border transition disabled:opacity-60'
              style={{
                background: 'var(--accent)',
                borderColor: 'var(--accent)',
                color: 'var(--accent-ink)',
                boxShadow: '0 16px 40px -26px var(--shadow)'
              }}
            >
              {saving ? 'Salvando...' : saveFailed ? 'Falha ao salvar. Tentar novamente' : primaryLabel}
            </button>
            <button
              type='button'
              onClick={onClose}
              className='w-full h-11 rounded-full text-sm font-semibold border transition hover:brightness-110'
              style={{
                background: 'transparent',
                borderColor: 'var(--border)',
                color: 'var(--muted)'
              }}
            >
              Cancelar
            </button>
          </div>
        </div>
      </Modal>

      <ActionSheet open={isPhotoPickerOpen} onClose={() => setIsPhotoPickerOpen(false)}>
        <div className='flex flex-col gap-1'>
          <button
            type='button'
            onClick={() => triggerPhotoPick('camera')}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110 flex items-center gap-2'
            style={{ color: 'var(--text)' }}
          >
            <Camera size={16} />
            Tirar foto
          </button>
          <button
            type='button'
            onClick={() => triggerPhotoPick('gallery')}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110 flex items-center gap-2'
            style={{ color: 'var(--text)' }}
          >
            <Image size={16} />
            Escolher da galeria
          </button>
          <button
            type='button'
            onClick={() => setIsPhotoPickerOpen(false)}
            className='w-full text-left px-3 py-3 rounded-xl transition hover:brightness-110'
            style={{ color: 'var(--muted)' }}
          >
            Cancelar
          </button>
        </div>
      </ActionSheet>

      <input
        ref={cameraInputRef}
        type='file'
        accept='image/*'
        capture='environment'
        className='hidden'
        onChange={(e) => handlePickPhoto(e.target.files?.[0])}
      />
      <input
        ref={galleryInputRef}
        type='file'
        accept='image/*'
        className='hidden'
        onChange={(e) => handlePickPhoto(e.target.files?.[0])}
      />
    </>
  )
}

function NewCowModal({
  open,
  onClose,
  onSaved
}: {
  open: boolean
  onClose: () => void
  onSaved: (cow: Cow) => void
}) {
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  React.useEffect(() => setSaveFailed(false), [open])

  React.useEffect(() => {
    if (open) setName('')
  }, [open])

  const canSave = Boolean(name.trim())

  const save = async () => {
    const trimmedName = name.trim()
    if (!trimmedName) return
    setSaveFailed(false)
    setSaving(true)
    try {
      const newCow: Cow = { id: crypto.randomUUID(), name: trimmedName }
      await offlineWrites.saveCow(newCow)
      onSaved(newCow)
    } catch (e) {
      console.error('Falha ao salvar vaca', e)
      setSaveFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} title='Nova vaca' onClose={onClose} closeOnBackdrop>
      {saveFailed && <p role='alert'>Não foi possível salvar. Tente novamente.</p>}
      <div className='space-y-4'>
        <div className='space-y-2'>
          <div className='text-xs font-semibold' style={{ color: 'var(--muted)' }}>
            Nome da vaca
          </div>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder='Nome da vaca...'
            className='w-full h-11 rounded-xl border px-3 outline-none'
            style={{
              background: 'var(--surface-2)',
              borderColor: 'var(--border)',
              color: 'var(--text)'
            }}
          />
        </div>

        <div className='flex gap-2 pt-2'>
          <button
            type='button'
            onClick={save}
            disabled={!canSave || saving}
            className='flex-1 h-11 rounded-xl text-sm font-semibold border transition disabled:opacity-60'
            style={{
              background: 'var(--accent, var(--primary, #b8ff2c))',
              borderColor: 'transparent',
              color: 'var(--accentText, #07110a)'
            }}
          >
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
          <button
            type='button'
            onClick={onClose}
            className='h-11 px-4 rounded-xl text-sm font-semibold border transition hover:brightness-110'
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)'
            }}
          >
            Cancelar
          </button>
        </div>
      </div>
    </Modal>
  )
}
