# Auditoria

O **QA do fluxo** é funcional e abre uma tela específica em [qa-do-fluxo/](qa-do-fluxo/README.md), com todas as ferramentas clássicas e a Ísis QA. O botão do cabeçalho e o cartão levam à mesma rota, com login ACTO e IA obrigatórios.

As **demais ferramentas** continuam réplicas visuais de `iACTO/Auditoria/auditoria.html`: suas ações ACTO abrem **"Serviço em desenvolvimento"**. O acesso visual da Auditoria não substitui a autenticação real da tela QA.

## Onde está cada coisa

| Pasta / arquivo | O que é |
| --- | --- |
| `pages/AuditoriaPage.jsx` | A página: tela de entrada (visual), faixa de apresentação, alerta de credenciais, cartões das ferramentas e o painel da ferramenta escolhida. |
| `components/AvisoDev.jsx` | O aviso "Serviço em desenvolvimento": `ProvedorAvisoDev`, `useAvisoDev().avisar('ação')` e `<BotaoDev acao="…">`. |
| `components/DialogoAud.jsx` | Janela modal usada por todas as janelas da Auditoria. |
| `components/blocos.jsx` | Peças visuais comuns: `Painel`, `Selo`, `Vazio`, `Campo`, `Indicador`. |
| `components/TelaEntrada.jsx` | Tela de entrada (usuário, senha, ambiente); "Entrar" só abre o módulo. |
| `styles/auditoria.css` | Estilos base (`aud-*`, variáveis `--aud-*`). |
| `qa-do-fluxo/` | QA funcional, separado em página, componentes, serviços, estilos, motor original e Ísis. |
| `tema-escuro/` | Visual escuro: `base.css` + `escuro.css`, que importa o `escuro.css` de cada mini-módulo. |
| `mini-modulos/index.js` | **Registro dos mini-módulos** (ordem, ícone, cor). |
| `mini-modulos/<nome>/` | **Um mini-módulo por pasta**, cada uma com componente, `estilos.css`, `escuro.css`, `dados.js` e `README.md`. |

## Mini-módulos

| Pasta | Ferramenta |
| --- | --- |
| `servicos-monitorados/` | Serviços Monitorados (eleger serviço, detalhe, diffs) |
| `qa-fluxo/` | Prévia histórica; o cartão agora abre `qa-do-fluxo/`, não esta prévia. |
| `comparador-integracoes/` | Comparador de integrações entre formulários |
| `copias-campo/` | Auditoria de cópias de campo entre serviços |
| `os-pai-filha/` | Auditoria de OS pai e filha |
| `auditoria-catalogo/` | Auditoria do catálogo (Cartas x Catálogo x Fluxo) |
| `documentacao-processo/` | Documentação e Processo (PDF e BPMN) |
| `configuracao/` | Janela da engrenagem (alertas, horários, credenciais da varredura) |
| `tutorial/` | Janela do Tutorial |

## Como criar um mini-módulo novo

1. Crie a pasta em `mini-modulos/<nome>/` com o componente, `estilos.css`, `escuro.css` e um `README.md`.
2. Acrescente uma linha em `mini-modulos/index.js`.
3. Importe o `escuro.css` dele em `tema-escuro/escuro.css`.
4. Use `<BotaoDev acao="…">` em tudo que ainda não funciona.
