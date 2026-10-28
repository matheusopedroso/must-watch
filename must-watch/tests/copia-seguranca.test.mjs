import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { copiasPorData, tamanhoDoArquivo, textoDoResumo } from '../src/utils/copiaSeguranca.js'

const require = createRequire(import.meta.url)
const { montarCopia, arquivosParaApagar, dataDoArquivo } = require('../functions/copiaSeguranca.js')
const doc = (id, dados) => ({ id, data: () => dados })

test('montarCopia: tudo por id no JSON; um vínculo por linha no CSV (com ; e aspas escapados)', () => {
  const r = montarCopia({
    dublagens: [doc('filme:1', { chave: 'filme:1', atores: {} })],
    dubladores: [doc('9', { nome: 'Mauro Ramos', obras: {
      'filme:1|5': { chave: 'filme:1', tipo: 'filme', titulo: 'Shrek; o filme', ano: '2001', atorId: 5, atorNome: 'Mike Myers', personagem: 'Shrek "ogro"', estudio: 'Delart', origem: 'wiki' },
    } })],
    pessoas: [doc('9', { nome: 'Mauro Ramos' })],
    estudios: [],
  }, 0)
  const json = JSON.parse(r.json)
  assert.deepEqual(json.resumo, { dublagens: 1, dubladores: 1, pessoas: 1, estudios: 0, vinculos: 1 })
  assert.equal(json.colecoes.dubladores['9'].nome, 'Mauro Ramos')
  const linhas = r.csv.replace('\uFEFF', '').trim().split('\r\n')
  assert.equal(linhas[0], 'obra;tipo;titulo;ano;ator_id;ator;personagem;dublador_id;dublador;estudio;origem')
  assert.equal(linhas[1], 'filme:1;filme;"Shrek; o filme";2001;5;Mike Myers;"Shrek ""ogro""";9;Mauro Ramos;Delart;wiki')
})

test('arquivosParaApagar: ficam as 8 datas mais novas (json e csv juntos)', () => {
  const nomes = Array.from({ length: 10 }, (_, i) => `backups/dublagem/2026-10-${String(i + 1).padStart(2, '0')}`).flatMap((b) => [`${b}.json`, `${b}.csv`])
  assert.deepEqual(arquivosParaApagar(nomes), ['backups/dublagem/2026-10-01.json', 'backups/dublagem/2026-10-01.csv', 'backups/dublagem/2026-10-02.json', 'backups/dublagem/2026-10-02.csv'])
  assert.equal(dataDoArquivo(Date.UTC(2026, 9, 25, 7)), '2026-10-25') // 4h em São Paulo
})

test('tela: agrupa por data, a mais nova primeiro; resumo e tamanho', () => {
  const c = copiasPorData([
    { caminho: 'backups/dublagem/2026-10-18.json', bytes: 2_500_000, resumo: { dublagens: '6012' } },
    { caminho: 'backups/dublagem/2026-10-25.csv', bytes: 900_000 },
    { caminho: 'backups/dublagem/2026-10-25.json', bytes: 2_600_000 },
    { caminho: 'backups/dublagem/lixo.txt', bytes: 1 },
  ])
  assert.deepEqual(c.map((x) => x.data), ['2026-10-25', '2026-10-18'])
  assert.equal(c[0].rotulo, '25/10/2026')
  assert.ok(c[0].json && c[0].csv)
  assert.equal(tamanhoDoArquivo(2_600_000), '2,5 MB')
  assert.equal(tamanhoDoArquivo(300_000), '293 KB')
  assert.match(textoDoResumo({ dublagens: '6012', dubladores: '3491', vinculos: '90952', pessoas: '10', estudios: '231' }), /^6\.012 dublagens · 3\.491 dubladores · 90\.952 vínculos/)
})

test('cópia em pedaços: o arquivo escrito é o mesmo JSON do montarCopia, e o resultado fica anotado', async () => {
  const { pedacosDoJson, registroDaTentativa } = require('../functions/copiaSeguranca.js')
  const docs = {
    dublagens: [doc('filme:1', { chave: 'filme:1', atores: { 5: { lista: [{ id: 9, nome: 'X "aspas"' }] } } }), doc('filme:2', {})],
    dubladores: [doc('9', { nome: 'Mauro', obras: {} })],
    pessoas: [],
    estudios: [doc('delart', { nome: 'Delart' })],
  }
  const inteiro = JSON.parse(montarCopia(docs, 7).json)
  assert.deepEqual(Object.keys(inteiro.colecoes.dublagens), ['filme:1', 'filme:2'])
  assert.deepEqual(inteiro.colecoes.pessoas, {})
  assert.equal(inteiro.geradoEm, 7)
  assert.deepEqual(JSON.parse([...pedacosDoJson(docs, inteiro.resumo, 7)].join('')), inteiro)
  assert.deepEqual(registroDaTentativa(null, new Error('memória'), 1), { em: 1, ok: false, origem: 'domingo', erro: 'memória' })
  assert.equal(registroDaTentativa({ arquivo: 'a', resumo: {}, bytes: 2, leituras: 3 }, null, 1, 'manual').ok, true)
})
