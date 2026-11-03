/*
 * O cartão de compartilhar da Retrospectiva (desenho em services/cartaoRetrospectiva.js), na
 * parte que não depende de navegador: o que entra na imagem. Mesmo espírito do cartão do
 * episódio (utils/cartaoCompartilhar.js): é feito do que a PESSOA fez no período, na cor que
 * ela escolheu, e carrega o que só o Must Watch tem — a voz que mais a acompanhou.
 * Testes em tests/cartao-retrospectiva.test.mjs.
 */
import { contar } from '@/utils/retrospectiva'
import { numero } from '@/utils/numeros'

export const MAX_POSTERES = 5

/* os pôsteres do topo: primeiro as séries mais vistas, depois os filmes mais recentes */
export function posteresDoPeriodo(resumo, max = MAX_POSTERES) {
  const vistos = new Set()
  return [...(resumo?.series || []), ...(resumo?.filmes || [])]
    .map((t) => t?.poster)
    .filter((p) => p && !vistos.has(p) && vistos.add(p))
    .slice(0, max)
}

/* "3 filmes e 2 séries · 5 episódios" */
export function fraseDoPeriodo(resumo) {
  const partes = [
    resumo.filmes.length && contar(resumo.filmes.length, 'filme', 'filmes'),
    resumo.series.length && contar(resumo.series.length, 'série', 'séries'),
  ].filter(Boolean).join(' e ')
  return [partes, resumo.episodios && contar(resumo.episodios, 'episódio', 'episódios')].filter(Boolean).join(' · ')
}

/* os três números do cartão: horas, sequência e a média (ou os episódios, sem nota) */
export function numerosDoCartao(resumo) {
  return [
    { valor: `≈ ${numero(resumo.horas)}h`, rotulo: 'DE TELA' },
    { valor: String(resumo.sequencia), rotulo: resumo.sequencia === 1 ? 'DIA SEGUIDO' : 'DIAS SEGUIDOS' },
    resumo.notaMedia
      ? { valor: `★ ${numero(resumo.notaMedia)}`, rotulo: 'MINHA MÉDIA' }
      : { valor: String(resumo.episodios), rotulo: resumo.episodios === 1 ? 'EPISÓDIO' : 'EPISÓDIOS' },
  ]
}

/*
 * { periodo, resumo, voz (topo[0] de useRetrospectiva), perfil, cor } → os dados do desenho.
 *   voz: { total, pessoa: { nome, foto } }
 */
export function dadosDaRetrospectiva({ periodo, resumo, voz = null, perfil = null, cor = null } = {}) {
  if (!periodo || !resumo?.titulos) return null
  const nomeDaPessoa = [perfil?.nome, perfil?.sobrenome].filter(Boolean).join(' ').trim()
  return {
    sobre: periodo.id === 'mes' ? 'MEU MÊS' : 'MINHA RETROSPECTIVA',
    // o cartão fala na primeira pessoa (quem posta é a pessoa): "Meu 2026", não "Seu 2026"
    titulo: periodo.id === 'mes' ? periodo.titulo : `Meu ${periodo.id}`,
    total: contar(resumo.titulos, 'título', 'títulos'),
    frase: fraseDoPeriodo(resumo),
    numeros: numerosDoCartao(resumo),
    genero: resumo.genero || null,
    voz: voz?.pessoa?.nome ? {
      nome: String(voz.pessoa.nome).trim(),
      foto: voz.pessoa.foto || null,
      texto: `em ${contar(voz.total, 'título que eu vi', 'títulos que eu vi')}`,
    } : null,
    posteres: posteresDoPeriodo(resumo),
    pessoa: nomeDaPessoa || null,
    cor: cor || null,
  }
}

export const temCartaoRetrospectiva = (dados) => Boolean(dados?.titulo && dados?.total)
