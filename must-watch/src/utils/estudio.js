/*
 * A página do estúdio de dublagem (EstudioView), na parte que é só REGRA. Quem carrega é
 * composables/useEstudio.js; as ações de admin, composables/useAdminEstudio.js.
 * Testes em tests/estudio.test.mjs.
 */
import { idDaPessoa } from '@/utils/pessoaLocal'
import { plural } from '@/utils/midia'
import { nomesDoEstudio } from '@/utils/nomeEstudio'
import { nomesParecidos, normalizarParaComparar } from '@/utils/dubladorParecido'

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

export const ABAS_ESTUDIO = ['titulos', 'dubladores']

/* Títulos sempre aparece (mesmo vazia, com o aviso); Dubladores só quando tem alguém */
export const abasDoEstudio = (titulos = 0, dubladores = 0) => [
  { id: 'titulos', rotulo: 'Títulos', total: titulos },
  dubladores && { id: 'dubladores', rotulo: 'Dubladores', total: dubladores },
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

/* ─── a ficha do estúdio (o cartão à direita do topo, no computador) ─────────────────────────── */

const juntarNomes = (nomes) => new Intl.ListFormat('pt-BR', { style: 'long', type: 'conjunction' }).format(nomes)

/* "Fulano (120), Ciclano (80) e Beltrano (12)": os `max` primeiros da equipe */
export const textoDaEquipe = (pessoas = [], max = 3) => juntarNomes(pessoas.slice(0, max).map((p) => (p.total > 1 ? `${p.nome} (${p.total})` : p.nome)))

/* a década com mais títulos (só faz sentido com 2+ décadas): { decada, total } | null */
export function decadaForte(obras = []) {
  const totais = contarPorDecada(obras)
  totais.delete(null)
  if (totais.size < 2) return null
  const [decada, total] = [...totais].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]
  return { decada, total }
}

/*
 * As linhas da ficha, no padrão da ficha do dublador (utils/detalhesPessoa.js → fichaDaPessoa), só
 * com o que a página já leu (o resumo do estúdio): nenhuma leitura a mais.
 *   Situação · Na dublagem (títulos e dubladores) · Cinema e TV · Período · Auge ·
 *   Vozes da casa (os 3 com mais títulos ali) · Direção de dublagem e Tradução (a equipe do resumo,
 *   functions/creditosFicha.js → equipeDosEstudios) · Fundadores
 * Os anos são os das obras (o ano da dublagem pode ser outro): o mesmo cuidado da carreira da pessoa.
 */
export function fichaDoEstudio({ situacao = 'ativo', estudo = {}, obras = [], dubladores = [], equipe = {}, agora = Date.now() } = {}) {
  const ficha = [{ rotulo: 'Situação', valor: ROTULO_SITUACAO_ESTUDIO[situacao] || ROTULO_SITUACAO_ESTUDIO.ativo }]
  if (obras.length) {
    ficha.push({
      rotulo: 'Na dublagem',
      valor: [plural(obras.length, 'título', 'títulos'), dubladores.length && plural(dubladores.length, 'dublador', 'dubladores')].filter(Boolean).join(' · '),
    })
    const filmes = obras.filter((o) => o.tipo === 'filme').length
    const series = obras.filter((o) => o.tipo === 'serie').length
    if (filmes && series) ficha.push({ rotulo: 'Cinema e TV', valor: `${plural(filmes, 'filme', 'filmes')} · ${plural(series, 'série', 'séries')}` })
    // sem os anúncios (obra com ano à frente: dublada antes da estreia não diz quando o estúdio atuou)
    const anoAtual = new Date(agora).getFullYear()
    const anos = obras.map((o) => Number(String(o.ano || '').slice(0, 4))).filter((a) => a > 1900 && a <= anoAtual)
    if (anos.length) {
      const de = Math.min(...anos)
      const ate = Math.max(...anos)
      ficha.push({ rotulo: 'Títulos de', valor: de === ate ? String(de) : `${de} – ${ate}` })
    }
    const forte = decadaForte(obras)
    if (forte) ficha.push({ rotulo: 'Auge', valor: `${rotuloDecada(forte.decada)} · ${plural(forte.total, 'título', 'títulos')}`, acao: 'decadas' })
  }
  if (dubladores.length >= 3) ficha.push({ rotulo: 'Vozes da casa', valor: juntarNomes(dubladores.slice(0, 3).map((d) => d.nome)), longo: true })
  if (equipe?.direcao?.length) ficha.push({ rotulo: 'Direção de dublagem', valor: textoDaEquipe(equipe.direcao), longo: true })
  if (equipe?.traducao?.length) ficha.push({ rotulo: 'Tradução', valor: textoDaEquipe(equipe.traducao), longo: true })
  if (estudo?.fundadores) ficha.push({ rotulo: 'Fundadores', valor: estudo.fundadores, longo: true })
  return ficha
}

/*
 * O cartão mostra as mesmas 5 linhas do cartão do dublador; o resto vai para o "Mais detalhes" (o
 * modal com a descrição). A ordem de preferência do cartão é a de baixo; sem uma delas, a próxima
 * linha da ficha ocupa o lugar. → { cartao, resto } (cada um na ordem da ficha)
 */
