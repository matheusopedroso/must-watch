// A página Começados (telas/main.js → /comecados): títulos de mentira abertos no Stremio/Nuvio
import { computed, ref } from 'vue'

const hora = 3600_000
const agora = Date.now()
const lista = ref([
  { chave: 'filme:157336', tipo: 'filme', id: 157336, titulo: 'Interestelar', ano: 2014, app: 'nuvio', quando: agora - 2 * hora, poster: null },
  { chave: 'serie:1399:s2e4', tipo: 'serie', id: 1399, titulo: 'Game of Thrones', temporada: 2, episodio: 4, app: 'stremio', quando: agora - 30 * hora, poster: null },
  { chave: 'filme:27205', tipo: 'filme', id: 27205, titulo: 'A Origem', ano: 2010, app: 'nuvio', quando: agora - 9 * 24 * hora, adiadoEm: agora, poster: null },
  { chave: 'filme:603', tipo: 'filme', id: 603, titulo: 'Matrix', ano: 1999, app: 'stremio', quando: agora - 40 * 24 * hora, poster: null },
])
const tirar = (item) => { lista.value = lista.value.filter((i) => i.chave !== item.chave) }

export function useComecados() {
  return {
    pode: computed(() => true), carregando: computed(() => false),
    lista: computed(() => lista.value), perguntar: computed(() => lista.value.slice(0, 2)),
    terminei: tirar, tirar, adiar: () => {},
  }
}
