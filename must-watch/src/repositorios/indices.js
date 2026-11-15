/*
 * Repositório — índices e resumos de leitura: cobertura, saúde dos documentos, destaques, em alta, obras dubladas, saindo do streaming, redublagens, créditos da ficha, personagens e a matriz de planos.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/indices.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  gerarIndicesDeLeituraFirebase as gerarIndicesDeLeitura,
  carregarDemandaDublagemFirebase as carregarDemandaDublagem,
  carregarIndiceAmostrasVozFirebase as carregarIndiceAmostrasVoz,
  montarIndiceAmostrasVozFirebase as montarIndiceAmostrasVoz,
  carregarVinculosWikiFirebase as carregarVinculosWiki,
  carregarVersoesPendentesFirebase as carregarVersoesPendentes,
  carregarVozesDasObrasFirebase as carregarVozesDasObras,
  carregarObrasDubladasFirebase as carregarObrasDubladas,
  carregarSaindoDoStreamingFirebase as carregarSaindoDoStreaming,
  esquecerSaindoDoStreaming,
  atualizarCreditosFichaFirebase as atualizarCreditosFicha,
  carregarCreditosFichaFirebase as carregarCreditosFicha,
  buscarPersonagensFirebase as buscarPersonagens,
  carregarRedublagensFirebase as carregarRedublagens,
  carregarSaudeFirebase as carregarSaude,
  carregarCoberturaFirebase as carregarCobertura,
  carregarDestaquesDublagemFirebase as carregarDestaquesDublagem,
  carregarAtoresEmAltaFirebase as carregarAtoresEmAlta,
  carregarPlanosFirebase as carregarPlanos,
  salvarPlanosFirebase as salvarPlanos,
  lerDestaquesDublagem,
  lerAtoresEmAlta,
  lerPlanosDoAparelho,
} from '@/services/firebase/indices.js'
