/*
 * Vozes adicionais ("Outras vozes" da ficha / DubLanet, "Vozes adicionais" da wiki):
 * ler os nomes, somar às da obra (pela pessoa, com a versão), gravar e a legenda da aba.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { juntarVozes, legendaDaVoz, limparVoz, limparVozes, listaComAVoz, pessoaDaVoz, semAVoz } from '@/utils/vozesAdicionais'
import { nomesDasOutrasVozes } from '@/utils/outrasVozes'
import { entradasDaImportacao } from '@/utils/listaImportacao'
import { montarGravacoesDublagem } from '@/utils/gravacoesDublagem'
import { dublagemParaHtml } from '@/utils/dadosIniciais'
import { fichaDoArquivoDublanet } from '@/utils/fichaDublanet'
import { interpretarTextoSimples } from '@/services/dublagemWiki/textoSimples'

test('os nomes de "Outras vozes" (vírgula, "e", ponto final, "entre outros")', () => {
  assert.deepEqual(nomesDasOutrasVozes('Bruna Matta, Denise Reis e Thiago Córdova.'), ['Bruna Matta', 'Denise Reis', 'Thiago Córdova'])
  assert.deepEqual(nomesDasOutrasVozes('Ana (2ª temp.); Ana, Bia / Caio entre outros.'), ['Ana', 'Bia', 'Caio'])
  assert.deepEqual(nomesDasOutrasVozes(''), [])
})

test('o leitor de fichas guarda as vozes adicionais (na mesma linha ou na de baixo)', () => {
  assert.deepEqual(interpretarTextoSimples('ESTÚDIO: X\nAtor (P): Dublador\nOutras vozes: Bruna Matta, Denise Reis.').adicionais, ['Bruna Matta', 'Denise Reis'])
  const html = readFileSync(fileURLToPath(new URL('./fixtures/dublanet-vidas-passadas.html', import.meta.url)), 'utf8')
  const lido = interpretarTextoSimples(fichaDoArquivoDublanet(html).ficha)
  assert.equal(lido.adicionais.length, 12)
  assert.equal(lido.adicionais[0], 'Angélica Santos')
  assert.equal(lido.linhas.length, 9) // as linhas de elenco continuam iguais (sem a "Placas", que não é papel)
})

test('limpar e somar: pela pessoa, sem repetir, com a versão da ficha importada', () => {
  assert.equal(limparVoz({ nome: '  ' }), null)
  assert.deepEqual(limparVoz({ id: '7', nome: 'Ana', versoes: ['v1', 'x'], origem: 'dublanet', lixo: 1 }), { id: 7, local: null, nome: 'Ana', foto: null, estudio: null, versoes: ['v1'], origem: 'dublanet', nota: null })
  assert.equal(limparVoz({ nome: 'Bia Souza' }).local, 'mw-bia-souza')
  const atuais = [{ id: 7, nome: 'Ana', versoes: ['v1'] }, { nome: 'Bia Souza', versoes: [] }]
  // a 2ª dublagem (v2 na ficha final): Ana ganha a v2, Bia continua valendo para todas, Caio entra na v2
  const r = juntarVozes(atuais, [{ id: 7, nome: 'Ana' }, { nome: 'Bia Souza' }, { nome: 'Caio' }], { mapa: { v1: 'v2' }, unica: 'v2' })
  assert.deepEqual(r.map((v) => [v.nome, v.versoes]), [['Ana', ['v1', 'v2']], ['Bia Souza', []], ['Caio', ['v2']]])
  assert.deepEqual(semAVoz(r, pessoaDaVoz({ id: 7 })).map((v) => v.nome), ['Bia Souza', 'Caio'])
  assert.equal(limparVozes(Array.from({ length: 90 }, (_, i) => ({ nome: `Pessoa ${i}` }))).length, 80)
})

test('importação: as vozes vão junto, somadas às da obra e com o estúdio da prévia', () => {
  const atual = { versoes: [{ id: 'v1', estudio: 'Delart' }] }
  const r = entradasDaImportacao([], 'UniDub', { versoes: [{ id: 'v1', estudio: 'UniDub' }] }, atual, { vozes: [{ nome: 'Caio' }], vozesAtuais: [{ nome: 'Ana', versoes: ['v1'] }] })
  assert.deepEqual(r.vozesAdicionais.map((v) => [v.nome, v.versoes, v.estudio]), [['Ana', ['v1'], null], ['Caio', ['v2'], 'UniDub']])
  assert.equal(entradasDaImportacao([], null, null, null).vozesAdicionais, null) // sem vozes: não mexe
})

test('gravação, HTML do servidor e a legenda da aba', () => {
  const { gravacoes } = montarGravacoesDublagem('filme:1', [], { id: 1, tipo: 'filme' }, { vozesAdicionais: [{ nome: 'Caio', versoes: ['v2'] }] })
  const obra = gravacoes.find(([caminho]) => caminho === 'dublagens/filme:1')[1]
  assert.deepEqual(obra.vozesAdicionais.map((v) => v.nome), ['Caio'])
  assert.deepEqual(dublagemParaHtml({ chave: 'filme:1', vozesAdicionais: [{ nome: 'Caio' }], escolhas: {} }), { chave: 'filme:1', vozesAdicionais: [{ nome: 'Caio' }] })
  const versoes = [{ id: 'v1', rotulo: 'Delart · 2011' }, { id: 'v2', rotulo: 'UniDub · 2020' }]
  assert.equal(legendaDaVoz({ versoes: ['v2'] }, versoes), 'UniDub · 2020')
  assert.equal(legendaDaVoz({ versoes: [], estudio: 'Delart' }, versoes), 'Delart')
  assert.equal(legendaDaVoz({ versoes: ['v1'] }, [versoes[0]]), 'Vozes adicionais')
})

test('página do dublador: quem entra ganha a obra em vozesAdicionais, quem sai perde, sem tocar em `obras`', () => {
  const APAGAR = { __apagar: true }
  const obra = { id: 9, tipo: 'filme', titulo: 'Vidas Passadas', poster: '/p.jpg', ano: '2023' }
  const extras = { vozesAdicionais: [{ id: 7, nome: 'Ana', estudio: 'Delart' }, { nome: 'Caio' }], vozesAntes: [{ id: 7, nome: 'Ana' }, { nome: 'Bia Souza' }] }
  const { gravacoes } = montarGravacoesDublagem('filme:9', [], obra, extras, { apagar: () => APAGAR, agora: 5 })
  const de = (caminho) => gravacoes.find(([c]) => c === caminho)?.[1]
  assert.deepEqual(de('dubladores/7').vozesAdicionais['filme:9'], { chave: 'filme:9', tipo: 'filme', id: 9, titulo: 'Vidas Passadas', poster: '/p.jpg', ano: '2023', estudio: 'Delart', atualizadoEm: 5 })
  // NUNCA `obras: {}`: com merge, o Firestore troca o campo inteiro pelo mapa vazio e o dublador
  // perde todo o índice (aconteceu com o Mauro Ramos em 27/10)
  assert.equal('obras' in de('dubladores/7'), false)
  for (const [caminho, valor] of gravacoes) {
    for (const [campo, v] of Object.entries(valor)) {
      const mapaVazio = v && typeof v === 'object' && !Array.isArray(v) && v !== APAGAR && !Object.keys(v).length
      assert.ok(!mapaVazio, `${caminho}.${campo} vai como mapa vazio`)
    }
  }
  assert.equal(de('dubladores/mw-caio').nome, 'Caio')
  assert.equal(de('dubladores/mw-bia-souza').vozesAdicionais['filme:9'], APAGAR)
  // sem os dados da obra (tirar uma voz na aba sem o título): só apaga quem saiu, não regrava quem fica
  const tirar = montarGravacoesDublagem('filme:9', [], {}, { vozesAdicionais: [{ id: 7, nome: 'Ana' }], vozesAntes: [{ id: 7, nome: 'Ana' }, { nome: 'Caio' }] }, { apagar: () => APAGAR })
  assert.deepEqual(tirar.gravacoes.filter(([c]) => c.startsWith('dubladores/')).map(([c, v]) => [c, v.vozesAdicionais]), [['dubladores/mw-caio', { 'filme:9': APAGAR }]])
})

test('página do dublador: as obras de "outras vozes" entram nos Títulos dublados', async () => {
  const { ref } = await import('vue')
  const { createPinia, setActivePinia } = await import('pinia')
  setActivePinia(createPinia())
  const { useDublagemDaPessoa } = await import('@/composables/useDublagemDaPessoa')
  const dublagens = ref([{ chave: 'filme:1', id: 1, tipo: 'filme', titulo: 'A', poster: '/a.jpg', ano: '2020', atorId: 5, atorNome: 'Ator', personagem: 'Rei' }])
  const vozes = ref([{ chave: 'filme:1', id: 1, titulo: 'A', estudio: 'Delart' }, { chave: 'filme:2', id: 2, tipo: 'filme', titulo: 'B', poster: '/b.jpg', ano: '2023' }])
  const { titulos, atoresDublados } = useDublagemDaPessoa(ref([]), dublagens, vozes)
  assert.deepEqual(titulos.value.map((t) => [t.chave, t.atores.length, Boolean(t.vozesAdicionais)]), [['filme:1', 1, true], ['filme:2', 0, true]])
  assert.equal(titulos.value[0].estudioVozes, 'Delart')
  assert.equal(atoresDublados.value.length, 1) // "Quem mais dublou" não ganha um ator falso
})

test('vincular a um personagem: a voz entra no fim da lista do ator (uma vez só), com estúdio e versão', () => {
  const lista = [{ id: 3, nome: 'Raphael Rossatto' }]
  const r = listaComAVoz(lista, { nome: 'Bia Sherman', estudio: 'Media Access Company', versoes: ['v2'] })
  assert.deepEqual(r[1], { id: null, local: 'mw-bia-sherman', nome: 'Bia Sherman', foto: null, estudio: 'Media Access Company', temporadas: [], versoes: ['v2'], origem: 'manual' })
  assert.equal(listaComAVoz(r, { nome: 'Bia Sherman' }), r) // já estava: igual
  assert.equal(listaComAVoz(lista, { id: 3, nome: 'Outro nome' }), lista) // a mesma pessoa pelo TMDB
  assert.equal(listaComAVoz(lista, { nome: ' ' }), lista)
})

/* ── transferir dublagens leva as vozes adicionais ─────────────────────────── */
import { trocarPessoaNasVozes } from '@/utils/vozesAdicionais'

