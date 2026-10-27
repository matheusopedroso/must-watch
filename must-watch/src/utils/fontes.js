/*
 * Fontes externas de dados. Módulo leve de propósito: componentes que só
 * precisam do nome/link (ex.: CreditoDublagem) não carregam o parser da wiki.
 */
export const WIKI_NOME = 'Dublagem Wiki'
export const WIKI_BASE = 'https://dublagem.fandom.com'
export const WIKI_LICENCA = { nome: 'CC BY-SA', url: 'https://creativecommons.org/licenses/by-sa/3.0/deed.pt_BR' }

/* a fonte da obra é a Dublagem Wiki? (só ela leva a licença CC BY-SA no crédito; o DubLanet leva só o link) */
export const ehDaWiki = (fonte) => /fandom\.com|wikia/i.test(String(fonte?.url || ''))
