/*
 * "Importar de todas as fontes" no título (composables/useImportacaoAutomatica.js → importarDeTodasAsFontes):
 * a resposta do servidor (functions/loteManual.js com a chave) vira o aviso. Testes: tests/importar-todas-as-fontes.test.mjs
 */
export function resumoDeTodasAsFontes(r) {
  if (r?.adiada) return 'O DubLanet não respondeu agora: tente de novo em alguns minutos'
  if (r?.parou && !r?.feita) return `O DubLanet ficou para depois: ${r.parou}`
  const f = r?.feita
  if (!f) return 'Nada para importar do DubLanet'
  if (f.status !== 'completado') return 'O DubLanet não tinha nada novo e seguro para este título (o que for dúvida fica no Importar dublagem)'
  const versoes = (f.versoes || []).filter((v) => v.status === 'completado').length
  const partes = [
    f.vozes ? `${f.vozes} ${f.vozes === 1 ? 'voz' : 'vozes'}${versoes > 1 ? ` em ${versoes} versões` : ''}` : null,
    f.adicionais ? `${f.adicionais} ${f.adicionais === 1 ? 'voz adicional' : 'vozes adicionais'}` : null,
  ].filter(Boolean)
  return `DubLanet: ${partes.join(' e ') || 'completado'} ✓${r.parou ? ` (o resto amanhã: ${r.parou})` : ''}`
}
