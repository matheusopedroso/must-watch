/* O papel do dublador na obra (utils/papelDublador.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { papelDe, papelDaObservacao, separarPapel, personagemDoDublador } from '@/utils/papelDublador'

test('lê o campo e o formato antigo ("como X" na observação)', () => {
  assert.equal(papelDe({ papel: 'Saldeath' }), 'Saldeath')
  assert.equal(papelDe({ observacao: 'criança; como Gonbe' }), 'Gonbe')
  assert.equal(papelDe({ observacao: 'criança' }), '')
  assert.equal(papelDaObservacao(null), '')
  assert.equal(personagemDoDublador({}, 'Roronoa Zoro'), 'Roronoa Zoro')
  assert.equal(personagemDoDublador({ papel: 'Saldeath' }, 'Roronoa Zoro'), 'Saldeath')
})

test('para gravar: o "como X" vira o papel e a observação que só repetia o papel some', () => {
  assert.deepEqual(separarPapel({ observacao: 'como Saldeath' }), { papel: 'Saldeath', observacao: null })
  assert.deepEqual(separarPapel({ observacao: 'criança; como Gonbe' }), { papel: 'Gonbe', observacao: 'criança' })
  assert.deepEqual(separarPapel({ papel: 'Saldeath', observacao: 'Saldeath' }), { papel: 'Saldeath', observacao: null })
  assert.deepEqual(separarPapel({ observacao: 'Versão Estendida' }), { papel: null, observacao: 'Versão Estendida' })
  assert.deepEqual(separarPapel({}), { papel: null, observacao: null })
})

test('foto do personagem: só endereço da wiki, em https', async () => {
  const { imagemDoPapel } = await import('@/utils/papelDublador')
  assert.equal(imagemDoPapel('https://static.wikia.nocookie.net/dublagem/images/a/ab/Luffy.png/revision/latest'), 'https://static.wikia.nocookie.net/dublagem/images/a/ab/Luffy.png/revision/latest')
  assert.equal(imagemDoPapel('http://static.wikia.nocookie.net/x.png'), null)
  assert.equal(imagemDoPapel('https://exemplo.com/x.png'), null)
  // a cópia no Storage (scripts/copiarFotosWiki.cjs) vale; outra pasta do Storage, não
  const copia = 'https://firebasestorage.googleapis.com/v0/b/filmtoday-1276.firebasestorage.app/o/personagens%2Fab12cd34ef56ab78.webp?alt=media&token=t'
  assert.equal(imagemDoPapel(copia), copia)
  assert.equal(imagemDoPapel(copia.replace('personagens', 'backups')), null)
  assert.equal(imagemDoPapel(null), null)
})

test('a linha da tabela leva o arquivo da foto do personagem para os dubladores dela', async () => {
  const { interpretarWikitexto, arquivoDaImagem } = await import('@/services/dublagemWiki/interpretar')
  assert.equal(arquivoDaImagem('[[Arquivo:Monkey D. Luffy 1 (OP).png|80px]]'), 'Monkey D. Luffy 1 (OP).png')
  const wiki = `== Elenco ==
{| class="wikitable"
|-
!Imagens
!Personagens
!Seiyūs
!Dubladores
|-
|[[Arquivo:Luffy.png|80px]]
| rowspan="2" |Luffy
| rowspan="2" |[[Mayumi Tanaka]]
|[[Carol Valença]]
|-
|[[Arquivo:Luffy criança.png|80px]]
|[[Ma Zink]]<br><small>(criança)</small>
|}`
  const [l] = interpretarWikitexto(wiki).linhas
  assert.deepEqual(l.dubladores.map((d) => [d.nome, d.imagemArquivo]), [['Carol Valença', 'Luffy.png'], ['Ma Zink', 'Luffy criança.png']])
})
