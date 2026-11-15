/* Amostras de voz do dublador (utils/amostrasVoz.js e functions/amostrasVoz.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import {
  MAX_AMOSTRAS, amostraDoFormulario, formatarTempo, inicioDoLink, limparAmostras, segundosDe, soSomou, trechoDaAmostra, urlDoPlayer,
} from '@/utils/amostrasVoz'

const require = createRequire(import.meta.url)
const { conferirEditor, ID_PESSOA } = require('../functions/amostrasVoz.js')
const V = 'dQw4w9WgXcQ'

test('tempos: 1:30, 90, 1m30s, 1:02:03', () => {
  assert.deepEqual(['1:30', '90', '90s', '1m30s', '1:02:03', '1h', '', 'abc'].map(segundosDe), [90, 90, 90, 90, 3723, 3600, null, null])
  assert.equal(inicioDoLink(`https://youtu.be/${V}?t=95`), 95)
  assert.equal(inicioDoLink(`https://www.youtube.com/watch?v=${V}&t=1m5s`), 65)
  assert.equal(inicioDoLink(`https://www.youtube.com/watch?v=${V}`), null)
  assert.deepEqual([formatarTempo(75), formatarTempo(3725)], ['1:15', '1:02:05'])
})

test('formulário: o início do link vale com o campo vazio; fim antes do início ou longo demais some', () => {
  assert.deepEqual(amostraDoFormulario({ link: `https://youtu.be/${V}?t=30`, legenda: '  Goku  ' }), { v: V, i: 30, f: null, t: 'Goku' })
  assert.deepEqual(amostraDoFormulario({ link: V, inicio: '1:00', fim: '1:20' }), { v: V, i: 60, f: 80, t: '' })
  assert.equal(amostraDoFormulario({ link: V, inicio: '1:00', fim: '0:30' }).f, null)
  assert.equal(amostraDoFormulario({ link: V, inicio: '0', fim: '10:00' }).f, null, 'mais de 5 minutos')
  assert.equal(amostraDoFormulario({ link: 'https://vimeo.com/123' }), null)
})

test('lista: sem repetir (vídeo + início) e no máximo 10', () => {
  const muitas = Array.from({ length: 15 }, (_, n) => ({ v: V, i: n }))
  assert.equal(limparAmostras([...muitas, { v: V, i: 0, t: 'repetida' }]).length, MAX_AMOSTRAS)
  assert.deepEqual(limparAmostras([{ v: 'curto' }, null, { v: V }]), [{ v: V, i: 0, f: null, t: '' }])
})

test('player e trecho', () => {
  assert.equal(urlDoPlayer({ v: V, i: 60, f: 80 }), `https://www.youtube-nocookie.com/embed/${V}?start=60&end=80&autoplay=1&rel=0&modestbranding=1&playsinline=1`)
  assert.equal(trechoDaAmostra({ v: V, i: 60, f: 80 }), '1:00 – 1:20')
  assert.equal(trechoDaAmostra({ v: V, i: 5, f: null }), 'a partir de 0:05')
})

test('o editor só soma (até 3 por vez); o admin passa direto pelo servidor', () => {
  const antes = [{ v: V, i: 0, t: 'A' }]
  assert.equal(soSomou(antes, [{ v: V, i: 0, t: 'outra legenda' }, { v: V, i: 9 }]), true)
  assert.equal(soSomou(antes, [{ v: V, i: 9 }]), false)
  assert.equal(conferirEditor(limparAmostras(antes), limparAmostras([...antes, { v: V, i: 9 }])), null)
  assert.match(conferirEditor(limparAmostras(antes), []), /Só o admin/)
  const quatro = [...antes, ...[1, 2, 3, 4].map((i) => ({ v: V, i }))]
  assert.match(conferirEditor(limparAmostras(antes), limparAmostras(quatro)), /No máximo 3/)
  assert.ok(ID_PESSOA.test('7339') && ID_PESSOA.test('mw-wendel-bezerra') && !ID_PESSOA.test('../x'))
})

/* ── áudio guardado no app ───────────────────────────────────────────────────── */
import { audiosQueSairam, caminhoDeAudioNovo, ehAudio, pessoaDoCaminho, trechoDoAudio } from '@/utils/amostrasVoz'

const C = 'amostras/7339/abcdefgh12345678.mp3'
const LINK = `https://firebasestorage.googleapis.com/v0/b/must.appspot.com/o/${encodeURIComponent(C)}?alt=media&token=x`

