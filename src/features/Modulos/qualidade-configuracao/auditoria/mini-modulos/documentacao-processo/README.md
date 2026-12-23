# Documentação e Processo

Consulta o catálogo e os fluxos do cliente selecionado no ACTO. Gera PDFs com a documentação disponível das etapas e um mapa legível do processo, incluindo as ações e os destinos retornados pelo ACTO.

| Arquivo | O que é |
| --- | --- |
| `DocumentacaoProcesso.jsx` | Login ACTO, seleção de cliente, filtros, seleção dos serviços e comandos de geração. |
| `documentacaoService.js` | Chamadas autenticadas ao backend para listar serviços e gerar os documentos. |
| `documentacaoPdf.js` | Renderização dos PDFs no navegador, sem dependência de Chromium no servidor. |
| `dados.js` | Opções dos modos de busca; não contém dados de clientes. |
| `server/documentacaoProcesso/rotas.js` | Leitura autenticada do catálogo/fluxos e coleta das configurações necessárias. |
| `estilos.css` | Estilos (prefixo `aud-doc-`). |
| `escuro.css` | Visual do modo escuro (importado em `tema-escuro/escuro.css`). |

As consultas são somente leitura e usam o cliente ativo da sessão protegida do servidor. A geração aceita até cinco serviços por vez e limita fluxos a cem etapas.

A busca por serviço ou fluxo filtra a lista enquanto o usuário digita. Os filtros de categoria e subcategoria são aplicados pelo botão **Filtrar**.

O PDF **Gerar** segue o relatório legado em páginas A4 horizontais: Carta de Serviço, etapas e configurações, diagrama BPMN, alertas/eventos e a disponibilidade do histórico de auditoria. O PDF **Gerar processo** começa com um diagrama vetorial de página ampla, com uma coluna por etapa, raias, início/fim, gateways, desvios condicionais, bloqueios, alertas, legenda e dados do fluxo; depois inclui o anexo de configurações detalhadas por etapa. Ambos abrem em uma nova aba; se pop-ups forem bloqueados, o arquivo é baixado.

Consultas incompletas são identificadas. Valores preenchidos por cidadãos e valores fixos de integração são omitidos, e o histórico de auditoria é indicado como indisponível neste módulo. O modo de Carta de Serviço consulta os dados apenas para os serviços selecionados, evitando uma varredura de chamadas por todo o catálogo. Campos com dados potencialmente pessoais identificados pelo nome são omitidos.
