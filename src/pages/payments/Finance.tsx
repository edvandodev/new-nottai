import { Skeleton } from '@/components/Skeleton'
import { notify } from '@/components/feedback'
import React, {useEffect, useRef, useState} from 'react'
import {ChevronLeft, ChevronRight, Milk, Fuel, Wrench, Zap, Tag, Package, Pill, Plus, Wheat, X} from 'lucide-react'
import {FirebaseFirestore} from '@capacitor-firebase/firestore'
import {firestoreService} from '../../services/firestore'
import {annualExpenses, categories, Category, Expense, localDate, monthlyBalance, monthLabel, moveMonth, categoryName, resolveCategory, summarize} from './expenses'
import type { Payment, Sale } from '@/types'
import { getMonthlyTotals, mergeSales } from '../reports/sales'
import { MoneyInput } from '@/components/MoneyInput'
import { money, parseCents } from '@/services/money'
import './finance.css'

const icons: Record<string,typeof Wheat> = {energy:Zap, fuel:Fuel, maintenance:Wrench, feed:Wheat, medicine:Pill, milking:Milk, other:Package}
const keys = Object.keys(categories) as Category[]

function Trend({items,month}:{items:Expense[],month:string}) {
  const year = month.slice(0,4)
  const [active,setActive] = useState(Number(month.slice(5))-1)
  const series = annualExpenses(items,year)
  const total = series.reduce((sum,p)=>sum+p.value,0)
  const peak = Math.max(...series.map(p=>p.value))
  const step = 300 / series.length
  const points = series.map((p,i)=>({...p,x:(i+0.5)*step,y:92-76*p.value/(peak||1)}))
  const path = points.map(({x,y},i)=>{
    const mid = x-step/2
    return i ? `C${mid} ${points[i-1].y} ${mid} ${y} ${x} ${y}` : `M${x} ${y}`
  }).join(' ')
  const selected = points[active]
  return <section className="cost-card">
    <div className="section-heading">
      <h2>Despesas de {year}</h2>
      <strong className="text-sm">{money(total)}</strong>
    </div>
    {peak ? <>
      <div className="mt-3" aria-live="polite"><strong className="text-2xl font-medium">{money(selected.value)}</strong> <small>{monthLabel(selected.key).split(' ')[0]}</small></div>
      <div className="relative">
        <svg viewBox="0 0 300 105" width="100%" aria-hidden>
          <defs><linearGradient id="expense-shade" x2="0" y2="1">
            <stop stopColor="#a4ef46" stopOpacity=".43"/><stop offset="1" stopColor="#a4ef46" stopOpacity="0"/>
          </linearGradient></defs>
          <path d={path+' V100 H'+points[0].x+' Z'} fill="url(#expense-shade)"/>
          <path d={'M0 '+selected.y+' H300 M'+selected.x+' '+selected.y+' V100'} stroke="#bcc1b8" strokeDasharray="2 3"/>
          <path d={path} fill="none" stroke="#181915" strokeWidth="1.65"/>
          <circle cx={selected.x} cy={selected.y} r="10" fill="#97e93755"/>
          {points.map(({key,x,y},i)=><circle key={key} cx={x} cy={y} r={i===active?5:2.5} fill={i===active?'#adff40':'#161713'} stroke={i===active?'#448522':'none'}/>)}
        </svg>
        <div className="absolute inset-0 grid grid-cols-12">
          {points.map(({key,value},i)=><button className="flex items-end justify-center text-[11px] text-neutral-600 aria-pressed:font-bold aria-pressed:text-black" key={key} aria-label={monthLabel(key)+' '+money(value)} aria-pressed={active===i} onClick={()=>setActive(i)}>{monthLabel(key).slice(0,3)}</button>)}
        </div>
        <div className="h-5" aria-hidden/>
      </div>
    </> : <p className="text-sm mt-4 text-neutral-500">Sem despesas registradas em {year}.</p>}
  </section>
}