export const LINHAS_NO_CARTAO = 5
const PREFERIDAS_NO_CARTAO = ['Situação', 'Na dublagem', 'Cinema e TV', 'Auge', 'Direção de dublagem']
export function partirFicha(ficha = [], max = LINHAS_NO_CARTAO) {
  const escolhidas = new Set(ficha.filter((l) => PREFERIDAS_NO_CARTAO.includes(l.rotulo)).slice(0, max).map((l) => l.rotulo))
  for (const l of ficha) if (escolhidas.size < max) escolhidas.add(l.rotulo)
  return { cartao: ficha.filter((l) => escolhidas.has(l.rotulo)), resto: ficha.filter((l) => !escolhidas.has(l.rotulo)) }
}

/*
 * A wiki separa as datas por linha, e elas chegam coladas: "1959 (Rivaton)7 de junho de 1971 (Tecnisom)…"
 * → uma por linha (o topo da página) ou com o separador dado (" · " no cartão da lista /estudios)
 */
export const separarDatas = (texto, separador = '\n') => String(texto || '').replace(/\)(?=[^\s,.;)·])/g, `)${separador}`)

/*
 * Admin, tela /estudios: os cadastros a revisar (como "Suspeitos" e "Parecidos" dos dubladores).
 *   suspeito: o nome junta estúdios ("Delart/Wan Marc": os títulos já contam para cada um — basta
 *             desativar o junto) ou não é nome de estúdio
 *   parecido: nome igual ou com uma letra de diferença (utils/dubladorParecido.js), ou o começo de
 *             outro ("Delart" × "Delart Rio") — sempre apontando o que tem mais títulos ("Transferir")
 * lista: [{ id, nome, obras }] → Map(id → { tipo: 'suspeito'|'parecido', texto, nomes? (os separados), alvo? (o parecido) })
 */
const palavrasDe = (nome) => normalizarParaComparar(nome).split(' ').filter(Boolean)
const comecaCom = (maior, menor) => menor.length < maior.length && menor.join('').length >= 4 && menor.every((p, i) => maior[i] === p)
export function revisaoDosEstudios(lista = []) {
  const revisao = new Map()
  for (const e of lista) {
    const nomes = nomesDoEstudio(e.nome)
    if (nomes.length > 1) revisao.set(e.id, { tipo: 'suspeito', nomes, texto: `Junta ${juntarNomes(nomes)}: os títulos já contam para cada um` })
    else if (!nomes.length) revisao.set(e.id, { tipo: 'suspeito', texto: 'Não parece nome de estúdio' })
  }
  const comPalavras = lista.filter((e) => !revisao.has(e.id)).map((e) => ({ e, palavras: palavrasDe(e.nome) }))
  for (const a of comPalavras) {
    let alvo = null
    for (const b of comPalavras) {
      if (a.e.id === b.e.id) continue
      const maisTitulos = (Number(b.e.obras) || 0) > (Number(a.e.obras) || 0) || ((Number(b.e.obras) || 0) === (Number(a.e.obras) || 0) && b.e.id < a.e.id)
      if (!maisTitulos) continue
      const parece = nomesParecidos(a.e.nome, b.e.nome) || comecaCom(a.palavras, b.palavras) || comecaCom(b.palavras, a.palavras)
      if (parece && (!alvo || (Number(b.e.obras) || 0) > (Number(alvo.obras) || 0))) alvo = b.e
    }
    if (alvo) revisao.set(a.e.id, { tipo: 'parecido', alvo, texto: `Parecido com ${alvo.nome} (${plural(Number(alvo.obras) || 0, 'título', 'títulos')})` })
  }
  return revisao
}

/*
 * O "⋮" de admin de um cartão da lista /estudios: as ações diretas de quem está em revisão vêm
 * primeiro (como "Juntar com…" dos dubladores), depois as de sempre (opcoesAdminEstudio).
 */
export function opcoesDoEstudioNaLista(e, revisao = null) {
  if (!e) return []
  const titulos = (n) => plural(Number(n) || 0, 'título', 'títulos')
  return [
    revisao?.alvo && {
      id: 'juntar',
      icone: 'trocar',
      rotulo: `Juntar com ${revisao.alvo.nome}`,
      descricao: `${titulos(e.obras)} ${Number(e.obras) === 1 ? 'passa' : 'passam'} para ${revisao.alvo.nome} (${titulos(revisao.alvo.obras)}) e este cadastro sai da lista`,
    },
    revisao?.nomes?.length > 1 && {
      id: 'separar',
      icone: 'desativar',
      rotulo: 'Tirar o cadastro junto',
      descricao: `Os títulos já contam para ${juntarNomes(revisao.nomes)}; este cadastro sai da lista`,
    },
    ...opcoesAdminEstudio(e.desativado === true),
  ].filter(Boolean)
}

/*
 * No celular a ficha não tem cartão: uma linha curta embaixo do nome ("1.074 títulos · 864 dubladores
 * · Auge nos Anos 2010") que abre o "Sobre o estúdio" com a ficha inteira.
 */
export function resumoDoEstudio({ obras = [], dubladores = [] } = {}) {
  const forte = decadaForte(obras)
  return [
    obras.length && plural(obras.length, 'título', 'títulos'),
    dubladores.length && plural(dubladores.length, 'dublador', 'dubladores'),
    forte && `Auge nos ${rotuloDecada(forte.decada)}`,
  ].filter(Boolean).join(' · ')
}
