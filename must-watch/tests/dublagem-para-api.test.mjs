import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { camposDoFirestore } from '../src/utils/dadosPublicos.js'
import { dublagemParaApi, FONTES_DA_API } from '../src/utils/dublagemParaApi.js'

// o documento real de dublagens/filme:37247 (A Primeira Noite de um Homem), como a borda o serve (REST)
const rest = JSON.parse(readFileSync(new URL('./fixtures/dublagem-filme-37247-rest.json', import.meta.url), 'utf8'))
const doc = camposDoFirestore(rest.fields)
const api = dublagemParaApi(doc, { tipo: 'filme', id: 37247 })

test('cabeçalho no formato do TMDB: id numérico e media_type', () => {
  assert.equal(api.id, 37247)
  assert.equal(api.media_type, 'movie')
  assert.equal(dublagemParaApi(doc, { tipo: 'serie', id: 1 }).media_type, 'tv')
  assert.equal(api.reviewed, true) // revisao.status: conferida
  assert.match(api.updated_at, /^\d{4}-\d{2}-\d{2}T/)
})

test('versões da ficha, com os campos em inglês', () => {
  assert.deepEqual(api.versions.map((v) => [v.id, v.studio]), [['v1', 'Herbert Richers'], ['v2', 'Herbert Richers'], ['v3', 'Estúdio de Cinema'], ['v4', 'Centauro']])
  assert.deepEqual(Object.keys(api.versions[0]), ['id', 'studio', 'director', 'translator', 'year', 'media'])
})

test('elenco pelo id do ator no TMDB; dublador com tmdb_id OU mw_id; fonte mapeada', () => {
  assert.equal(api.cast.length, 15)
  assert.equal(api.cast.reduce((n, c) => n + c.dubbing.length, 0), 49)
  const ator = api.cast.find((c) => c.id === 8495)
  const elza = ator.dubbing.find((d) => d.voice_actor.mw_id === 'mw-elza-martins')
  assert.deepEqual(elza.voice_actor, { tmdb_id: null, mw_id: 'mw-elza-martins', name: 'Elza Martins' })
  assert.deepEqual(elza.versions, ['v1'])
  assert.deepEqual(elza.studios, ['Herbert Richers'])
  assert.equal(elza.source, 'dublagem_wiki')
  assert.ok(api.cast.every((c) => Number.isInteger(c.id)))
})

test('linha sem estúdio herda o da versão; cada pessoa sai com um nome só', () => {
  const v3 = api.cast.flatMap((c) => c.dubbing).filter((d) => d.versions.join() === 'v3')
  assert.ok(v3.length && v3.every((d) => d.studios.join() === 'Estúdio de Cinema'))
  const dario = [...api.cast.flatMap((c) => c.dubbing.map((d) => d.voice_actor)), ...api.additional_voices.map((v) => v.voice_actor)]
    .filter((v) => v.mw_id === 'mw-dario-lourenco').map((v) => v.name)
  assert.ok(dario.length >= 2)
  assert.deepEqual([...new Set(dario)], ['Dário Lourenço'])
})

test('nada de foto, imagem ou campo interno na resposta', () => {
  const texto = JSON.stringify(api)
  assert.doesNotMatch(texto, /firebasestorage|image\.tmdb|"foto"|"imagem"|autoImport|revisao/)
  assert.ok(texto.length < 16000, `resposta com ${texto.length} bytes`)
})

test('vozes adicionais com fonte e nota', () => {
  assert.equal(api.additional_voices.length, 35)
  assert.ok(api.additional_voices.every((v) => v.source === 'ficha' && 'note' in v && v.voice_actor.name))
})

test('crédito: a página da wiki com a licença CC BY-SA', () => {
  assert.equal(api.attribution[0].source, 'dublagem_wiki')
  assert.equal(api.attribution[0].url, 'https://dublagem.fandom.com/wiki/A_Primeira_Noite_de_um_Homem')
  assert.equal(api.attribution[0].license.name, 'CC BY-SA')
})

test('versão citada pelas vozes e ausente da ficha entra só com o id; fontes desconhecidas viram manual', () => {
  const r = dublagemParaApi({
    revisao: { status: 'automatica' }, fonte: { nome: 'DubLanet', url: 'https://www.dublanet.com.br/comunidade/topic/1' },
    atores: { 10: { lista: [{ id: 5, nome: 'A', versoes: ['v2'], origem: 'dublanet', estudio: null, estudios: ['X', 'Y'], temporadas: [1], observacao: 'ep. 2', papel: 'Rei' }] } },
    vozesAdicionais: [{ local: 'mw-b', nome: 'B', versoes: [], origem: null, nota: 'ep. 3' }],
  }, { tipo: 'serie', id: 7 })
  assert.equal(r.reviewed, false)
  assert.deepEqual(r.versions, [{ id: 'v2', studio: null, director: null, translator: null, year: null, media: null }])
  assert.deepEqual(r.cast[0].dubbing[0], { voice_actor: { tmdb_id: 5, mw_id: null, name: 'A' }, versions: ['v2'], studios: ['X', 'Y'], role: 'Rei', note: 'ep. 2', seasons: [1], source: 'dublanet' })
  assert.deepEqual(r.additional_voices[0], { voice_actor: { tmdb_id: null, mw_id: 'mw-b', name: 'B' }, versions: [], note: 'ep. 3', source: 'manual' })
  assert.equal(r.attribution[0].source, 'dublanet')
  assert.equal(r.attribution[0].license, null)
  assert.ok(FONTES_DA_API.includes('ficha'))
})

test('documento sem nenhuma voz (ou vazio) → null', () => {
  assert.equal(dublagemParaApi({ atores: { 1: { lista: [] } } }, { tipo: 'filme', id: 1 }), null)
  assert.equal(dublagemParaApi(null, { tipo: 'filme', id: 1 }), null)
})
