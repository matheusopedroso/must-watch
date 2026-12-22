/*
 * Pessoas sem página no TMDB (ex.: dubladores só da Dublagem Wiki) ganham um id
 * do próprio app: "mw-" + nome normalizado. Mesmo nome = mesma pessoa, ignorando
 * acentos e maiúsculas ("Márcio Simões" e "Marcio Simoes" viram "mw-marcio-simoes").
 */
import { paraComparar, paraSlug } from './texto.js' // relativo: o vite.config.js carrega esta cadeia sem o atalho @/
export const PREFIXO_LOCAL = 'mw-'

export const slugPessoa = (nome) => paraSlug(nome)
  .slice(0, 80)

/* FNV-1a de 32 bits em base 36: curto, estável e igual no app e no servidor */
function resumoDoNome(texto) {
  let h = 0x811c9dc5
  for (const c of texto) {
    h ^= c.codePointAt(0)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(36)
}

/*
 * Nome sem nenhuma letra do nosso alfabeto ("朝倉あき", "Тимур"): o slug sai vazio. Antes o id
 * ficava null e o link da pessoa quebrava a tela ("Missing required param id", no Sentry);
 * agora vira "mw-u-<resumo do nome>" (u = unicode), o mesmo para o mesmo nome.
 */
export const idLocalDe = (nome) => {
  const slug = slugPessoa(nome)
  if (slug) return `${PREFIXO_LOCAL}${slug}`
  const limpo = String(nome || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '')
  return /[\p{L}\p{N}]/u.test(limpo) ? `${PREFIXO_LOCAL}u-${resumoDoNome(limpo)}` : null
}

export const ehIdLocal = (valor) => typeof valor === 'string' && valor.startsWith(PREFIXO_LOCAL)

// Identificador de uma pessoa numa lista de dubladores: id do TMDB ou id local
export const idDaPessoa = (d) => (d?.id ? Number(d.id) : (d?.local || (d?.nome ? idLocalDe(d.nome) : null)))

/*
 * O ator que a wiki lista e o TMDB não tem no elenco, "só no Must Watch": o id do próprio app pelo
 * nome (acima), o personagem da wiki e sem foto. A dublagem grava nele e aparece no
 * elenco da obra; quando o TMDB ganhar o crédito, a escolha pode ser trocada pelo ator de lá.
 */
export function atorLocalDaLinha(linha) {
  const nome = String(linha?.original || '').trim()
  const id = nome ? idLocalDe(nome) : null
  return id ? { id, nome, personagem: linha?.personagem || '', foto: null, soNoApp: true } : null
}

/*
 * "Só o personagem" (22/12/2026): a linha da wiki que só diz PERSONAGEM → VOZ ("Tokomon: Miriam Ficher", comum em
 * anime, cujo elenco do TMDB só traz os dubladores japoneses principais). A voz grava ligada ao personagem, SEM
 * ator: dublagens/{obra}.atores["mw-personagem-tokomon"] = { local, soPersonagem, personagem, lista } — sem `nome`,
 * para o personagem nunca virar uma pessoa (nem no elenco, nem nos índices). O id começa por "mw-" (é do app:
 * ehIdLocal) e por "mw-personagem-" (não é gente: ehIdDePersonagem). Quando o TMDB ganhar o ator, a voz passa
 * para ele (motorDeImportacao.js → linhaDaPrevia: substitui).
 */
export const PREFIXO_PERSONAGEM = `${PREFIXO_LOCAL}personagem-`
export const ehIdDePersonagem = (valor) => typeof valor === 'string' && valor.startsWith(PREFIXO_PERSONAGEM)
export function idDePersonagem(nome) {
  const slug = slugPessoa(nome)
  if (slug) return `${PREFIXO_PERSONAGEM}${slug}`.slice(0, 90)
  const limpo = String(nome || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '')
  return /[\p{L}\p{N}]/u.test(limpo) ? `${PREFIXO_PERSONAGEM}u-${resumoDoNome(limpo)}` : null
}
export function personagemDaLinha(linha) {
  const personagem = String(linha?.personagem || '').trim() || String(linha?.original || '').trim()
  const id = personagem ? idDePersonagem(personagem) : null
  return id ? { id, nome: '', personagem, foto: null, soNoApp: true, soPersonagem: true } : null
}
// créditos da dublagem, não personagens: a linha fica para escolher
const CREDITOS = new Set(['locucao', 'locucoes', 'locutor', 'narracao', 'titulo', 'titulos', 'letreiro', 'letreiros', 'placa', 'placas',
  'insert', 'inserts', 'inserto', 'insertos', 'vinheta', 'vinhetas', 'trailer', 'coro', 'cancao', 'cancoes', 'musica', 'musicas',
  'adicionais', 'adicional', 'diversos', 'diversas', 'figurantes', 'efeitos', 'gritos', 'creditos'])
/*
 * A linha é só personagem → voz: tem personagem, e o "nome do ator" da wiki é ele mesmo (normalizado igual) ou não veio.
 * Créditos ("Locução", "Placas", "Títulos") ficam de fora.
 */
export function ehLinhaSoDePersonagem(linha) {
  const personagem = paraComparar(String(linha?.personagem || '').trim())
  const original = paraComparar(String(linha?.original || '').trim())
  if (!personagem || (original && personagem !== original)) return false
  return !personagem.split(' ').some((p) => CREDITOS.has(p))
}

/*
 * "Só LOCAL" automático na prévia da importação (ModalImportarDublagem.vue, 18/12/2026): a linha sem ator no elenco do
 * TMDB vira o ator só do Must Watch quando o nome parece de PESSOA — 2+ nomes de verdade (fora "de", "van"…), sem número
 * e sem palavra de papel genérico ou de crédito ("Locução", "Título", "Narrador", "Repórter de TV", "Voz do Rádio").
 * Na dúvida, não: a linha fica para o admin escolher, como antes.
 */
const LIGACOES = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'van', 'von', 'der', 'den', 'del', 'della', 'di', 'du', 'la', 'le', 'y', 'bin', 'al', 'el', 'st'])
const GENERICOS = new Set([
  // créditos e partes da dublagem
  'locucao', 'locucoes', 'locutor', 'locutora', 'narrador', 'narradora', 'narracao', 'titulo', 'titulos', 'letreiro', 'letreiros',
  'insert', 'inserts', 'inserto', 'insertos', 'vinheta', 'vinhetas', 'trailer', 'coro', 'corais', 'cancao', 'cancoes', 'musica',
  'musicas', 'cantor', 'cantora', 'cantores', 'voz', 'vozes', 'adicionais', 'adicional', 'outras', 'outros', 'diversos', 'diversas',
  'elenco', 'figurante', 'figurantes', 'efeitos', 'gritos', 'multidao', 'radio', 'tv', 'televisao', 'anuncio', 'comercial',
  // papéis genéricos
  'reporter', 'apresentador', 'apresentadora', 'policial', 'guarda', 'soldado', 'piloto', 'medico', 'medica', 'enfermeira',
  'enfermeiro', 'garcom', 'garconete', 'homem', 'mulher', 'menino', 'menina', 'garoto', 'garota', 'crianca', 'criancas', 'velho',
  'velha', 'senhor', 'senhora', 'jornalista', 'juiz', 'juiza', 'professor', 'professora', 'aluno', 'aluna', 'motorista', 'taxista',
  'atendente', 'secretaria', 'secretario', 'vendedor', 'vendedora', 'cliente', 'bandido', 'capanga', 'seguranca', 'detetive',
  'agente', 'oficial', 'sargento', 'capitao', 'general', 'tenente', 'comandante', 'presidente', 'mae', 'pai', 'filho', 'filha',
])
export function pareceNomeDePessoa(nome) {
  const original = String(nome || '').trim()
  if (!original || /\d/.test(original)) return false
  const palavras = paraComparar(original).split(' ').filter(Boolean)
  if (palavras.length < 2 || palavras.length > 6 || palavras.some((p) => GENERICOS.has(p))) return false
  return palavras.filter((p) => !LIGACOES.has(p)).length >= 2
}
