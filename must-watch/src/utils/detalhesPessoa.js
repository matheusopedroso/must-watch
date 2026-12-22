/*
 * A aba Detalhes da página de pessoa (components/pessoa/ConteudoPessoa.vue), na parte que
 * é só REGRA. Tudo sai do que a página já carregou — créditos do TMDB e dublagens do app —,
 * então a aba não faz nenhuma consulta a mais. Testes em tests/detalhes-pessoa.test.mjs.
 */
import { plural } from '@/utils/midia'
import { paraComparar } from '@/utils/texto'
import { nomesDoEstudio } from '@/utils/nomeEstudio'
import { ehVozOficial, textoVozOficial } from '@/utils/vozOficial'
import { MIN_TITULOS_LINHA } from '@/utils/linhaDoTempo'
import { resumoDoPerfil } from '@/utils/perfilDublagem'

/* a área do TMDB (known_for_department), em português */
export const AREAS_TMDB = {
  Acting: 'Atuação',
  Directing: 'Direção',
  Writing: 'Roteiro',
  Production: 'Produção',
  Sound: 'Som',
  Camera: 'Fotografia',
  Editing: 'Montagem',
  Art: 'Direção de arte',
  'Costume & Make-Up': 'Figurino e maquiagem',
  'Visual Effects': 'Efeitos visuais',
  Lighting: 'Iluminação',
  Creator: 'Criação',
  Crew: 'Equipe técnica',
}

/* a ordem em que as categorias de crédito servem ao "Conhecido por" */
const ORDEM_ATOR = ['atuacao', 'direcao', 'roteiro', 'producao', 'eleMesmo', 'outros']
const ORDEM_DIRETOR = ['direcao', 'roteiro', 'producao', 'atuacao', 'eleMesmo', 'outros']

/* 1999 de "1999", "1999-05-02" ou 1999; null para o que não é ano */
export function anoDe(valor) {
  const ano = Number(String(valor ?? '').slice(0, 4))
  return ano >= 1880 && ano <= 2100 ? ano : null
}

/* todas as obras dos créditos, uma vez cada (a mesma obra pode estar em Atuação e Produção) */
function obrasDosCreditos(creditos, ordem = ORDEM_ATOR) {
  const vistas = new Map()
  for (const categoria of ordem) {
    for (const obra of creditos?.[categoria] || []) {
      if (obra?.chave && !vistas.has(obra.chave)) vistas.set(obra.chave, obra)
    }
  }
  return [...vistas.values()]
}

/*
 * "Conhecido por": as obras mais populares da pessoa, com pôster e sem conteúdo adulto.
 * Só completam a lista quando faltam obras de verdade (cada categoria já vem ordenada por
 * popularidade, services/tmdb/pessoas.js; aqui a mistura é reordenada):
 *   - participação de 1 ou 2 episódios numa série famosa (não define ninguém);
 *   - aparição como ela mesma (talk show, premiação, documentário: "Convidado") e programa de
 *     entrevista, jornalismo ou reality — senão o Tom Hanks era "conhecido" pelo Late Show.
 */
// gêneros do TMDB de programa, não de obra: jornalismo, reality e talk show
const GENEROS_DE_PROGRAMA = new Set([10763, 10764, 10767])

export function conhecidoPor(creditos, { ehDiretor = false, limite = 12 } = {}) {
  const obras = obrasDosCreditos(creditos, ehDiretor ? ORDEM_DIRETOR : ORDEM_ATOR)
    .filter((o) => o.poster && !o.adulto)
    .sort((a, b) => (b.popularidade || 0) - (a.popularidade || 0))
  // o que tem crédito de verdade (atuando, dirigindo…), fora a aparição como ela mesma
  const comTrabalho = new Set(Object.entries(creditos || {})
    .filter(([categoria]) => categoria !== 'eleMesmo')
    .flatMap(([, lista]) => (lista || []).map((o) => o?.chave)))
  const pontual = (o) => o.tipo === 'serie' && o.episodios > 0 && o.episodios < 3
  const soAparece = (o) => !comTrabalho.has(o.chave) || (o.generoIds || []).some((g) => GENEROS_DE_PROGRAMA.has(Number(g)))
  const completa = (o) => pontual(o) || soAparece(o)
  return [...obras.filter((o) => !completa(o)), ...obras.filter((o) => pontual(o) && !soAparece(o)), ...obras.filter(soAparece)].slice(0, limite)
}

