import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pareceLink, tituloDaPaginaWiki } from '@/utils/fontes'
import { lerPerfilDubladorWiki, lerPerfilEstudioWiki } from '@/services/dublagemWiki/perfis'

test('link da Dublagem Wiki → título da página', () => {
  assert.equal(tituloDaPaginaWiki('https://dublagem.fandom.com/wiki/Abner_Debret'), 'Abner Debret')
  assert.equal(tituloDaPaginaWiki('https://dublagem.fandom.com/wiki/Al%C3%AA_Chiaradia#Filmes'), 'Alê Chiaradia')
  assert.equal(tituloDaPaginaWiki('dublagem.fandom.com/pt-br/wiki/Mauro_Ramos_(dublador)?so=search'), 'Mauro Ramos (dublador)')
  assert.equal(tituloDaPaginaWiki('https://dublagem.fandom.com/index.php?title=Wendel_Bezerra&action=edit'), 'Wendel Bezerra')
  assert.equal(tituloDaPaginaWiki('http://dublagem.wikia.com/wiki/Guilherme_Briggs'), 'Guilherme Briggs')
  // não é página de pessoa, não é da wiki ou não é link
  assert.equal(tituloDaPaginaWiki('https://dublagem.fandom.com/wiki/Categoria:Dubladores'), '')
  assert.equal(tituloDaPaginaWiki('https://dublagem.fandom.com/wiki/Arquivo:Foto.jpg'), '')
  assert.equal(tituloDaPaginaWiki('https://dublagem.fandom.com/'), '')
  assert.equal(tituloDaPaginaWiki('https://pt.wikipedia.org/wiki/Guilherme_Briggs'), '')
  assert.equal(tituloDaPaginaWiki('Mauro Ramos'), '')
  assert.equal(tituloDaPaginaWiki(''), '')
  assert.equal(pareceLink('https://pt.wikipedia.org/wiki/X'), true)
  assert.equal(pareceLink('pt.wikipedia.org/wiki/X'), true)
  assert.equal(pareceLink('Mauro Ramos'), false)
})

// trecho real (Abner Debret): o quadro com sublinhado, nome_artístico e campos na mesma linha
const ABNER = `{{Infobox_de_dublador
|imagem=Abner Debret.jpg
|nome_artístico=Abner Debret<br><small>(Pronúncia: ''Debrê'')</small>
|ocupação=Ator<br>Cantor<br>Dublador
|lugar_onde_exerce_dublagem=São Paulo, SP {{Bandeira|SP}}
|status=Ativo em Dublagem
|demo_voz_natural=Bzer.mp3
|nascimento=5 de abril de 1995|idade={{Idade|06|04|1995}}|demo_voz_cantando_2=Jingle.mp3}}'''Abner Debret''' (5 de abril de 1995) é um ator e dublador brasileiro.

==Trabalhos em Dublagem==
`

test('perfil: o quadro com sublinhado ("Infobox_de_dublador") também é de dublador', () => {
  const p = lerPerfilDubladorWiki(ABNER)
  assert.ok(p)
  assert.equal(p.nome, 'Abner Debret')
  assert.equal(p.nascimento, '1995-04-05')
  assert.equal(p.situacao, 'ativo')
  assert.equal(p.arquivoFoto, 'Abner Debret.jpg')
  assert.deepEqual(p.amostras.map((a) => a.arquivo), ['Bzer.mp3', 'Jingle.mp3'])
  assert.deepEqual(p.perfilDublagem.ocupacoes, ['Ator', 'Cantor', 'Dublador'])
  // não é estúdio
  assert.equal(lerPerfilEstudioWiki(ABNER, { exigirInfobox: false }), null)
})

const ALICE = `{{Infobox de ator
|imagem=Alice.jpg
|nome_completo=Alice Braga Moraes
|nascimento=15 de abril de 1983
|local_nascimento=São Paulo, SP {{Bandeira|SP}}
|ocupação=Atriz
|status=Ativo
|primeiro_trabalho=}}
'''Alice Braga Moraes''' (São Paulo, 15 de abril de 1983) é uma atriz brasileira.
`

test('perfil: a página de ator só vale quando escolhida pelo link', () => {
  assert.equal(lerPerfilDubladorWiki(ALICE), null)
  const p = lerPerfilDubladorWiki(ALICE, { aceitarAtor: true })
  assert.equal(p.nascimento, '1983-04-15')
  assert.equal(p.localNascimento, 'São Paulo, SP')
  assert.equal(p.perfilDublagem.nomeCompleto, 'Alice Braga Moraes')
})
