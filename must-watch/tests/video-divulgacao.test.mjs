/* Vídeos de divulgação (utils/videoDivulgacao.js): roteiro, cenas, legenda e formato do arquivo */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DURACAO, ENTRADA_AUDIO, MAX_TRECHO, TRANSICAO, audiosDoVideo, cenasComTrecho, cenasNoInstante, fotosDoVideo, faixa, formatoDeGravacao, hashtag, legendaDoVideo, letrasVisiveis, marcarVozesNovas, montarVideo,
  SEGURAR_NO_FIM, nomeDoVideo, personagensDoVideo, presenca, suave, tempoDoVideo, totalDeQuadros,
} from '@/utils/videoDivulgacao'

const VOZ = {
  id: '1', nome: 'Glauco Marques', foto: '/foto.jpg',
  obras: [
    { chave: 'serie:1', titulo: 'Bob Esponja', poster: '/a.jpg', personagem: 'Lula Molusco' },
    { chave: 'serie:2', titulo: 'Stranger Things', poster: '/b.jpg', personagem: 'Murray' },
    { chave: 'filme:3', titulo: 'Sem pôster', poster: null, personagem: 'X' },
    { chave: 'serie:1', titulo: 'Bob Esponja', poster: '/a.jpg', personagem: 'lula molusco' }, // repetido
    { chave: 'filme:4', titulo: 'Shrek', poster: '/c.jpg', personagem: 'Burro' },
  ],
}
const OBRA = {
  titulo: 'O Rei Leão', ano: '1994', poster: '/rei.jpg',
  versoes: [
    { estudio: 'Delart', ano: '1994', linhas: [{ personagem: 'Simba', dublador: 'Garcia Júnior', foto: '/garcia.jpg', fotoPersonagem: '/ator.jpg' }] },
    { estudio: 'Delart', ano: '2019', linhas: [{ personagem: 'Simba', dublador: 'Ícaro Silva', foto: '/icaro.jpg', fotoPersonagem: '/ator.jpg' }] },
    { estudio: 'Vazia', ano: '2020', linhas: [] },
  ],
}

test('animação: faixa, suave e presença (entra, fica, sai)', () => {
  assert.equal(faixa(0, 1, 2), 0)
  assert.equal(faixa(1.5, 1, 2), 0.5)
  assert.equal(faixa(3, 1, 2), 1)
  assert.equal(suave(0), 0)
  assert.equal(suave(1), 1)
  assert.ok(suave(0.5) > 0.5) // chega devagar
  assert.equal(presenca(0, 0, 3), 0)
  assert.equal(presenca(1.5, 0, 3), 1)
  assert.equal(presenca(3, 0, 3), 0)
  assert.equal(letrasVisiveis('Glauco', 0.5), 'Gla')
  assert.equal(letrasVisiveis('Glauco', 2), 'Glauco')
})

test('voz: personagens com pôster, sem repetir, e as cenas em sequência cruzada', () => {
  assert.deepEqual(personagensDoVideo(VOZ.obras).map((p) => p.personagem), ['Lula Molusco', 'Murray', 'Burro'])
  const v = montarVideo({ roteiro: 'voz', voz: VOZ, posteres: ['/x.jpg', '/a.jpg'] })
  assert.deepEqual(v.cenas.map((c) => c.tipo), ['gancho', 'personagem', 'personagem', 'personagem', 'revelacao', 'final'])
  assert.equal(v.cenas[0].inicio, 0)
  assert.equal(v.cenas[1].inicio, Math.round((DURACAO.gancho - TRANSICAO) * 100) / 100)
  // cada cena começa antes de a anterior acabar
  v.cenas.slice(1).forEach((c, i) => assert.ok(c.inicio < v.cenas[i].fim))
  const esperado = DURACAO.gancho + 3 * DURACAO.personagem + DURACAO.revelacao + DURACAO.final - 5 * TRANSICAO
  assert.ok(Math.abs(v.duracao - esperado) < 0.05)
  assert.deepEqual(v.posteres, ['/a.jpg', '/b.jpg', '/c.jpg', '/x.jpg'])
  assert.equal(v.textos.gancho, 'Quantos personagens de Glauco Marques você reconhece?')
  assert.deepEqual(cenasNoInstante(v, v.cenas[1].inicio + 0.1).map((c) => c.tipo), ['gancho', 'personagem'])
  // textos editados, com {nome}
  assert.equal(montarVideo({ roteiro: 'voz', voz: VOZ, textos: { gancho: 'Quem é {nome}?' } }).textos.gancho, 'Quem é Glauco Marques?')
  assert.equal(montarVideo({ roteiro: 'voz', voz: { ...VOZ, obras: [] } }), null)
  assert.equal(montarVideo({ roteiro: 'voz', voz: null }), null)
})

