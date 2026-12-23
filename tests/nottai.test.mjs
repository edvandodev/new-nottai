import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCents, money } from '../src/services/money.ts'
import { calvingIntervals } from '../src/pages/reproduction/intervals.ts'
import { categories, categoryName, resolveCategory, summarize, annualExpenses } from '../src/pages/payments/expenses.ts'

test('real, centavos e valores colados de um extrato',()=>{
  for (const [text,cents] of [['1250',125000],['R$ 1.250,50',125050],['2.2',220],['2,20',220],['0,01',1],['1.000',100000]]) {
    assert.equal(parseCents(text),cents)
    assert.equal(parseCents(money(cents)),cents)
  }
  for (const text of ['-35','1,999','1.1.1','abc','']) assert.equal(parseCents(text),0)
})

test('categorias ignoram variações de espaço, acento e caixa',()=>{
  const keys = Object.keys(categories)
  assert.equal(resolveCategory('  combustivel ',keys),'fuel')
  const key = resolveCategory('  Frete    de leite ',keys)
  assert.equal(categoryName(key),'Frete de leite')
  assert.equal(resolveCategory('FRETE DE LEITE',[...keys,key]),key)
  const items = [...keys,key].map(category=>({category,cents:100,date:'2026-12-01'}))
  assert.equal(summarize(items,'2026-12').total,800)
  assert.equal(annualExpenses(items,'2026')[11].value,800)
})

test('intervalos usam datas distintas, inclusive ano bissexto, em qualquer ordem',()=>{
  const dates = ['2023-03-01','2024-03-01','2025-03-01','2025-03-01','inválida']
  const result = calvingIntervals(dates.map(date=>({date})))
  assert.equal(result.latest,365)
  assert.equal(result.average,366)
  assert.equal(result.previous('2024-03-01'),366)
  assert.equal(result.previous('2023-03-01'),undefined)
  assert.equal(calvingIntervals([]).average,null)
  assert.equal(calvingIntervals([{date:'2025-03-01'}]).average,null)
})

test('mudanças de horário não deslocam o intervalo entre datas locais',()=>{
  const result = calvingIntervals([{date:'2026-03-08T23:40:00'},{date:'2026-03-09T00:10:00'}])
  assert.equal(result.latest,1)
})
