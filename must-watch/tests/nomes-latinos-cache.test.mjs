// O cache dos nomes latinos no aparelho (services/nomesLatinos.js): passar do limite não pode tirar da memória um nome
// que está na tela (16/12/2026: os atores do Kamen Rider voltavam para o japonês meio segundo depois de abrir)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lembrarNomeLatino, nomeLatinoDe } from '@/services/nomesLatinos'

test('o limite do cache guarda os mais recentes e não apaga da memória quem já foi lido', async () => {
  lembrarNomeLatino(5, 'Hiro Mizushima') // id pequeno: o objeto ordena as chaves numéricas pelo número
  for (let id = 10000; id < 11600; id++) lembrarNomeLatino(id, `Pessoa ${id}`)
  await new Promise((r) => setTimeout(r, 700)) // a gravação no aparelho espera 500 ms
  assert.equal(nomeLatinoDe({ id: 5, nome: '水嶋ヒロ' }), 'Hiro Mizushima')
  assert.equal(nomeLatinoDe({ id: 11599, nome: '山口祥行' }), 'Pessoa 11599')
})
