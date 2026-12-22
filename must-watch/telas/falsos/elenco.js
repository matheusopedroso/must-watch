// A aba Elenco em cards com dados de mentira (telas/main.js → /elenco-cards): uma série com 12 atores, 3 com
// dublador, 1 com dois (duas versões) e 1 sem foto
const ator = (id, nome, personagem, foto, episodios = 0) => ({ id, nome, personagem, foto, episodios })
export const MIDIA_ELENCO = {
  chave: 'serie:1399', tipo: 'serie', id: 1399, titulo: 'Série de Teste', completo: true,
  elenco: [
    ator(1, 'Emilia Clarke', 'Daenerys Targaryen', '/jNEoVSMydYfWl0vlZCe5jBjodAl.jpg', 62),
    ator(2, 'Kit Harington', 'Jon Snow', '/iCFQAQqb0SgvxEdVYhJtZLhM9kp.jpg', 62),
    ator(3, 'Peter Dinklage', 'Tyrion Lannister', '/9CAd7wr8QZyIN0E7nm8v1B6WkGn.jpg', 67),
    ator(4, 'Pessoa Sem Foto', 'Guarda da Muralha', '', 3),
    ator(5, 'Lena Headey', 'Cersei Lannister', '/cGcwMv6VEx4B5uHl0E4wUAnOOcE.jpg', 62),
    ator(6, 'Nikolaj Coster-Waldau', 'Jaime Lannister', '/6w8RbDqkMTXN6mU1z4gPa5qwbCf.jpg', 55),
  ],
  elencoSecundario: [
    ator(7, 'Sophie Turner', 'Sansa Stark', '/z0bS0x2Q8mQ8M2iu0XfBZRrJ7MX.jpg', 59),
    ator(8, 'Maisie Williams', 'Arya Stark', '/4PG0Zo0R2l64r1Cs0kv9lsaYdx4.jpg', 59),
  ],
}
export const DUBLAGEM_ELENCO = {
  atores: {
    1: { lista: [{ id: null, nome: 'Mariana Torres', estudio: 'Delart' }] },
    2: { lista: [{ id: null, nome: 'Philippe Maia', estudio: 'Delart' }, { id: null, nome: 'Marcus Jardym', estudio: 'Herbert Richers' }] },
    3: { lista: [{ id: null, nome: 'Mauro Ramos', estudio: 'Delart' }] },
    8: { lista: [{ id: null, nome: 'Bruna Laynes', estudio: 'Delart' }] },
    // a mesma voz em dois papéis (a aba Dubladores mostra "2 personagens")
    7: { lista: [{ id: null, nome: 'Bruna Laynes', estudio: 'Delart' }] },
  },
  vozesAdicionais: [{ id: null, local: 'mw-fulana-de-tal', nome: 'Fulana de Tal', estudio: 'Delart', versoes: [] }],
}
