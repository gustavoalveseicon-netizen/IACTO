# Administração

Aba **Administração** (botão na barra superior, só para administradores). Hoje é **toda visual**: os dados são de exemplo, nenhuma ação chama servidor e os botões não executam nada.

## Onde está cada coisa

| Pasta / arquivo | O que é |
| --- | --- |
| `pages/AdministracaoPage.jsx` | A página: cabeçalho, menu de seções à esquerda e o conteúdo da seção escolhida. |
| `secoes/index.js` | **Registro das seções**: ordem, grupo, ícone e título do menu. Para criar uma seção nova, crie o componente e acrescente uma linha aqui. |
| `secoes/*.jsx` | Uma seção por arquivo: `VisaoGeral`, `Usuarios`, `Grupos`, `Modulos`, `AssistenteIa`, `SkillsIsis`, `Problemas`, `AvisoPrevio`, `ConexaoActo`, `LogsFalhas`, `DocumentacaoApi` (a antiga aba Referência foi extinta: a documentação da API agora fica aqui e o Manual do Usuário foi removido). |
| `components/blocos.jsx` | Peças reutilizáveis: `Painel`, `Selo`, `Indicador`, `Interruptor`, `AvatarAdm`, `Campo`, `AvisoVisual`. |
| `dados/` | Dados de exemplo de cada grupo de seções. |
| `styles/base.css` | Estilos base (`adm-*` e variáveis `--adm-*`); os demais arquivos de `styles/` são de cada grupo de seções. |
| `tema-escuro/` | Visual do modo escuro (`base.css` + um arquivo por grupo de seções; entrada em `escuro.css`). |

## Quem vê

O botão e a aba só aparecem para usuários com `admin: true` em `src/app/autenticacao/usuariosTeste.js` (hoje Gustavo Barreto e Isis Almeida). `podeAbrir(usuario, 'Administração')` (em `acessoAbas.js`) bloqueia o acesso dos demais.

## Referência

O conteúdo vem do painel `/admin` do IACTO original (`iACTO/public/admin.html`) e da seção "Administração" do Manual do Usuário.