test('versões: só as dublagens com vozes, pergunta e final; menos de 2 não monta', () => {
  const v = montarVideo({ roteiro: 'versoes', obra: OBRA })
  assert.deepEqual(v.cenas.map((c) => c.tipo), ['gancho', 'versao', 'versao', 'pergunta', 'final'])
  assert.equal(v.textos.gancho, 'O Rei Leão tem 3 dublagens brasileiras'.replace('3', String(OBRA.versoes.length)))
  assert.equal(v.obra.versoes.length, 2)
  assert.equal(montarVideo({ roteiro: 'versoes', obra: { ...OBRA, versoes: OBRA.versoes.slice(0, 1) } }), null)
  // fotos: dublador e, em cima, o personagem (sem repetir); em animação, o personagem vira o pôster
  assert.deepEqual(fotosDoVideo(v), { dubladores: ['/garcia.jpg', '/icaro.jpg'], personagens: ['/ator.jpg'] })
  const animada = montarVideo({ roteiro: 'versoes', obra: { ...OBRA, animacao: true } })
  assert.deepEqual(animada.obra.versoes.map((x) => x.linhas[0].fotoPersonagem), [null, null])
  assert.deepEqual(fotosDoVideo(animada), { dubladores: ['/garcia.jpg', '/icaro.jpg'], personagens: [] })
  // Simba mudou de voz na 2ª: é o que o vídeo pinta na cor
  assert.deepEqual(v.obra.versoes.map((x) => x.linhas[0].mudou), [false, true])
  const mesma = marcarVozesNovas([
    { linhas: [{ personagem: 'Mufasa', dublador: 'Paulo Flores' }, { personagem: 'Scar', dublador: 'Jorgeh Ramos' }] },
    { linhas: [{ personagem: 'mufasa', dublador: 'paulo flores' }, { personagem: 'Nala', dublador: 'Iza' }] },
  ])
  assert.deepEqual(mesma[1].linhas.map((l) => l.mudou), [false, false]) // mesma voz; personagem novo não conta
})

