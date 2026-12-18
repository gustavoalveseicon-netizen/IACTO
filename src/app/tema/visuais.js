export const VISUAL_CLARO_MODERNO = 'claro-moderno';
export const VISUAL_ESCURO_MODERNO = 'escuro-moderno';
export const VISUAL_BASICO = 'basico';
export const VISUAL_ESCURO_CLASSICO = 'escuro-classico';
export const VISUAIS = [VISUAL_CLARO_MODERNO, VISUAL_ESCURO_MODERNO, VISUAL_BASICO, VISUAL_ESCURO_CLASSICO];

export function resolverVisualInicial(visualSalvo) {
  if (VISUAIS.includes(visualSalvo)) return visualSalvo;
  return VISUAL_BASICO;
}
