# Auditoria do catálogo

Painel "Cartas x Catálogo x Fluxo" (visual). Nada é lido nem gravado no ACTO; auditar, baixar e salvar abrem o aviso "Serviço em desenvolvimento". O indexador e "Só ativos" funcionam só sobre dados de exemplo.

| Arquivo | O que é |
| --- | --- |
| `AuditoriaCatalogo.jsx` | O mini-módulo: botões, itens verificados, barra de progresso ilustrativa e resumo de exemplo. |
| `JanelaCartasCatalogo.jsx` | Janela "Cartas x Catálogo x Fluxo": indexador, "Só ativos", downloads e tabela de exemplo. |
| `JanelaConfigurarStatus.jsx` | Janela "Configurar status": regras de exemplo, "+ Novo status", "Salvar e aplicar". |
| `dados.js` | Dados de exemplo fixos. |
| `estilos.css` | Estilos (prefixo `aud-cat-`). |
| `escuro.css` | Visual do modo escuro (importado em `tema-escuro/escuro.css`). |
