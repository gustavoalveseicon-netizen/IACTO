# Administração

Aba **Administração** (botão na barra superior, só para administradores). As seções são visuais, com exceção do **Aviso prévio de atualização** e dos **Problemas reportados**, que funcionam em memória para testes locais.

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

## Aviso prévio de atualização

Em `server/avisoPrevio/` fica o estado temporário; `src/features/aviso-previo/` contém consulta periódica e aviso global não modal. A seção administrativa exige confirmação da senha do administrador de teste, define contato HTTPS e permite iniciar uma contagem de 10 minutos, estender, pausar, retomar e cancelar. O botão de contato somente abre o link. Fechar o popup mostra a faixa; ocultar a faixa afeta apenas a página atual. Navegar a outra tela pode exibir o popup novamente. O aviso não executa atualizações nem interrompe processos.

Na mesma seção, **Ativar aviso visual no login** e **Encerrar aviso visual no login** controlam manualmente a tela informativa de atualização. Ela pode demorar até 10 segundos para aparecer ou desaparecer e permite continuar ao login: **não bloqueia o acesso**, mesmo com o aviso ativo. Cancelar a contagem também encerra o aviso visual no login; o fim normal da contagem não o encerra. A tela é exibida novamente após uma nova ativação; a escolha de continuar só vale para a tela atual.

Este recurso atende **somente ao mesmo servidor Node local** (`localhost` ou `127.0.0.1`) e é exclusivo de testes: as credenciais de teste constam no código e não constituem autenticação segura. O contato, a autorização e o aviso ficam apenas em memória e desaparecem quando o processo reinicia; não há banco, histórico ou compartilhamento entre réplicas. As abas consultam a cada 10 segundos e podem receber avisos com atraso; não há confirmação de leitura. Na falha de consulta ou troca de instância, o usuário deve confirmar a situação com o responsável. A Vercel bloqueia o recurso explicitamente porque não garante uma instância compartilhada.

## Problemas reportados

A aba lateral `Reportar` captura a tela e permite remover a captura, escolher entre problema ou melhoria, definir prioridade (baixa, média, alta ou urgente), descrever o relato e anexar arquivos. O nome é o da conta de teste escolhida no login. A Administração mostra o tipo e a prioridade dos relatos e permite arquivar com tratativa ou reabrir. Relatos anteriores sem prioridade são identificados como não informada. O texto passa por filtragem de alguns dados sensíveis, mas a filtragem não é garantida e **capturas e anexos não são filtrados**.

O recurso é exclusivo de testes no servidor Node local: os dados ficam apenas na memória do processo, desaparecem ao reiniciar e não são enviados por e-mail. A lista é atualizada a cada 10 segundos. Há limite de 50 relatos e 30 MB totais em memória. A identidade enviada pelo navegador e as contas de teste não constituem autenticação real; qualquer usuário local pode forjá-las. Não use dados sensíveis nem exponha esse serviço em rede. A Vercel bloqueia a rota porque não há estado compartilhado entre instâncias.

O painel específico da Inteligência Organizacional continua usando sua sessão ACTO e suas próprias rotas, independente dos relatos de teste da aba geral.

## Referência

O conteúdo vem do painel `/admin` do IACTO original (`iACTO/public/admin.html`) e da seção "Administração" do Manual do Usuário.
