// "Títulos dublados" da pessoa com dados de mentira (telas/main.js → /titulos-dublados): décadas variadas
const anos = ['2023', '2021', '2019', '2014', '2008', '2003', '1999', '1996', '1994', '1988', '1985', '1965', null]
export const TITULOS_FALSOS = anos.map((ano, i) => ({
  chave: `${i % 3 ? 'filme' : 'serie'}:${1000 + i}`, id: 1000 + i, tipo: i % 3 ? 'filme' : 'serie',
  titulo: `Título ${i + 1}`, poster: null, ano, atores: [{ id: i + 1, nome: `Ator ${i + 1}`, personagem: `Personagem ${i + 1}` }],
}))