test('legenda: texto do roteiro e no máximo 6 hashtags, sem repetir', () => {
  const voz = legendaDoVideo(montarVideo({ roteiro: 'voz', voz: VOZ }))
  assert.match(voz, /^Lula Molusco \(Bob Esponja\), Murray \(Stranger Things\) e Burro \(Shrek\): todos com a voz de Glauco Marques/)
  assert.match(voz, /#dublagem #dublagembrasileira #dubladores #glaucomarques #bobesponja #mustwatch$/)
  const versoes = legendaDoVideo(montarVideo({ roteiro: 'versoes', obra: OBRA }))
  assert.match(versoes, /^O Rei Leão tem 2 dublagens brasileiras/)
  assert.match(versoes, /1ª: Delart \(1994\)\n2ª: Delart \(2019\)/)
  assert.match(versoes, /Com qual você cresceu\? Conta aqui/)
  const tags = versoes.split('\n').at(-1).split(' ')
  assert.ok(tags.length <= 6)
  assert.deepEqual(tags, [...new Set(tags)])
  assert.equal(hashtag('Ícaro Silva'), '#icarosilva')
  assert.equal(hashtag('It'), '')
  assert.equal(legendaDoVideo(null), '')
})

test('arquivo: MP4 quando o navegador grava, senão WebM; nome e tempo', () => {
  assert.deepEqual(formatoDeGravacao((m) => m.startsWith('video/webm')), { mime: 'video/webm;codecs=vp9', extensao: 'webm' })
  // "video/mp4" sem codec não conta (sai em VP9 em alguns navegadores)
  assert.deepEqual(formatoDeGravacao((m) => m === 'video/mp4' || m === 'video/webm'), { mime: 'video/webm', extensao: 'webm' })
  assert.deepEqual(formatoDeGravacao((m) => m === 'video/mp4;codecs=avc1'), { mime: 'video/mp4;codecs=avc1', extensao: 'mp4' })
  assert.equal(totalDeQuadros(10), Math.ceil((10 + SEGURAR_NO_FIM) * 30))
  assert.deepEqual(formatoDeGravacao(() => true), { mime: 'video/mp4;codecs=avc1.640028', extensao: 'mp4' })
  assert.equal(formatoDeGravacao(() => false), null)
  assert.equal(formatoDeGravacao(undefined), null)
  assert.equal(nomeDoVideo(montarVideo({ roteiro: 'voz', voz: VOZ })), 'must-watch-video-voz-glauco-marques')
  assert.equal(nomeDoVideo(montarVideo({ roteiro: 'versoes', obra: OBRA })), 'must-watch-video-versoes-o-rei-leao')
  assert.equal(tempoDoVideo(23.4), '0:23')
  assert.equal(tempoDoVideo(65), '1:05')
})

test('trechos de áudio: a cena cresce para caber o trecho e o áudio entra logo depois dela', () => {
  const sem = montarVideo({ roteiro: 'voz', voz: VOZ })
  const [lula, murray] = cenasComTrecho(sem)
  assert.deepEqual(cenasComTrecho(sem).map((c) => c.rotulo), ['Lula Molusco · Bob Esponja', 'Murray · Stranger Things', 'Burro · Shrek'])
  assert.equal(murray.chave, 'personagem:murray|stranger things')
  const trechos = { [murray.chave]: 4, 'personagem:outro|x': 3 }
  const com = montarVideo({ roteiro: 'voz', voz: VOZ, trechos })
  const cena = com.cenas.find((c) => c.chave === murray.chave)
  assert.ok(Math.abs(cena.fim - cena.inicio - (ENTRADA_AUDIO + 4 + 0.5)) < 0.02)
  assert.equal(cena.audio, 4)
  assert.equal(com.comAudio, true)
  assert.equal(sem.comAudio, false)
  assert.ok(com.duracao > sem.duracao)
  assert.deepEqual(audiosDoVideo(com, trechos), [{ chave: murray.chave, inicio: Math.round((cena.inicio + ENTRADA_AUDIO) * 100) / 100, duracao: 4 }])
  // a chave segue o personagem: tirar o Lula da lista não muda o áudio do Murray
  const semLula = montarVideo({ roteiro: 'voz', voz: { ...VOZ, obras: VOZ.obras.slice(1) }, trechos })
  assert.equal(semLula.cenas.find((c) => c.personagem === 'Murray').audio, 4)
  // trecho curto não encurta a cena; comprido é cortado em MAX_TRECHO
  assert.equal(montarVideo({ roteiro: 'voz', voz: VOZ, trechos: { [lula.chave]: 0.5 } }).duracao, sem.duracao)
  const longo = montarVideo({ roteiro: 'voz', voz: VOZ, trechos: { [lula.chave]: 30 } }).cenas.find((c) => c.chave === lula.chave)
  assert.ok(longo.fim - longo.inicio <= ENTRADA_AUDIO + MAX_TRECHO + 0.51)
  assert.deepEqual(cenasComTrecho(montarVideo({ roteiro: 'versoes', obra: OBRA })).map((c) => c.rotulo), ['1ª dublagem · Delart (1994)', '2ª dublagem · Delart (2019)'])
  // a legenda credita o áudio
  assert.match(legendaDoVideo(com, { comAudio: true }), /🎧 Áudio: trechos da dublagem brasileira, com a voz de Glauco Marques\./)
  assert.doesNotMatch(legendaDoVideo(com), /🎧/)
})

test('elenco de um título: uma voz por cena, o elenco todo e a legenda com "personagem: voz"', () => {
  const obra = {
    titulo: 'Wandinha', ano: '2022', poster: '/w.jpg', animacao: false,
    elenco: { estudio: 'Doublesound', ano: '2022', linhas: [
      { personagem: 'Wandinha Addams', dublador: 'Laura Castro', foto: '/laura.jpg', fotoPersonagem: '/jenna.jpg' },
      { personagem: 'Enid', dublador: 'Bruna Laynes', foto: null, fotoPersonagem: '/emma.jpg' },
    ] },
  }
  const v = montarVideo({ roteiro: 'elenco', obra })
  assert.deepEqual(v.cenas.map((c) => c.tipo), ['gancho', 'vozDoElenco', 'vozDoElenco', 'elencoTodo', 'final'])
  assert.equal(v.textos.gancho, 'Quem dubla Wandinha no Brasil?')
  assert.deepEqual(fotosDoVideo(v), { dubladores: ['/laura.jpg'], personagens: ['/jenna.jpg', '/emma.jpg'] })
  assert.deepEqual(cenasComTrecho(v).map((c) => c.rotulo), ['Wandinha Addams · Laura Castro', 'Enid · Bruna Laynes'])
  const legenda = legendaDoVideo(v)
  assert.match(legenda, /^Quem dubla Wandinha no Brasil \(Doublesound, 2022\) 🎙️/)
  assert.match(legenda, /Wandinha Addams: Laura Castro\nEnid: Bruna Laynes/)
  assert.match(legenda, /#wandinha #lauracastro/)
  // uma voz só: sem a tela do elenco todo; animação: o personagem vira o pôster
  const uma = montarVideo({ roteiro: 'elenco', obra: { ...obra, animacao: true, elenco: { ...obra.elenco, linhas: obra.elenco.linhas.slice(0, 1) } } })
  assert.deepEqual(uma.cenas.map((c) => c.tipo), ['gancho', 'vozDoElenco', 'final'])
  assert.equal(uma.obra.elenco.linhas[0].fotoPersonagem, null)
  assert.equal(montarVideo({ roteiro: 'elenco', obra: { ...obra, elenco: { linhas: [] } } }), null)
})

test('elencos do título: um por dublagem da ficha; sem versões, um só com a 1ª voz de cada ator', async () => {
  const { elencosDoTitulo } = await import('@/utils/cartaoDivulgacao')
  const elenco = [{ id: 1, nome: 'Jenna Ortega', personagem: 'Wednesday Addams (voice)', foto: '/j.jpg' }, { id: 2, nome: 'Emma Myers', personagem: 'Enid', foto: '/e.jpg' }, { id: 3, nome: 'Sem voz', personagem: 'X' }]
  const atores = { 1: { lista: [{ nome: 'Laura Castro', foto: '/l.jpg' }] }, 2: { lista: [{ nome: 'Bruna Laynes' }] } }
  const unico = elencosDoTitulo({ atores, elenco })
  assert.equal(unico.length, 1)
  assert.equal(unico[0].id, 'unica')
  assert.deepEqual(unico[0].linhas.map((l) => [l.personagem, l.dublador, l.foto, l.fotoPersonagem]), [['Wednesday Addams', 'Laura Castro', '/l.jpg', '/j.jpg'], ['Enid', 'Bruna Laynes', null, '/e.jpg']])
  assert.deepEqual(elencosDoTitulo({ atores: {}, elenco }), [])
})

test('CapCut: tempo por voz e os marcadores de onde cada fala entra', async () => {
  const { marcadoresDoVideo, textoDosMarcadores, tempoComDecimo, MAX_TEMPO_POR_VOZ } = await import('@/utils/videoDivulgacao')
  const padrao = montarVideo({ roteiro: 'voz', voz: VOZ })
  const longo = montarVideo({ roteiro: 'voz', voz: VOZ, tempoPorVoz: 5 })
  const cena = longo.cenas.find((c) => c.tipo === 'personagem')
  assert.equal(Math.round((cena.fim - cena.inicio) * 10) / 10, 5)
  assert.ok(Math.abs(longo.duracao - padrao.duracao - 3 * (5 - DURACAO.personagem)) < 0.05)
  // menos que o padrão não encurta; mais que o máximo é cortado
  assert.equal(montarVideo({ roteiro: 'voz', voz: VOZ, tempoPorVoz: 1 }).duracao, padrao.duracao)
  const max = montarVideo({ roteiro: 'voz', voz: VOZ, tempoPorVoz: 30 }).cenas.find((c) => c.tipo === 'personagem')
  assert.equal(Math.round((max.fim - max.inicio) * 10) / 10, MAX_TEMPO_POR_VOZ)
  const m = marcadoresDoVideo(longo)
  assert.equal(m.length, 3)
  assert.equal(m[0].inicio, Math.round((cena.inicio + ENTRADA_AUDIO) * 10) / 10)
  assert.match(textoDosMarcadores(longo), /^0:03,2 · Lula Molusco · Bob Esponja \(até 4,3 s\)\n/)
  assert.equal(tempoComDecimo(3.15), '0:03,2')
  assert.equal(tempoComDecimo(65.04), '1:05,0')
})