function Editor({initial,available,close,save}:{initial:Expense,available:Category[],close:()=>void,save:(item:Expense,remove:boolean)=>void}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(()=>{ref.current?.showModal()},[])
  const [item,setItem] = useState(initial)
  const [amount,setAmount] = useState(initial.cents?money(initial.cents):'')
  const [remove,setRemove] = useState(false)
  const cents = parseCents(amount)
  const [custom,setCustom] = useState<string|null>(null)
  const category = custom===null ? item.category : resolveCategory(custom,available)
  const valid = cents>0 && (custom===null || !!custom.trim())
  return <dialog ref={ref} className="expense-editor" aria-labelledby="expense-title" onClose={close}>
    <div className="section-heading">
      <h2 id="expense-title">{remove?'Excluir gasto?':item.id?'Editar gasto':'Novo gasto'}</h2>
      <button aria-label="Fechar" className="round-action" onClick={close}><X size={18}/></button>
    </div>
    {remove ? <>
      <p className="my-5">{categoryName(initial.category)} · {money(initial.cents)} · {initial.date.split('-').reverse().join('/')}</p>
      <div className="flex justify-between"><button onClick={()=>setRemove(false)}>Cancelar</button>
        <button className="text-red-700 font-semibold" onClick={()=>save(initial,true)}>Confirmar exclusão</button></div>
    </> : <form onSubmit={e=>{e.preventDefault(); if(valid) save({...item,category,cents},false)}}>
      <div className="grid grid-cols-2 gap-2 my-4 category-options">
        {available.map(key=>{
          const Icon=icons[key] || Tag
          return <button key={key} type="button" aria-pressed={custom===null && item.category===key} onClick={()=>{setCustom(null);setItem({...item,category:key})}}><Icon size={18}/>{categoryName(key)}</button>
        })}
        <button type="button" aria-pressed={custom!==null} onClick={()=>setCustom('')}><Plus size={18}/>Nova categoria</button>
      </div>
      {custom!==null && <label>Nome da categoria
        <input autoFocus required maxLength={32} value={custom} placeholder="Ex. Transporte" onChange={e=>setCustom(e.target.value)}/>
        <small>{available.includes(category) && custom.trim() ? 'Será usada a categoria '+categoryName(category) : 'Salve o gasto para reutilizar esta categoria.'}</small>
      </label>}
      <label>Valor total da nota
        <MoneyInput required value={amount} onValue={setAmount}/>
      </label>
      {amount && !cents && <p role="alert" className="text-red-700 text-xs">Informe um valor positivo, como 1.250,50.</p>}
      <label>Data<input type="date" required min="1000-01-01" max="9999-12-31" value={item.date} onChange={e=>setItem({...item,date:e.target.value})}/></label>
      <label>Observação (opcional)<input maxLength={180} placeholder="Fornecedor ou número da nota" value={item.note} onChange={e=>setItem({...item,note:e.target.value})}/></label>
      <div className="flex gap-4 mt-5">
        {item.id && <button className="text-red-700" type="button" onClick={()=>setRemove(true)}>Excluir</button>}
        <button className="primary-action flex-1 disabled:opacity-40" disabled={!valid}>Salvar gasto</button>
      </div>
    </form>}
  </dialog>
}

