# Documentação e Processo

Réplica visual da janela "Documentação e Processo": escolher serviços (ou fluxos) e gerar o PDF da documentação ou o mapa do fluxo em BPMN. Os filtros, a busca e a seleção funcionam só sobre dados de exemplo; "Gerar" e "Gerar Processo" abrem o aviso "Serviço em desenvolvimento".

| Arquivo | O que é |
| --- | --- |
| `DocumentacaoProcesso.jsx` | O mini-módulo: "Buscar por", filtros, lista com seleção, seleção atual e botões de gerar. |
| `dados.js` | Dados de exemplo fixos (categorias, serviços, fluxos). |
| `estilos.css` | Estilos (prefixo `aud-doc-`). |
| `escuro.css` | Visual do modo escuro (importado em `tema-escuro/escuro.css`). |
