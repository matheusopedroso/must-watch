/*
 * Registro de identidades das obras (utils/ligacoesObra.js; plano claude/plano-registro-de-identidades.md).
 * tests/fixtures/amostra-obras-fonte.json: 64 obras REAIS (a fonte de cada uma, lida pela borda em 09/12/2026):
 * 48 da wiki com o número da página, 10 da wiki sem ele, 4 do DubLanet, 2 sem fonte.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  entradaDasLigacoes, juntarLigacoes, lerIndiceLigacoes, ligacoesDaFonte, ligacoesDaObra, montarIndiceLigacoes,
  resumoDoTituloWiki, tituloWikiNormalizado,
} from '@/utils/ligacoesObra'
import { tituloDaPaginaWiki } from '@/utils/fontes'

const amostra = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'amostra-obras-fonte.json'), 'utf8'))
const real = (chave) => amostra.find((d) => d.id === chave).dados

test('ligações: a fonte de uma obra real da wiki, com e sem o número da página', () => {
  const comNumero = amostra.find((d) => d.dados.fonte?.pageid)
  const lig = ligacoesDaFonte(comNumero.dados.fonte)
  assert.equal(lig.wiki.pageid, comNumero.dados.fonte.pageid)
  assert.equal(lig.dublanet, undefined)
  // O Poderoso Chefão é das importações antigas: só o título (sai do link quando a fonte não traz)
  assert.deepEqual(ligacoesDaFonte(real('filme:238').fonte), { wiki: { pageid: null, titulo: 'O Poderoso Chefão' } })
})

test('ligações: a fonte do DubLanet (Pokémon) dá o tópico', () => {
  assert.deepEqual(ligacoesDaFonte(real('serie:60572').fonte), { dublanet: { tid: 51161 } })
})

test('ligações: o AniList pelo link; sem fonte, nada', () => {
  assert.deepEqual(ligacoesDaFonte({ nome: 'AniList', url: 'https://anilist.co/anime/20' }), { anilist: { id: 20, mal: null } })
  assert.deepEqual(ligacoesDaFonte(null), {})
  assert.deepEqual(ligacoesDaFonte({ url: 'https://exemplo.com/x' }), {})
})

test('ligações: juntar completa e nunca apaga (a gravada vence; o vazio não sobrescreve)', () => {
  const r = juntarLigacoes(
    { wiki: { pageid: null, titulo: 'Shrek' } },
    { wiki: { pageid: 99 }, dublanet: { tid: 5 } },
    { wiki: { titulo: '' }, anilist: { id: 20, mal: null } },
  )
  assert.deepEqual(r, { wiki: { pageid: 99, titulo: 'Shrek' }, dublanet: { tid: 5 }, anilist: { id: 20 } })
})

test('ligações: a obra = a fonte (as antigas, sem migração) + as gravadas', () => {
  const dados = { ...real('filme:238'), ligacoes: { dublanet: { tid: 777 }, anilist: { id: 1 } } }
  const lig = ligacoesDaObra(dados)
  assert.equal(lig.wiki.titulo, 'O Poderoso Chefão')
  assert.equal(lig.dublanet.tid, 777)
  assert.equal(lig.anilist.id, 1)
})

test('ligações: o resumo do título é o mesmo para o link e para o título (como o lote compara)', () => {
  const url = 'https://dublagem.fandom.com/wiki/O_Poderoso_Chef%C3%A3o'
  assert.equal(resumoDoTituloWiki(tituloDaPaginaWiki(url)), resumoDoTituloWiki('O Poderoso Chefão'))
  assert.equal(resumoDoTituloWiki('o_Poderoso_Chefão'), resumoDoTituloWiki('O Poderoso Chefão')) // 1ª letra
  assert.notEqual(resumoDoTituloWiki('O Poderoso Chefão II'), resumoDoTituloWiki('O Poderoso Chefão'))
  assert.equal(tituloWikiNormalizado('  a_b  c '), 'A b c')
  assert.equal(resumoDoTituloWiki(''), null)
})

test('ligações: a entrada do índice', () => {
  assert.equal(entradaDasLigacoes('filme:238', { wiki: { pageid: 12345 }, dublanet: { tid: 43616 }, anilist: { id: 20 } }), 'f238:w12345:d43616:a20')
  assert.match(entradaDasLigacoes('serie:5', { wiki: { pageid: null, titulo: 'Friends' } }), /^s5:u[0-9a-z]{7}$/)
  assert.equal(entradaDasLigacoes('serie:5', {}), null)
  assert.equal(entradaDasLigacoes('pessoa:5', { wiki: { pageid: 1 } }), null)
})

test('ligações: o índice das 64 obras reais — cada obra com fonte volta pelo mapa certo', () => {
  const r = montarIndiceLigacoes(amostra)
  assert.deepEqual(r.porFonte, { wiki: 48, dublanet: 4, anilist: 0 })
  assert.equal(r.wikiSemPageid, 10)
  assert.equal(r.total, 62) // as 2 sem fonte ficam fora
  assert.ok(r.bytes / r.total < 20, 'cada obra ocupa menos de 20 caracteres')
  const idx = lerIndiceLigacoes({ dados: r.dados })
  for (const { id, dados } of amostra) {
    const lig = ligacoesDaFonte(dados.fonte)
    if (lig.wiki?.pageid) assert.equal(idx.porPageid.get(lig.wiki.pageid), id)
    else if (lig.wiki?.titulo) assert.equal(idx.porTitulo.get(resumoDoTituloWiki(lig.wiki.titulo)), id)
    if (lig.dublanet) assert.equal(idx.porTopico.get(lig.dublanet.tid), id)
  }
  // ordenado: o mesmo conjunto de obras dá sempre o mesmo texto (a rotina só grava quando muda)
  assert.equal(montarIndiceLigacoes([...amostra].reverse()).dados, r.dados)
})

test('ligações: o campo novo na obra não muda a Cobertura da rotina (o antes e o depois de obras reais)', async () => {
  const { calcularCobertura } = await import('../functions/indices.js')
  const comVoz = (dados) => ({ ...dados, atores: { 1: { lista: [{ id: 9, nome: 'Dublador', origem: 'wiki' }] } } })
  const antes = amostra.map(({ id, dados }) => ({ id, dados: comVoz(dados) }))
  const depois = antes.map(({ id, dados }) => ({ id, dados: { ...dados, ligacoes: { ...ligacoesDaObra(dados), anilist: { id: 1 } } } }))
  assert.deepEqual(calcularCobertura(depois), calcularCobertura(antes))
})
