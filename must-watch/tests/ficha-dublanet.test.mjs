/*
 * Ficha do DubLanet pelo link (utils/fichaDublanet.js): o número do tópico, a página simplificada
 * do fórum → o texto da ficha e as respostas, e o leitor de fichas lendo esse texto.
 * A amostra é o tópico real "Vidas Passadas" (tests/fixtures/dublanet-vidas-passadas.html).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fichaDoArquivoDublanet, fonteDublanet, idDoTopicoDublanet, soLinkDublanet, urlArquivoDublanet } from '@/utils/fichaDublanet'
import { interpretarTextoSimples } from '@/services/dublagemWiki/textoSimples'
import { ehDaWiki } from '@/utils/fontes'

const HTML = readFileSync(fileURLToPath(new URL('./fixtures/dublanet-vidas-passadas.html', import.meta.url)), 'utf8')

test('o número do tópico em qualquer link do fórum', () => {
  assert.equal(idDoTopicoDublanet('https://www.dublanet.com.br/comunidade/showthread.php?tid=43616'), 43616)
  assert.equal(idDoTopicoDublanet('https://www.dublanet.com.br/comunidade/showthread.php?tid=43616&pid=99#pid99'), 43616)
  assert.equal(idDoTopicoDublanet('dublanet.com.br/comunidade/archive/index.php?thread-2425.html'), 2425)
  assert.equal(idDoTopicoDublanet('https://www.dublanet.com.br/comunidade/thread-52963.html'), 52963)
  assert.equal(idDoTopicoDublanet('https://dublagem.fandom.com/wiki/Vidas_Passadas'), null)
  assert.equal(soLinkDublanet(' https://www.dublanet.com.br/comunidade/showthread.php?tid=1 '), true)
  assert.equal(soLinkDublanet('ESTÚDIO: X\nhttps://www.dublanet.com.br/comunidade/showthread.php?tid=1'), false)
  assert.equal(urlArquivoDublanet(7), 'https://www.dublanet.com.br/comunidade/archive/index.php?thread-7.html')
  assert.deepEqual(fonteDublanet(43616, 'Vidas Passadas'), { nome: 'DubLanet', url: 'https://www.dublanet.com.br/comunidade/showthread.php?tid=43616', titulo: 'Vidas Passadas' })
  assert.equal(ehDaWiki(fonteDublanet(1)), false)
  assert.equal(ehDaWiki({ url: 'https://dublagem.fandom.com/wiki/X' }), true)
})

test('a página simplificada do tópico → a ficha (1º post) e as respostas', () => {
  const r = fichaDoArquivoDublanet(HTML)
  assert.equal(r.titulo, 'Vidas Passadas (Past Lives)')
  assert.match(r.ficha, /^ESTÚDIO:\n\nWoodvideo Dubbing/)
  assert.doesNotMatch(r.ficha, /attachment|<|&amp;/)
  assert.deepEqual(r.respostas.map((x) => x.autor), ['Paseven'])
  assert.match(r.respostas[0].texto, /^Mídia: Netflix/)
  assert.equal(fichaDoArquivoDublanet('<html>404</html>'), null)
})

test('o leitor de fichas entende a ficha do DubLanet (até a linha sem ":" depois do personagem)', () => {
  const lido = interpretarTextoSimples(fichaDoArquivoDublanet(HTML).ficha)
  assert.deepEqual(lido.estudios, ['Woodvideo Dubbing'])
  assert.equal(lido.ficha.direcao, 'Luciene Andreotti')
  assert.equal(lido.ficha.traducao, 'Thaís Felício')
  const linhas = lido.linhas.map((l) => `${l.original} (${l.personagem}): ${l.dubladores.map((d) => d.nome).join(', ')}`)
  assert.ok(linhas.includes('Greta Lee (Na Young / Nora): Samira Fernandes'))
  assert.ok(linhas.includes('Yun Ji-hye (Mãe da Na Yong): Amazyles de Almeida'))
  assert.equal(lido.linhas.filter((l) => l.personagem).length, 9)
})