export function Finance({uid,sales,payments,children}:{uid:string,sales:Sale[],payments:Payment[],children:React.ReactNode}) {
  const today=localDate(new Date())
  const [month,setMonth]=useState(today.slice(0,7))
  const [costs,setCosts]=useState(true)
  const [editor,setEditor]=useState<Expense|null>(null)
  const [catalog,setCatalog] = useState<Category[]>([])
  const catalogPath = 'users/'+uid+'/settings/expenseCategories'
  useEffect(()=>{
    let live = true
    firestoreService.getDoc<Record<string,Category>>(catalogPath).then(data=>{
      if (live && data) setCatalog(prev=>Array.from(new Set([
        ...prev,...Object.values(data).filter(k=>typeof k==='string' && k.startsWith('custom:'))
      ])))
    }).catch(()=>{if(live) notify('Não foi possível consultar todas as categorias. Mostrando as já usadas.')})
    return ()=>{live=false}
  },[catalogPath])
  const [items,setItems]=useState<Expense[]|null>(null)
  const [retry,setRetry]=useState(0)
  const [failed,setFailed]=useState(false)
  const [writeError,setWriteError]=useState(false)
  const [pending,setPending]=useState(0)
  const path='users/'+uid+'/expenses'
  useEffect(()=>{
    let live=true
    const fail=()=>{if(live) setFailed(true)}
    // Avoid registering a discarded StrictMode effect with the same timestamp ID on web.
    const listener=Promise.resolve().then(()=>{
      if (!live) return
      return FirebaseFirestore.addCollectionSnapshotListener<Expense>({reference:path},(event,error)=>{
        if(!live) return
        if(error || !event) return fail()
        setItems(event.snapshots.map(s=>({...s.data!,id:s.id})))
      })
    })
    listener.catch(fail)
    return ()=>{
      live=false
      void listener.then(callbackId=>callbackId ? FirebaseFirestore.removeSnapshotListener({callbackId}) : undefined).catch(console.error)
    }
  },[path,retry])

  function save(item:Expense,remove:boolean){
    const id=item.id || crypto.randomUUID()
    const ref=path+'/'+id
    setEditor(null)
    setMonth(item.date.slice(0,7))
    setPending(n=>n+1)
    const data = {...item,id}
    const category = item.category
    const newCategory = category.startsWith('custom:') && !catalog.includes(category)
    const write = remove ? firestoreService.deleteDoc(ref)
      : newCategory ? FirebaseFirestore.writeBatch({operations:[
        {type:'set',reference:ref,data},
        {type:'set',reference:catalogPath,options:{merge:true},
          data:{[category.normalize('NFC').toLocaleLowerCase('pt-BR')]:category}}
      ]})
      : firestoreService.setDoc(ref,data,false)
    write.then(()=>{
      if (newCategory && !remove) setCatalog(prev=>Array.from(new Set([...prev,category])))
      notify(remove?'Gasto excluído.':item.id?'Gasto atualizado.':'Gasto registrado.')
    }).catch(()=>setWriteError(true)).finally(()=>setPending(n=>n-1))
  }
  const {rows,total}=summarize(items||[],month)
  const [year,monthNumber] = month.split('-').map(Number)
  const months = React.useMemo(
    () => getMonthlyTotals(mergeSales(sales, payments), year),
    [sales, payments, year]
  )
  const revenue = Math.round(months[monthNumber-1].totalValue * 100)
  const {balance, margin, spent} = monthlyBalance(revenue, total)
  const marginText = margin === null ? '—' : margin.toLocaleString('pt-BR', {style:'percent', maximumFractionDigits:1})
  return <div className="finance" data-theme="flat-lime">
    <div className="page-heading">
      <h1>Financeiro</h1>
      {costs && <button className="primary-action" onClick={()=>setEditor({id:'',date:today.startsWith(month)?today:month+'-01',category:'feed',note:'',cents:0})}><Plus size={17}/> Novo gasto</button>}
    </div>
    <div className="cost-tabs">
      <button aria-pressed={costs} onClick={()=>setCosts(true)}>Gastos</button>
      <button aria-pressed={!costs} onClick={()=>setCosts(false)}>Pagamentos</button>
    </div>
    {pending>0 && <p role="status">Aguardando sincronização. Mantenha o app aberto.</p>}
    {writeError && <button role="alert" className="text-red-700" onClick={()=>setWriteError(false)}>A alteração não foi sincronizada. Confira os lançamentos e tente novamente. ×</button>}
    {!costs ? children : <>
      <div className="section-heading">
        <button className="round-action" aria-label="Mês anterior" onClick={()=>setMonth(moveMonth(month,-1))}><ChevronLeft size={19}/></button>
        <strong>{monthLabel(month)}</strong>
        <button className="round-action" aria-label="Próximo mês" onClick={()=>setMonth(moveMonth(month,1))}><ChevronRight size={19}/></button>
      </div>
      {failed ? <button onClick={()=>{setFailed(false);setRetry(n=>n+1)}}>Falha ao carregar gastos. Tentar novamente</button> : !items ? <Skeleton compact/> : <>
        <section className="cost-hero">
          <div className="min-w-0">
            <span>Faturamento do mês</span>
            <strong>{money(revenue)}</strong>
            <div className="mt-3 flex items-center gap-1.5">
              <span aria-hidden className="w-2.5 h-2.5 rounded-full" style={{background:balance<0?'#9d2920':'#172610'}}/>
              Gastos do mês
            </div>
            <b>{money(total)}</b>
          </div>
          <div className="cost-gauge" role="img" aria-label={
            margin === null ? 'Sem faturamento para calcular a margem' :
            'Gastos de '+money(total)+' sobre '+money(revenue)+'. Margem estimada de '+marginText
          }>
            <svg viewBox="0 0 120 68" width="100%" aria-hidden>
              <g fill="none" strokeWidth="7" strokeLinecap="round">
                <path d="M6 61 A54 54 0 0 1 114 61" stroke="#ffffff95"/>
                {spent > 0 && <path d="M6 61 A54 54 0 0 1 114 61" stroke={balance<0?'#9d2920':'#172610'}
                  pathLength="1" strokeDasharray={spent+' 1'}/>}
              </g>
              <circle cx={60-54*Math.cos(Math.PI*spent)} cy={61-54*Math.sin(Math.PI*spent)}
                r="5" stroke="white" strokeWidth="2" fill={balance<0?'#9d2920':'#172610'}/>
            </svg>
            <div><b>{marginText}</b><span>Margem estimada</span></div>
          </div>
          <div className="cost-balance">
            <span>{balance<0?'Prejuízo estimado':'Saldo estimado'}</span>
            <b>{money(balance)}</b>
          </div>
        </section>
        <React.Fragment key={month}><Trend month={month} items={items}/></React.Fragment>
        <section className="cost-card">
          <h2>Lançamentos do mês</h2>
          {!rows.length && <p className="text-sm mt-3 text-neutral-500">Use “Novo gasto” para registrar o valor da nota de ração ou outro gasto.</p>}
          {rows.map(item=>{
            const Icon=icons[item.category] || Tag
            return <button className="cost-row" key={item.id} onClick={()=>setEditor(item)}>
              <Icon size={19}/><span className="flex-1 min-w-0">{categoryName(item.category)}<small className="block truncate">{item.date.slice(8)}/{item.date.slice(5,7)} {item.note}</small></span>
              <b>{money(item.cents)}</b><ChevronRight size={14}/>
            </button>
          })}
        </section>
      </>}
    </>}
    {editor && <Editor available={Array.from(new Set([...keys,...catalog,...(items||[]).map(e=>e.category),editor.category]))} initial={editor} close={()=>setEditor(null)} save={save}/>}
  </div>
}
