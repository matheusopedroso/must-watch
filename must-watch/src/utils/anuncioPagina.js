/*
 * O que o leitor de tela anuncia ao trocar de página (composables/useAnunciarPagina.js): o título
 * da aba sem o nome do app no fim ("Duna (2021) | Must Watch" → "Duna (2021)"). Testes em tests/anuncio-pagina.test.mjs.
 */
export const textoDoAnuncio = (titulo) => String(titulo || '').replace(/\s*[|—–-]\s*Must Watch\s*$/i, '').trim() || 'Must Watch'
