/* Vídeos de divulgação (utils/videoDivulgacao.js): roteiro, cenas, legenda e formato do arquivo */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DURACAO, TRANSICAO, cenasNoInstante, fotosDoVideo, faixa, formatoDeGravacao, hashtag, legendaDoVideo, letrasVisiveis, marcarVozesNovas, montarVideo,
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
  assert.equal(v.textos.gancho, 'Esses personagens têm a mesma voz no Brasil')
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
  assert.deepEqual(fotosDoVideo(v), ['/garcia.jpg', '/ator.jpg', '/icaro.jpg'])
  const animada = montarVideo({ roteiro: 'versoes', obra: { ...OBRA, animacao: true } })
  assert.deepEqual(animada.obra.versoes.map((x) => x.linhas[0].fotoPersonagem), [null, null])
  assert.deepEqual(fotosDoVideo(animada), ['/garcia.jpg', '/icaro.jpg'])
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
