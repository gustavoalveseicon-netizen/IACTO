# Vercel: versão temporária de teste

O arquivo `vercel.json` da raiz direciona `/api/*` à Function `api/index.js`; a pasta `Vercel` contém o adaptador. O frontend continua usando caminhos relativos, sem URL de backend externo, banco de dados ou `IACTO_HOSTNAME`. As integrações ACTO e Copilot continuam exigindo acesso às respectivas APIs.

Publique a raiz `IACTO-REACT` como projeto Vite, com build `npm run build` e saída `dist`. Inclua os novos arquivos no deploy. A execução local via `npm run dev` e `npm start` não muda. Execute `node --test tests/vercel.test.js tests/servidor.test.js` e `npm run build` antes de publicar.

## Limitações obrigatórias

- Sessões ACTO, conexão da Ísis e andamento ficam **na memória da instância**, não em cache compartilhado. A Vercel pode trocar ou encerrar uma instância a qualquer momento, inclusive durante o uso. Login, seleção de cliente, QA, leitura e acompanhamento do progresso podem falhar ou exigir reinício. Não há garantia de continuidade, nem de que duas chamadas atinjam a mesma instância.
- A conexão da Ísis usa cofre somente em memória nesta versão; o token desaparece quando a instância termina e não é restaurado. Não configure um cofre em disco nesta Function.
- No Hobby uma Function pode durar até 300 segundos. Uma auditoria maior pode ser interrompida e não é retomada. O tamanho de requisições e respostas também está sujeito aos limites da plataforma.
- As rotas de filas e execução de Ações em Lote estão bloqueadas, pois a execução em segundo plano e a deduplicação não são confiáveis sem estado compartilhado. Consultas de serviços e OS continuam disponíveis, sujeitas à sessão.
- Rotinas, alertas, relatos e anexos estão bloqueados com aviso HTTP 503; não são salvos nem executados. Não simula salvamento. Para esses recursos é necessário redesenho com armazenamento e processamento persistentes.
- Na Implantação IA não há navegador para gerar imagem ou PDF do fluxo (use `.bpmn`), e a conexão da Ísis e as skills editadas são temporárias.
- A Biblioteca da Ísis fica só em memória: documentos, correções e aprendizados se perdem com a instância. Envios acima de cerca de 4,5 MB são recusados pela plataforma.
- Aviso prévio de atualização também está bloqueado: a implementação local usa memória de uma única instância e login de teste, inadequados para um aviso global real na Vercel.
- Esta configuração não garante que o projeto completo funcione na Vercel. Teste o deploy real e o acesso de rede às APIs com suas credenciais; testes locais simulados não comprovam login corporativo. A aplicação de teste não foi preparada para exposição pública irrestrita.

Fontes: [Functions](https://vercel.com/docs/functions), [limites](https://vercel.com/docs/functions/limitations) e [cron no Hobby](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing).