/* { de, ate } dos anos que existirem; null sem nenhum */
export function periodoDosAnos(anos) {
  const validos = anos.map(anoDe).filter(Boolean)
  if (!validos.length) return null
  return { de: Math.min(...validos), ate: Math.max(...validos) }
}

/* "1995 – 2026", ou só "2026" quando é um ano só */
export const textoDoPeriodo = (periodo) => (!periodo ? '' : periodo.de === periodo.ate ? String(periodo.de) : `${periodo.de} – ${periodo.ate}`)

/* filmes e séries nos créditos do TMDB (cada obra conta uma vez) */
export function contarObras(creditos) {
  const obras = obrasDosCreditos(creditos)
  return {
    filmes: obras.filter((o) => o.tipo === 'filme').length,
    series: obras.filter((o) => o.tipo === 'serie').length,
  }
}

/* quantos títulos, atores e personagens a pessoa dublou (o ano da obra não é o da dublagem:
   uma redublagem de um filme de 1950 é de agora — por isso não há "dublando desde") */
export function resumoDaDublagem(dublagens = []) {
  const titulos = new Set()
  const atores = new Set()
  const personagens = new Set()
  for (const d of dublagens) {
    if (d.chave) titulos.add(d.chave)
    // "só o personagem" (mw-personagem-…) não conta como ator
    const ator = String(d.atorId || '').startsWith('mw-personagem-') ? null : d.atorId || d.atorNome
    if (ator) atores.add(String(ator))
    for (const p of String(d.personagem || '').split(' / ')) {
      const nome = p.trim().toLowerCase()
      if (nome) personagens.add(nome)
    }
  }
  return {
    titulos: titulos.size,
    atores: atores.size,
    personagens: personagens.size,
  }
}

/* os nomes de estúdio de uma dublagem (a lista por temporada ou o estúdio único), sem repetir */
// limpo: importação antiga gravou o resto da linha do infobox no nome ("Scriptus|direção_de_dublagem=…")
function estudiosDe(d) {
  // "Delart/Wan Marc" conta para os dois (utils/nomeEstudio.js → nomesDoEstudio)
  const nomes = (d.estudios?.length ? d.estudios : [d.estudio])
    .flatMap((e) => nomesDoEstudio(typeof e === 'string' ? e : e?.nome))
  return [...new Set(nomes)]
}

