/*
 * Fontes externas de dados. Módulo leve de propósito: componentes que só
 * precisam do nome/link (ex.: CreditoDublagem) não carregam o parser da wiki.
 */
export const WIKI_NOME = 'Dublagem Wiki'
export const WIKI_BASE = 'https://dublagem.fandom.com'
export const WIKI_LICENCA = { nome: 'CC BY-SA', url: 'https://creativecommons.org/licenses/by-sa/3.0/deed.pt_BR' }

/* a fonte da obra é a Dublagem Wiki? (só ela leva a licença CC BY-SA no crédito; o DubLanet leva só o link) */
export const ehDaWiki = (fonte) => /fandom\.com|wikia/i.test(String(fonte?.url || ''))

/*
 * O título da página a partir do link da Dublagem Wiki: "https://dublagem.fandom.com/wiki/Abner_Debret#Filmes"
 * → "Abner Debret". Aceita sem o "https://", o /pt-br/wiki/, o ?title= e o endereço antigo (wikia).
 * Link de outro site, página especial (Arquivo:, Categoria:…) ou texto que não é link → ''.
 */
const ESPACOS_DA_WIKI = /^(especial|special|arquivo|file|imagem|image|categoria|category|predefini[cç][aã]o|template|usu[aá]rio|user|mediawiki|ajuda|help|discuss[aã]o|talk)\s*:/i
export function tituloDaPaginaWiki(texto) {
  const bruto = String(texto || '').trim()
  if (!bruto || /\s/.test(bruto.split(/[?#]/)[0])) return '' // um nome ("Mauro Ramos") não é link
  let url
  try { url = new URL(/^https?:\/\//i.test(bruto) ? bruto : `https://${bruto}`) } catch { return '' }
  if (!/^dublagem\.(fandom|wikia)\.com$/i.test(url.hostname)) return ''
  let titulo = url.pathname.match(/\/wiki\/(.+)$/)?.[1] || ''
  try { titulo = decodeURIComponent(titulo) } catch { /* fica como veio */ }
  titulo = (titulo || url.searchParams.get('title') || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim()
  return titulo && !ESPACOS_DA_WIKI.test(titulo) ? titulo : ''
}

/* parece um link (para avisar que o link colado não é da Dublagem Wiki) */
export const pareceLink = (texto) => /^(https?:\/\/|www\.)|^[^\s/]+\.[a-z]{2,}(\/|$)/i.test(String(texto || '').trim())
