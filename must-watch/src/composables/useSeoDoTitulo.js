/*
 * SEO da página do título (utils/seo.js): o título de busca ("Duna (2021): dubladores, elenco e
 * onde assistir"), a description com as primeiras vozes do elenco quando a dublagem chega e os
 * dados estruturados. Falhou ao carregar: nada muda — as tags do servidor ficam
 * (functions/previaLink.js). Endereço que não existe já vem do servidor com 404 e noindex; um erro
 * passageiro aqui (rede, o robô do Google) não tira a página da busca.
 *   useSeoDoTitulo(midia, chave)
 */
import { computed, watchEffect } from 'vue'
import { useDublagensStore } from '@/stores/dublagens'
import { seoMidia } from '@/utils/seo'

// soElenco: a página do elenco completo (rota 'elenco', a mesma view): o efeito depende dele, então trocar entre
// o título e a página do elenco refaz o SEO (a rota padrão, no afterEach, já tinha posto o genérico)
export function useSeoDoTitulo(midia, chave, soElenco = { value: false }) {
  const dublagens = useDublagensStore()
  const vozes = computed(() => (midia.value?.elenco || []).slice(0, 8)
    .map((a) => ({ dublador: dublagens.dubladoresDe(chave.value, a.id)[0]?.nome, personagem: dublagens.personagemDe(chave.value, a.id) || a.personagem }))
    .filter((v) => v.dublador))
  watchEffect(() => {
    const elenco = Boolean(soElenco.value)
    if (midia.value) seoMidia(midia.value, vozes.value, { elenco })
  })
}