test('áudio: só caminho e link do Storage do app, da pasta da pessoa', () => {
  assert.deepEqual(limparAmostras([{ c: C, a: LINK, d: 16.04, t: ' Kristen Stewart ' }]), [{ c: C, a: LINK, d: 16, t: 'Kristen Stewart' }])
  assert.deepEqual(limparAmostras([{ c: C, a: 'https://evil.com/x.mp3' }]), [], 'link de fora')
  assert.deepEqual(limparAmostras([{ c: 'amostras/7339/../x.mp3', a: LINK }]), [], 'caminho torto')
  assert.deepEqual(limparAmostras([{ c: C, a: LINK }], { pessoaId: '999' }), [], 'pasta de outra pessoa')
  assert.equal(limparAmostras([{ c: C, a: LINK }], { pessoaId: '7339' }).length, 1)
  assert.equal(pessoaDoCaminho('amostras/mw-flavia-saddy/abcdefgh.mp3'), 'mw-flavia-saddy')
  assert.ok(ehAudio({ c: C }) && !ehAudio({ v: V }))
  assert.equal(trechoDaAmostra({ c: C, a: LINK, d: 16 }), '0:16')
})

test('áudio: caminho novo, o trecho escolhido e o que sai do Storage', () => {
  assert.match(caminhoDeAudioNovo('7339'), /^amostras\/7339\/[a-z0-9]{16}\.mp3$/)
  assert.deepEqual(trechoDoAudio('0:10', '0:30', 137), { inicio: 10, fim: 30 })
  assert.deepEqual(trechoDoAudio('0:10', '', 137), { inicio: 10, fim: 55 }, 'sem fim: até 45 s')
  assert.deepEqual(trechoDoAudio('2:00', '9:00', 137), { inicio: 120, fim: 137 }, 'até o fim do arquivo')
  assert.deepEqual(trechoDoAudio('0', '2:00', 137), { inicio: 0, fim: 45 }, 'no máximo 45 s')
  assert.equal(trechoDoAudio('3:00', '', 137), null, 'começa depois do fim')
  const antes = [{ c: C, a: LINK }, { v: V, i: 0 }]
  assert.deepEqual(audiosQueSairam(antes, [{ v: V, i: 0 }]), [C])
  assert.deepEqual(audiosQueSairam(antes, antes), [])
})

/* ── puxar da Dublagem Wiki ─────────────────────────────────────────────────── */
import { amostrasDaPaginaWiki } from '@/services/dublagemWiki/perfis'

test('wiki: as amostras do quadro da página (a da Flávia Saddy), na ordem, só áudio', () => {
  const wiki = `{{Infobox de dublador
|voz=
|demo_voz_caricata=Os Amigos do Sunny Patch da Miss Spider - Jóia.ogg
|demo_voz_natural=Daphne (Flávia) (mp3cut.net).mp3
|demo_voz_caricata_2=Xuxinha (2ª voz).ogg
|demo_voz_caricata_3=OWAudio_Widowmaker.mp3
|demo_voz_caricata_4=Foto.jpg
|demo_voz_caricata_5=}}`
  // a página real termina o quadro no último campo: "…Widowmaker.mp3}}"
  assert.equal(amostrasDaPaginaWiki('|demo_voz_caricata_3=OWAudio_Widowmaker.mp3}}\n\'\'\'Flavia\'\'\'').length, 1)
  assert.deepEqual(amostrasDaPaginaWiki(wiki), [
    { rotulo: 'Voz caricata', arquivo: 'Os Amigos do Sunny Patch da Miss Spider - Jóia.ogg' },
    { rotulo: 'Voz natural', arquivo: 'Daphne (Flávia) (mp3cut.net).mp3' },
    { rotulo: 'Voz caricata 2', arquivo: 'Xuxinha (2ª voz).ogg' },
    { rotulo: 'Voz caricata 3', arquivo: 'OWAudio_Widowmaker.mp3' },
  ])
  assert.deepEqual(amostrasDaPaginaWiki('|demo_voz=[[Arquivo:Teste.ogg|thumb]]'), [{ rotulo: 'Amostra de voz', arquivo: 'Teste.ogg' }])
})

test('o áudio da wiki guarda o arquivo de origem (crédito e não puxar duas vezes)', () => {
  assert.equal(limparAmostras([{ c: C, a: LINK, d: 9, t: 'Voz natural', w: 'Daphne (Flávia).mp3' }])[0].w, 'Daphne (Flávia).mp3')
  assert.equal('w' in limparAmostras([{ c: C, a: LINK, d: 9 }])[0], false)
})

import { primeiroAudio } from '@/utils/amostrasVoz'

test('o "ouvir" do cartão: a primeira amostra em áudio com link, pulando o YouTube', () => {
  const audio = { c: 'amostras/7339/abcdefgh.mp3', a: 'https://firebasestorage.googleapis.com/v0/b/x/o/a', d: 20 }
  assert.deepEqual(primeiroAudio([{ v: 'dQw4w9WgXcQ', i: 0 }, audio]), audio)
  assert.equal(primeiroAudio([{ v: 'dQw4w9WgXcQ', i: 0 }]), null)
  assert.equal(primeiroAudio([{ c: 'amostras/7339/abcdefgh.mp3' }]), null) // sem link não toca
  assert.equal(primeiroAudio(null), null)
})

