// as fontes de mentira do Importar dublagem (services/fontes/*): ?semwiki = a wiki não acha nada
const q = new URLSearchParams(location.search)
export const fonteDaWiki = {
  id: 'wiki', nome: 'Dublagem Wiki', origem: 'wiki',
  async procurar() { return q.has('semwiki') ? [] : [{ titulo: 'Naruto', url: '#' }, { titulo: 'Naruto Shippuden', url: '#' }, { titulo: 'Boruto: Naruto Next Generations', url: '#' }] },
  async ler() { return { texto: '', fonte: null } },
}
export const fonteDoAnilist = {
  id: 'anilist', async procurar() { return [{ id: 20, titulo: 'NARUTO', ano: 2002, formato: 'TV', provavel: true }, { id: 1735, titulo: 'NARUTO: Shippuuden', ano: 2007, formato: 'TV', provavel: false }] },
  async ler() { return null },
}
