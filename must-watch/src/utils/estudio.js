/*
 * A página do estúdio de dublagem (EstudioView), na parte que é só REGRA. Quem carrega é
 * composables/useEstudio.js; as ações de admin, composables/useAdminEstudio.js.
 * Testes em tests/estudio.test.mjs.
 */
import { idDaPessoa } from '@/utils/pessoaLocal'
import { plural } from '@/utils/midia'

/* ─── cabeçalho ────────────────────────────────────────────────────────────── */

export const ROTULO_SITUACAO_ESTUDIO = { ativo: 'Em atividade', encerrado: 'Encerrado' }
export const situacaoDoEstudio = (estudo) => (estudo?.situacao === 'encerrado' ? 'encerrado' : 'ativo')

/* o site como link: sem protocolo, ganha https:// */
export function linkDoSite(site) {
  const limpo = String(site || '').trim()
  if (!limpo) return ''
  return /^https?:\/\//i.test(limpo) ? limpo : `https://${limpo}`
}

/* ─── abas ─────────────────────────────────────────────────────────────────── */

export const ABAS_ESTUDIO = ['titulos', 'dubladores', 'personagens']

/* Títulos sempre aparece (mesmo vazia, com o aviso); Dubladores e Personagens só quando tem algum */
export const abasDoEstudio = (titulos = 0, dubladores = 0, personagens = 0) => [
  { id: 'titulos', rotulo: 'Títulos', total: titulos },
  dubladores && { id: 'dubladores', rotulo: 'Dubladores', total: dubladores },
  personagens && { id: 'personagens', rotulo: 'Personagens', total: personagens },
].filter(Boolean)

/* ─── títulos: linha do tempo por década ───────────────────────────────────── */

/* mais recentes primeiro (sem ano vão para o fim) */
export const porAnoDecrescente = (obras) => [...(obras || [])].sort((a, b) => Number(b.ano || 0) - Number(a.ano || 0))

export const decadaDe = (obra) => (Number(obra?.ano) > 1900 ? Math.floor(Number(obra.ano) / 10) * 10 : null)

/* "Anos 90", "Anos 2010", "Sem data" */
export const rotuloDecada = (d) => (!d ? 'Sem data' : d < 2000 ? `Anos ${d % 100}` : `Anos ${d}`)

function contarPorDecada(obras) {
  const totais = new Map()
  for (const o of obras || []) totais.set(decadaDe(o), (totais.get(decadaDe(o)) || 0) + 1)
  return totais
}

/*
 * Os títulos visíveis (a paginação continua valendo) agrupados por década, cada grupo com o
 * total da década em TODOS os filtrados — o cabeçalho diz "Anos 90 · 14" mesmo mostrando 3.
 */
export function gruposPorDecada(visiveis, filtrados) {
  const totais = contarPorDecada(filtrados)
  const grupos = []
  for (const o of visiveis || []) {
    const d = decadaDe(o)
    let g = grupos[grupos.length - 1]
    if (!g || g.decada !== d) {
      g = { decada: d, rotulo: rotuloDecada(d), total: totais.get(d) || 0, itens: [] }
      grupos.push(g)
    }
    g.itens.push(o)
  }
  return grupos
}

/* a trajetória: títulos por década, da mais antiga à mais nova, com a barra proporcional à maior */
export function resumoDecadas(filtrados) {
  const totais = contarPorDecada(filtrados)
  totais.delete(null)
  const maior = Math.max(1, ...totais.values())
  return [...totais]
    .sort((a, b) => a[0] - b[0])
    .map(([d, n]) => ({ decada: d, rotulo: d < 2000 ? `${d % 100}` : `${d}`, total: n, pct: Math.round((n / maior) * 100) }))
}

/* ─── dubladores do estúdio ────────────────────────────────────────────────── */

/* "Título A · Título B · Título C +2" */
export function resumoDeNomes(nomes, max = 3) {
  return nomes.slice(0, max).join(' · ') + (nomes.length > max ? ` +${nomes.length - max}` : '')
}

/* as obras do dublador neste estúdio, com os papéis: "Personagem (Ator)" */
export function obrasDoDublador(dublador, tituloPorChave) {
  if (!dublador) return []
  return dublador.obras
    .map((chave) => {
      const obra = tituloPorChave.get(chave)
      if (!obra) return null
      const papeis = (dublador.papeis?.[chave] || [])
        .map((p) => [p.personagem, p.atorNome && `(${p.atorNome})`].filter(Boolean).join(' '))
        .filter(Boolean)
      return { ...obra, papeis }
    })
    .filter(Boolean)
}

/*
 * Os dubladores de UMA obra (dublagens.carregar) num só cartão por pessoa — o mesmo dublador
 * aparece uma vez por ator dublado. Aceita o formato novo ({ lista }) e o antigo ({ nome }).
 */
export function dubladoresDaObra(dados) {
  const grupos = new Map()
  for (const valor of Object.values(dados || {})) {
    const lista = Array.isArray(valor?.lista) ? valor.lista : (valor?.nome ? [valor] : [])
    for (const d of lista) {
      if (!d?.nome) continue
      const pessoaId = idDaPessoa(d)
      const chave = pessoaId ? `id:${pessoaId}` : `nome:${String(d.nome).toLowerCase()}`
      const grupo = grupos.get(chave) || { ...d, _chave: chave, temporadas: d.temporadas || [] }
      if (d.estudio) grupo.estudio = d.estudio
      if (d.observacao) grupo.observacao = d.observacao
      if (d.temporadas?.length && !grupo.temporadas?.length) grupo.temporadas = d.temporadas
      grupos.set(chave, grupo)
    }
  }
  return [...grupos.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

/* tira os títulos que saíram do estúdio (e quem ficou sem nenhum), sem reler */
export function semTitulos({ obras, dubladores }, chaves) {
  const fora = new Set((chaves || []).map(String))
  return {
    obras: (obras || []).filter((o) => !fora.has(o.chave)),
    dubladores: (dubladores || [])
      .map((d) => ({ ...d, obras: d.obras.filter((c) => !fora.has(c)) }))
      .filter((d) => d.obras.length),
  }
}

/* ─── admin ────────────────────────────────────────────────────────────────── */

export const opcoesAdminEstudio = (desativado) => [
  { id: 'editar', icone: 'editar', rotulo: 'Editar estúdio', descricao: 'Logo, descrição, dados e importação da wiki' },
  {
    id: 'desativar',
    icone: 'desativar',
    rotulo: desativado ? 'Reativar estúdio' : 'Desativar estúdio',
    descricao: desativado ? 'Volta a aparecer no seletor de estúdios' : 'Some do seletor de estúdios (duplicado, nome errado)',
  },
]

export const avisoTransferencia = (total, destino) =>
  `${plural(total, 'título transferido', 'títulos transferidos')} para ${destino}. As páginas dos estúdios atualizam em instantes.`