import { amostrasDaWikiQueFaltam, MAX_DA_WIKI } from '@/utils/amostrasVoz'

test('puxar da wiki: até 2 por dublador, sem repetir o arquivo', () => {
  assert.equal(MAX_DA_WIKI, 2)
  const wiki = [{ arquivo: 'a.mp3' }, { arquivo: 'b.mp3' }, { arquivo: 'c.mp3' }]
  assert.deepEqual(amostrasDaWikiQueFaltam([], wiki).map((x) => x.arquivo), ['a.mp3', 'b.mp3'])
  assert.deepEqual(amostrasDaWikiQueFaltam([{ c: 'x', w: 'a.mp3' }], wiki).map((x) => x.arquivo), ['b.mp3'])
  assert.deepEqual(amostrasDaWikiQueFaltam([{ c: 'x', w: 'a.mp3' }, { c: 'y', w: 'b.mp3' }], wiki), [])
  // as manuais não contam para as 2 da wiki, mas contam para o limite da lista
  assert.equal(amostrasDaWikiQueFaltam(Array.from({ length: 9 }, (_, i) => ({ v: `v${i}` })), wiki).length, 1)
  assert.deepEqual(amostrasDaWikiQueFaltam(null, null), [])
})

test('amostras da wiki: o campo "demo" sozinho e vários campos na mesma linha (página da Marly Ribeiro)', () => {
  const linha = "|anos ativo=32 anos<br>{{Idade|0|0|2025}}<small>(2ª passagem)</small>|demo_voz_natural=|demo=MarlyRibeiro(mp3cut.net).mp3}}"
  assert.deepEqual(amostrasDaPaginaWiki(linha), [{ rotulo: 'Amostra de voz', arquivo: 'MarlyRibeiro(mp3cut.net).mp3' }])
  // "demonstração" ou "demolição" em outro campo não é amostra
  assert.deepEqual(amostrasDaPaginaWiki('|demolicao=x.mp3\n|demo_voz_jovem=a.ogg'), [{ rotulo: 'Voz jovem', arquivo: 'a.ogg' }])
})

test('amostras da wiki: Roberto Macedo (campos na mesma linha) e a tabela "Amostras de Dublagem" quando o quadro não tem', () => {
  const quadro = '|anos ativo=36 anos|demo=Bob Patchett Audio.mp3|demo_voz_natural=|demo_voz_caricata=Pontovoz1.ogg}}'
  const tabela = "==Amostras de Dublagem==\n|[[Arquivo:Roberto_Macedo_(Escalador_Suíço).ogg]]\n|[[Arquivo:Roberto_Macedo_(Relojeiro).ogg]]\n[[Arquivo:Foto.jpg|thumb]]"
  assert.deepEqual(amostrasDaPaginaWiki(quadro + '\n' + tabela).map((a) => a.arquivo), ['Bob Patchett Audio.mp3', 'Pontovoz1.ogg'])
  assert.deepEqual(amostrasDaPaginaWiki(tabela), [
    { rotulo: 'Escalador Suíço', arquivo: 'Roberto_Macedo_(Escalador_Suíço).ogg' },
    { rotulo: 'Relojeiro', arquivo: 'Roberto_Macedo_(Relojeiro).ogg' },
  ])
})

test('tipoDeVoz: áudio, só YouTube ou nenhuma (o índice do filtro Com voz / Sem voz)', async () => {
  const { tipoDeVoz } = await import('@/utils/amostrasVoz')
  assert.equal(tipoDeVoz([{ v: 'abc', i: 0 }, { c: 'amostras/1/a.mp3' }]), 'a')
  assert.equal(tipoDeVoz([{ v: 'abc', i: 0 }]), 'y')
  assert.equal(tipoDeVoz([]), null)
  assert.equal(tipoDeVoz(undefined), null)
})

test('apareceNaLista: filtros Com voz / Sem voz (desativado fica de fora)', async () => {
  const { apareceNaLista } = await import('@/utils/dubladores')
  const base = { ehAdmin: true, desativado: false, semTmdb: false }
  assert.equal(apareceNaLista({ ...base, filtro: 'comVoz', temVoz: true }), true)
  assert.equal(apareceNaLista({ ...base, filtro: 'comVoz', temVoz: false }), false)
  assert.equal(apareceNaLista({ ...base, filtro: 'semVoz', temVoz: false }), true)
  assert.equal(apareceNaLista({ ...base, filtro: 'semVoz', temVoz: false, desativado: true }), false)
})
