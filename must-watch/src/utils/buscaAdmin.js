/*
 * Busca rápida do admin (Ctrl+K, components/admin/BuscaAdmin.vue): telas do admin, dubladores
 * (o índice que o app já guarda no aparelho) e títulos (TMDB), numa lista só para andar com as
 * setas. Testadores: leva à tela de Testadores já filtrada. Só regra; testes em tests/busca-admin.test.mjs.
 */
import { MENU_ADMIN } from './adminMenu.js'
import { semAcentoMinusculo } from '@/utils/texto'

export const normalizar = (valor) => semAcentoMinusculo(valor).trim()

const palavras = (texto) => normalizar(texto).split(/\s+/).filter(Boolean)

/* as telas do admin cujo nome (ou grupo) tem todas as palavras digitadas */
export function telasQueCombinam(texto) {
  const busca = palavras(texto)
  if (!busca.length) return []
  return MENU_ADMIN.flatMap((g) => g.itens.map((i) => ({ ...i, grupo: g.titulo })))
    .filter((i) => {
      const alvo = normalizar(`${i.rotulo} ${i.grupo}`)
      return busca.every((p) => alvo.includes(p))
    })
}

/*
 * Tudo numa lista, na ordem em que aparece: telas, dubladores, títulos e, no fim, "procurar nos
 * testadores". Cada item: { id, grupo, rotulo, detalhe, icone, para, poster? }
 */
export function juntarResultados({ texto = '', telas = [], dubladores = [], titulos = [] } = {}) {
  const termo = String(texto || '').trim()
  if (!termo) return []
  const itens = [
    ...telas.map((t) => ({ id: `tela-${t.id}`, grupo: 'Telas do admin', rotulo: t.rotulo, detalhe: t.grupo || '', icone: t.icone, para: t.para })),
    ...dubladores.slice(0, 6).map((d) => ({
      id: `dublador-${d.id}`, grupo: 'Dubladores', rotulo: d.nome, icone: 'microfone',
      detalhe: [d.estudios?.[0], d.obras ? `${d.obras} ${d.obras === 1 ? 'título' : 'títulos'}` : ''].filter(Boolean).join(' · '),
      para: { name: 'ator', params: { id: String(d.id) } },
    })),
    ...titulos.slice(0, 6).map((m) => ({
      id: `titulo-${m.chave || `${m.tipo}:${m.id}`}`, grupo: 'Títulos', rotulo: m.titulo, poster: m.poster || null, icone: 'tela',
      detalhe: [m.tipo === 'serie' ? 'Série' : 'Filme', m.ano].filter(Boolean).join(' · '),
      para: { name: 'detalhes', params: { tipo: m.tipo, id: String(m.id) } },
    })),
  ]
  itens.push({
    id: 'testadores', grupo: 'Testadores', rotulo: `Procurar “${termo}” nos testadores`, detalhe: 'nome, e-mail, canal ou convite',
    icone: 'pessoa', para: { name: 'testadores', query: { busca: termo } },
  })
  return itens
}
