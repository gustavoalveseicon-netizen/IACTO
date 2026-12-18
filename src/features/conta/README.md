# Configuração da conta

Página aberta ao clicar no **nome** na barra superior. Mostra as informações da conta (nome, usuário, e-mail, perfil), o que está liberado no menu, **Defina seu visual**, a sessão (Sair) e um aviso de que o login passará a ser feito pela **conta Microsoft** (por isso não existe troca de senha).

## Defina seu visual

- **Claro moderno** e **Escuro moderno**: fundos com linhas conectadas entre cabeçalho, menu e conteúdo, com detalhes dourados.
- **Básico**: layout original claro, com fundos simples, logo e cartão de ajuda no menu lateral e cabeçalho somente sobre o conteúdo.
- **Escuro clássico**: o mesmo layout original com paleta escura, fundos simples e cartão de ajuda adaptado, sem as linhas e detalhes dourados dos modernos.

A seleção é aplicada imediatamente e salva no `localStorage` em `iacto.visual`. A preferência é deste navegador, compartilhada entre as contas; não é sincronizada entre dispositivos. **Sem escolha explícita válida, todas as contas começam no Básico**, inclusive Douglas. A preferência antiga `iacto.tema` não define mais o visual inicial. Uma seleção já salva em `iacto.visual` é preservada. O botão de tema no cabeçalho alterna os dois visuais modernos; no Básico e no Escuro clássico a troca é feita nesta configuração. Se o navegador bloquear a gravação, a página informa que a escolha vale apenas nesta sessão.

Estado em `src/app/tema/TemaProvider.jsx`, regras iniciais em `src/app/tema/visuais.js` e estilos originais isolados em `src/app/tema/estilos/basico.css`.

| Arquivo | O que é |
| --- | --- |
| `pages/ContaPage.jsx` | A página. Recebe o usuário logado e a função de sair. |
| `styles/conta.css` | Visual da página (claro). |
| `tema-escuro/escuro.css` | Visual no modo escuro (importado por `src/app/tema/estilos/tema-escuro.css`). |

Os dados vêm do usuário de `src/app/autenticacao/usuariosTeste.js`; quando o login Microsoft chegar, basta o `usuario` continuar com o mesmo formato (`nome`, `usuario`, `email`, `admin`, `abas`).
