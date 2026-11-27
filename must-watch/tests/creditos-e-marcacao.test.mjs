/*
 * A importação não traz "Placas" (quem leu os letreiros), nem "Não creditado" como pessoa, nem a
 * marcação de fórum colada no nome ("[b]Márcio Aguena[/b]" virou dublador cadastrado em 11/2026).
 * Os três leitores: tabela da wiki, o formato DubLanet migrado e o texto colado.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { interpretarWikitexto } from '@/services/dublagemWiki/interpretar'
import { interpretarFormatoDublanet } from '@/services/dublagemWiki/dublanet'
import { interpretarTextoSimples } from '@/services/dublagemWiki/textoSimples'
import { ehCreditoTecnico, ehNaoCreditado, naoEhNomeDePessoa, semMarcacaoDeForum } from '@/utils/nomeDePessoa'

const nomes = (r) => r.linhas.flatMap((l) => l.dubladores.map((d) => d.nome))

test('regras: crédito técnico, "não creditado" e marcação de fórum', () => {
  for (const t of ['Placas', 'placas', 'Letreiros', 'Insertos']) assert.equal(ehCreditoTecnico(t), true, t)
  assert.equal(ehCreditoTecnico('Placas Tectônicas'), false)
  for (const t of ['Não creditado', 'Não Creditada', 'nao creditados', 'Uncredited']) assert.equal(ehNaoCreditado(t), true, t)
  assert.equal(semMarcacaoDeForum('[b]Márcio Aguena[/b]'), 'Márcio Aguena')
  assert.equal(semMarcacaoDeForum('[B] [B]Tatá Guarnieri').trim(), 'Tatá Guarnieri')
  assert.equal(semMarcacaoDeForum('[color=#f00]Fulano[/color]'), 'Fulano')
  // a última trava (gravar e o filtro "Suspeitos"): os que já entraram assim
  for (const n of ['[B]Anderson Coutinho [', 'Martha Cohen[b]', 'colspan:"2" |Clécio Souto', 'Placas']) assert.equal(naoEhNomeDePessoa(n), true, n)
  assert.equal(naoEhNomeDePessoa('Márcio Aguena'), false)
})

test('texto colado: sem "Placas", sem "[b]", "(Não creditado)" fica sem o nome do personagem', () => {
  const r = interpretarTextoSimples([
    'Placas: Marco Moreira',
    'Não Creditado: Fulano Silva',
    'Não creditado (Velminha): Amanda Borgerth',
    'John Doe (Não Creditado): Beltrano Souza',
    'Matthew Lillard (Mascote): [b]Márcio Aguena',
    '*Kate Micucci (Velma): [b]Fernanda Baronne[/b]',
    'Fulano Tal (Letreiros): Ciclano',
  ].join('\n'))
  assert.deepEqual(r.linhas.map((l) => l.original), ['John Doe', 'Matthew Lillard', 'Kate Micucci'])
  assert.equal(r.linhas[0].personagem, null)
  assert.deepEqual(nomes(r), ['Beltrano Souza', 'Márcio Aguena', 'Fernanda Baronne'])
})

test('formato DubLanet migrado: marcador de lista, "[b]", "Não creditado" e "Placas" de fora', () => {
  const r = interpretarFormatoDublanet([
    '*Não creditado (Velminha): [[Amanda Borgerth]]',
    '*[[Kate Micucci]] (Velma): [b][[Fernanda Baronne]][/b]',
    '*[[Matthew Lillard]] (Mascote): [[Márcio Aguena]]',
    '*Fulano (Placas): [[Marco Moreira]]',
    '*[[Chris Parnell]] (Não creditado): [[Pedro Azevedo]]',
  ].join('\n'))
  assert.deepEqual(r.linhas.map((l) => l.original), ['Kate Micucci', 'Matthew Lillard', 'Chris Parnell'])
  assert.deepEqual(nomes(r), ['Fernanda Baronne', 'Márcio Aguena', 'Pedro Azevedo'])
  assert.equal(r.linhas[2].personagem, '')
})

test('tabela da wiki: linha "Placas" sai; personagem "Não creditado" fica sem nome; "[b]" sai do dublador', () => {
  const wiki = `==Elenco==
{| class="wikitable"
! Personagem !! Voz Original !! Dublador
|-
| Placas || [[Frank Welker]] || [[Marco Moreira]]
|-
| Não creditado || [[Tom Kenny]] || [[André Belizar]]
|-
| Velma || [[Kate Micucci]] || [b][[Fernanda Baronne]][/b]
|}`
  const r = interpretarWikitexto(wiki)
  assert.deepEqual(r.linhas.map((l) => l.original), ['Tom Kenny', 'Kate Micucci'])
  assert.equal(r.linhas[0].personagem, '')
  assert.deepEqual(nomes(r), ['André Belizar', 'Fernanda Baronne'])
})