test('transferir: a voz da origem passa para o destino, com estúdio e versões', () => {
  const vozes = [
    { id: 10, nome: 'Homônimo do TMDB', foto: '/errada.jpg', estudio: 'Delart', versoes: ['v1'] },
    { local: 'mw-outra', nome: 'Outra' },
  ]
  const r = trocarPessoaNasVozes(vozes, 't10', { id: null, local: 'mw-certa', nome: 'Pessoa Certa', foto: null })
  assert.equal(r.mudou, true)
  assert.deepEqual(r.vozes.map((v) => [v.id, v.local, v.nome, v.foto, v.estudio, v.versoes]), [
    [null, 'mw-certa', 'Pessoa Certa', null, 'Delart', ['v1']],
    [null, 'mw-outra', 'Outra', null, null, []],
  ])
})

test('transferir: o destino já estava → uma só, versões somadas; sem a origem, nada muda', () => {
  const vozes = [{ id: 10, nome: 'A', versoes: ['v1'] }, { id: 20, nome: 'B', versoes: ['v2'], estudio: 'Álamo' }]
  const r = trocarPessoaNasVozes(vozes, 't10', { id: 20, nome: 'B' })
  assert.deepEqual(r.vozes.map((v) => [v.id, v.versoes, v.estudio]), [[20, ['v1', 'v2'], 'Álamo']])
  assert.equal(trocarPessoaNasVozes(vozes, 't99', { id: 20, nome: 'B' }).mudou, false)
  assert.equal(trocarPessoaNasVozes(vozes, 't10', { id: 10, nome: 'A' }).mudou, false, 'para ela mesma')
})
