# OS pai e filha

Auditoria de OS pai e filha (visual): confere se a cópia de campo do fluxo levou o valor igual da OS pai para a OS filha. Nada é lido nem gravado no ACTO; rodar a auditoria e baixar o relatório abrem o aviso "Serviço em desenvolvimento".

| Arquivo | O que é |
| --- | --- |
| `OsPaiFilha.jsx` | O mini-módulo: texto, passos, botão "+ Auditar OS pai/filha" e prévia do relatório. |
| `JanelaOsPaiFilha.jsx` | Janela "Auditoria de OS pai e filha": serviços pai (busca, seleção), período e área de resultado. |
| `PreviaRelatorio.jsx` | Prévia ilustrativa ("Exemplo"): KPI acertos x erros, OSs auditadas e campos comparados. |
| `dados.js` | Dados de exemplo fixos. |
| `estilos.css` | Estilos (prefixo `aud-osf-`). |
| `escuro.css` | Visual do modo escuro (importado em `tema-escuro/escuro.css`). |
