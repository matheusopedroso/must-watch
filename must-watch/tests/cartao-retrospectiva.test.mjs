/* O cartão de compartilhar da Retrospectiva: o que entra na imagem (utils/cartaoRetrospectiva.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dadosDaRetrospectiva, fraseDoPeriodo, numerosDoCartao, posteresDoPeriodo, temCartaoRetrospectiva } from '@/utils/cartaoRetrospectiva'

const resumo = (extra = {}) => ({
  titulos: 5, episodios: 5, horas: 9, sequencia: 4, notaMedia: 4.7, genero: 'Animação',
  series: [{ poster: '/s1.jpg' }, { poster: null }, { poster: '/s2.jpg' }],
  filmes: [{ poster: '/f1.jpg' }, { poster: '/s1.jpg' }, { poster: '/f2.jpg' }, { poster: '/f3.jpg' }, { poster: '/f4.jpg' }],
  ...extra,
})

test('pôsteres: séries primeiro, sem repetir nem vazio, até 5', () => {
  assert.deepEqual(posteresDoPeriodo(resumo()), ['/s1.jpg', '/s2.jpg', '/f1.jpg', '/f2.jpg', '/f3.jpg'])
  assert.deepEqual(posteresDoPeriodo(null), [])
})

test('frase e números', () => {
  assert.equal(fraseDoPeriodo(resumo({ filmes: [1, 2, 3], series: [1, 2] })), '3 filmes e 2 séries · 5 episódios')
  assert.equal(fraseDoPeriodo(resumo({ filmes: [1], series: [], episodios: 0 })), '1 filme')
  assert.deepEqual(numerosDoCartao(resumo()).map((n) => n.valor), ['≈ 9h', '4', '★ 4,7'])
  const semNota = numerosDoCartao(resumo({ notaMedia: null, sequencia: 1, episodios: 1 }))
  assert.deepEqual(semNota.slice(1), [{ valor: '1', rotulo: 'DIA SEGUIDO' }, { valor: '1', rotulo: 'EPISÓDIO' }])
})

test('dados do cartão: período, voz, pessoa e cor', () => {
  const d = dadosDaRetrospectiva({
    periodo: { id: '2026', titulo: 'Seu 2026' },
    resumo: resumo(),
    voz: { total: 4, pessoa: { nome: ' Wendel Bezerra ', foto: '/w.jpg' } },
    perfil: { nome: 'Ana', sobrenome: 'Lima' },
    cor: '#e9b649',
  })
  assert.equal(d.sobre, 'MINHA RETROSPECTIVA')
  assert.equal(d.titulo, 'Meu 2026')
  assert.equal(d.total, '5 títulos')
  assert.deepEqual(d.voz, { nome: 'Wendel Bezerra', foto: '/w.jpg', texto: 'em 4 títulos que eu vi' })
  assert.equal(d.pessoa, 'Ana Lima')
  assert.equal(temCartaoRetrospectiva(d), true)
  const mes = dadosDaRetrospectiva({ periodo: { id: 'mes', titulo: 'Outubro de 2026' }, resumo: resumo() })
  assert.equal(mes.sobre, 'MEU MÊS')
  assert.equal(mes.titulo, 'Outubro de 2026')
  assert.equal(mes.voz, null)
  assert.equal(mes.pessoa, null)
  assert.equal(dadosDaRetrospectiva({ periodo: { id: 'mes' }, resumo: resumo({ titulos: 0 }) }), null)
  assert.equal(temCartaoRetrospectiva(null), false)
})