/* os estúdios em que a pessoa mais dublou: [{ nome, total }] (total = títulos diferentes) */
export function estudiosFrequentes(dublagens = [], limite = 8) {
  const porEstudio = new Map()
  for (const d of dublagens) {
    for (const nome of estudiosDe(d)) {
      const titulos = porEstudio.get(nome) || new Set()
      titulos.add(d.chave)
      porEstudio.set(nome, titulos)
    }
  }
  return [...porEstudio]
    .map(([nome, titulos]) => ({ nome, total: titulos.size }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'))
    .slice(0, limite)
}

/*
 * Os títulos dublados da faixa: lançamento mais novo primeiro (pelo ano da obra; sem ano, no fim),
 * só com pôster. Com `destaque` (a obra tem algo a mostrar no pôster, como os rostos dos
 * personagens: personagensDoTitulo), até `reservados` delas entram mesmo sendo antigas (um anime de
 * 1999 ficava de fora dos 20 mais novos) e vêm logo depois dos `depoisDe` mais novos — no fim da
 * faixa ninguém via.
 */
export function dublagensRecentes(titulos = [], limite = 12, { destaque = null, reservados = 4, depoisDe = 4 } = {}) {
  const ordenados = titulos
    .filter((t) => t.poster)
    .map((t, i) => ({ t, i, ano: anoDe(t.ano) || 0 }))
    .sort((a, b) => b.ano - a.ano || a.i - b.i)
    .map(({ t }) => t)
  if (!destaque) return ordenados.slice(0, limite)
  const comDestaque = ordenados.filter(destaque).slice(0, Math.min(reservados, limite))
  const escolhidos = new Set(comDestaque)
  const resto = ordenados.filter((t) => !escolhidos.has(t)).slice(0, limite - comDestaque.length)
  // os mais novos primeiro; os com destaque que já estavam entre eles ficam onde estão
  const topo = []
  for (const t of ordenados) {
    if (topo.length >= depoisDe) break
    if (resto.includes(t) || escolhidos.has(t)) topo.push(t)
  }
  const noTopo = new Set(topo)
  return [...topo, ...comDestaque.filter((t) => !noTopo.has(t)), ...resto.filter((t) => !noTopo.has(t))].slice(0, limite)
}

/*
 * A ficha da aba Detalhes: [{ rotulo, valor, acao? }], só com o que existir.
 * Nascimento e local já estão no topo da página — não se repetem aqui.
 * `acao`: a linha abre algo ao tocar (o perfil profissional abre o modal, ModalPerfilDublagem.vue).
 *   perfilDublagem: pessoas/{id}.perfilDublagem (utils/perfilDublagem.js)
 *   buscarPerfil: sem perfil, a linha aparece mesmo assim para buscar na wiki (só o admin)
 */
// totalTitulos: os "Títulos dublados" da página (com as vozes adicionais: composables/useDublagemDaPessoa.js) — a ficha
// mostra o mesmo número do "Ver tudo (N)" (dez/2026: 1.780 na ficha × 1.794 na lista, a diferença eram as adicionais)
/*
 * O título dublado mais recente (17/12/2026, a linha "Mais recente" da ficha): pelo ANO DA DUBLAGEM quando é uma redublagem
 * (anoDublagem, 18/12/2026) e, senão, pelo ANO DE LANÇAMENTO da obra, que a
 * lista do dublador traz — não é o ano da gravação (uma redublagem de filme antigo entra pelo ano do filme; uma série,
 * pelo da estreia). Fora os títulos sem ano e os só de vozes adicionais. No mesmo ano, a data mais nova, se houver.
 */
// numa redublagem, o ano dela (anoDublagem, do índice do dublador) vale sobre o do lançamento
const quandoDublou = (t) => t?.anoDublagem || t?.ano

export function tituloMaisRecente(titulos = []) {
  let melhor = null
  for (const t of titulos) {
    if (!t?.atores?.length || !anoDe(quandoDublou(t))) continue
    if (!melhor || String(quandoDublou(t)) > String(quandoDublou(melhor))) melhor = t
  }
  return melhor
}

export function fichaDaPessoa({ pessoa, creditos, dublagens = [], titulos = [], totalTitulos = 0, direcaoDublagem = [], traducao = [], perfilDublagem = null, buscarPerfil = false, vozOficial = [], agora = Date.now() }) {
  const ficha = []
  const area = AREAS_TMDB[pessoa?.departamento]
  if (area && !pessoa?.local) ficha.push({ rotulo: 'Área', valor: area })

  // pelos lançamentos no TMDB (o ano de uma obra dublada não é o ano da dublagem)
  const carreira = periodoDosAnos(obrasDosCreditos(creditos).map((o) => o.ano))
  if (carreira) ficha.push({ rotulo: 'Carreira', valor: textoDoPeriodo(carreira) })

  const { filmes, series } = contarObras(creditos)
  if (filmes || series) {
    ficha.push({
      rotulo: 'Cinema e TV',
      valor: [filmes && plural(filmes, 'filme', 'filmes'), series && plural(series, 'série', 'séries')].filter(Boolean).join(' · '),
    })
  }

  const dublagem = resumoDaDublagem(dublagens)
  dublagem.titulos = Math.max(dublagem.titulos, totalTitulos || 0)
  if (dublagem.titulos) {
    ficha.push({
      rotulo: 'Na dublagem',
      // com títulos suficientes, a linha abre a linha do tempo (components/pessoa/ModalLinhaDoTempo.vue)
      ...(dublagem.titulos >= MIN_TITULOS_LINHA ? { acao: 'linha-do-tempo' } : {}),
      valor: [
        plural(dublagem.titulos, 'título', 'títulos'),
        dublagem.atores && plural(dublagem.atores, 'ator', 'atores'),
        dublagem.personagens && plural(dublagem.personagens, 'personagem', 'personagens'),
      ].filter(Boolean).join(' · '),
    })
  }
  // o lançamento mais recente com a voz dele (tituloMaisRecente); para quem faleceu, "último", e pode ser póstumo
  const recente = tituloMaisRecente(titulos)
  if (recente) {
    ficha.push({ rotulo: pessoa?.falecimento ? 'Último lançamento com a voz' : 'Mais recente', valor: recente.anoDublagem ? `${recente.titulo} (dublagem de ${recente.anoDublagem})` : `${recente.titulo} (${anoDe(recente.ano)})`, acao: 'titulo-recente' })
  }
  // os atores que ele fez na maioria dos títulos (utils/vozOficial.js; a rotina grava no documento dele)
  if (vozOficial?.length) ficha.push({ rotulo: 'Voz oficial de', valor: textoVozOficial(vozOficial) })
  // o perfil profissional da Dublagem Wiki: "Desde 1989 · 37 anos" → o modal com tudo
  const resumoPerfil = resumoDoPerfil(perfilDublagem, agora)
  if (resumoPerfil || buscarPerfil) {
    ficha.push({ rotulo: 'Perfil profissional', valor: resumoPerfil || 'Buscar na wiki', acao: 'perfil-dublagem' })
  }
  // da ficha das obras (indices/creditosFicha): quem dirigiu ou traduziu a dublagem
  if (direcaoDublagem.length) ficha.push({ rotulo: 'Direção de dublagem', valor: plural(direcaoDublagem.length, 'título', 'títulos') })
  if (traducao.length) ficha.push({ rotulo: 'Tradução', valor: plural(traducao.length, 'título', 'títulos') })
  return ficha
}

/*
 * O resumo de um grupo de vozes numa linha (cartão das abas de dublagem e da aba Detalhes):
 * "Matrix, Velozes e Furiosos (Versão Estendida), Up +4" — a observação explica por que a voz está ali
 */
export function resumoDasObras(grupo, limite = 3) {
  const obras = grupo?.obras || []
  const titulos = obras.slice(0, limite).map((o) => (o.observacao ? `${o.titulo} (${o.observacao})` : o.titulo)).join(', ')
  const restantes = Math.max(0, obras.length - limite)
  return restantes ? `${titulos} +${restantes}` : titulos
}

/*
 * O topo da página do ator: a voz que mais o dublou no Brasil (components/pessoa/VozPrincipal.vue).
 *   vozes: os grupos por dublador (composables/useDublagemDaPessoa.js → vozes), do que mais fez para o que menos
 *   totalObras: quantos títulos dele têm dublagem no app
 *   pessoa: { id, nome } — a própria pessoa não é a "Voz no Brasil" dela mesma (dez/2026: o Mauro Ramos fez a voz
 *     original em português e aparecia como a própria voz): sai da conta; só ela → null
 * → { vozes: [{ id, nome }] (uma, ou as empatadas no topo — até 2), texto } ou null
 */
export function vozPrincipal(todas = [], totalObras = 0, pessoa = null) {
  // pelo id ou pelo nome (a mesma pessoa pode estar com o id do TMDB como ator e o de um cadastro local como voz)
  const ehEla = (v) => Boolean(pessoa) && ((v.id != null && pessoa.id != null && String(v.id) === String(pessoa.id))
    || (Boolean(paraComparar(v.nome)) && paraComparar(v.nome) === paraComparar(pessoa.nome)))
  const vozes = todas.filter((v) => !ehEla(v))
  const topo = vozes[0]
  if (!topo?.obras?.length || !totalObras) return null
  const n = topo.obras.length
  const empatadas = vozes.filter((v) => v.obras?.length === n)
  if (empatadas.length > 2) return null // três ou mais empatadas: não há "a voz" dele
  const lista = empatadas.map((v) => ({ id: v.id, nome: v.nome }))
  if (lista.length === 2) {
    return { vozes: lista, rotulo: 'Vozes mais frequentes no Brasil', texto: n === 1 ? 'um título cada' : `${n} títulos cada` }
  }
  if (totalObras === 1) return { vozes: lista, rotulo: 'Voz no Brasil', texto: '' }
  // a maioria dos títulos dele (utils/vozOficial.js): a mesma regra da ficha do dublador
  const oficial = ehVozOficial(n, totalObras) ? 'Voz oficial no Brasil' : null
  if (n === totalObras) return { vozes: lista, rotulo: oficial || 'Voz no Brasil', texto: `em todos os ${totalObras} títulos` }
  if (oficial) return { vozes: lista, rotulo: oficial, texto: `em ${n} de ${plural(totalObras, 'título', 'títulos')}` }
  return { vozes: lista, rotulo: 'Voz mais frequente no Brasil', texto: `em ${n} de ${plural(totalObras, 'título', 'títulos')}` }
}

/*
 * Os rostos dos personagens que a pessoa dublou numa obra, para o canto do pôster
 * (components/PilhaPersonagens.vue): só os que têm a foto da wiki (personagemImagem), sem repetir
 * a mesma imagem, até `max`. → [{ nome, imagem }]
 */
export function personagensDoTitulo(titulo, max = 3) {
  const vistos = new Set()
  const lista = []
  for (const a of titulo?.atores || []) {
    const imagem = a?.personagemImagem
    if (!imagem || vistos.has(imagem)) continue
    vistos.add(imagem)
    lista.push({ nome: String(a.personagem || '').replace(/\s*\((?:voz|voice)\)\s*/gi, '').trim(), imagem })
    if (lista.length >= max) break
  }
  return lista
}
