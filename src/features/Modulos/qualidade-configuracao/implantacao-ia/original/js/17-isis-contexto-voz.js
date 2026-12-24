// Implantação IA · isis-contexto-voz
// Contexto da tela e das chamadas, voz, compactação da conversa e formulários de referência.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── Contexto de rede: chamadas ao ACTO enviadas junto do pedido ───────
    // O JSON que vai e volta do ACTO é o que dá contexto real à Ísis. Só que
    // ele carrega CREDENCIAIS (bearer, senha no login), então nada é guardado
    // cru: a redação abaixo roda no NAVEGADOR e é o único formato que sai
    // daqui. Ver skill siga-segredos.
    const COP_REDE_MAX = 12;        // últimas chamadas mantidas
    const SEG_CHAVE = /(senha|password|passwd|token|bearer|authoriz|api[-_ ]?key|secret|cookie|sess(ao|ion)|credential|refresh|assinatura|signature)/i;
    const SEG_MARCA = '«removido»';

    // JWT e afins vazam mesmo sem chave com nome óbvio (ex.: {"t":"eyJhbGci..."}).
    function copPareceSegredo(s) {
      const v = String(s || '');
      return /^ey[A-Za-z0-9_-]{10,}\./.test(v)                 // JWT
        || /^(gh[pousr]|github_pat)_[A-Za-z0-9_]{20,}/.test(v) // token do GitHub
        || /^[A-Fa-f0-9]{40,}$/.test(v);                       // hash/chave longa em hex
    }

    // Oculta dados sensíveis do contexto.
    function copRedigir(valor, prof) {
      if (prof > 6 || valor == null) return valor;
      if (Array.isArray(valor)) return valor.map(v => copRedigir(v, prof + 1));
      if (typeof valor === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(valor)) {
          out[k] = SEG_CHAVE.test(k) ? SEG_MARCA : copRedigir(v, prof + 1);
        }
        return out;
      }
      if (typeof valor === 'string' && copPareceSegredo(valor)) return SEG_MARCA;
      return valor;
    }

    // Corpo INTEIRO, sem corte: JSON cortado no meio é JSON inválido — o modelo
    // não consegue lê-lo e ainda toma o pedaço por completo. Quem limita o
    // tamanho é o orçamento em `copContextoRede`, descartando chamadas inteiras.
    function copCorpoSeguro(texto) {
      const bruto = String(texto || '').trim();
      if (!bruto) return '';
      try {
        return JSON.stringify(copRedigir(JSON.parse(bruto), 0));
      } catch (_) {
        // Não é JSON (form-urlencoded, texto solto): sem estrutura para
        // percorrer, some com o valor de qualquer par que pareça segredo.
        return bruto
          .replace(/([^=&\s]*(senha|password|token|authoriz|secret)[^=&\s]*)=[^&\s]*/gi, `$1=${SEG_MARCA}`);
      }
    }

    // Remove parâmetros sensíveis da URL.
    function copUrlSegura(url) {
      try {
        const u = new URL(url, location.origin);
        u.searchParams.forEach((v, k) => {
          if (SEG_CHAVE.test(k) || copPareceSegredo(v)) u.searchParams.set(k, SEG_MARCA);
        });
        return u.pathname + (u.search || '');
      } catch (_) { return String(url || '').split('?')[0]; }
    }

    // Anel das últimas chamadas. Guardar só o redigido (e não o cru com um
    // filtro na hora de enviar) impede que um caminho novo passe a mandar o
    // conteúdo original sem ninguém notar.
    const copRede = [];
    let copRedeSeq = 0;

    // Registra chamadas ao ACTO para o contexto.
    function copRegistrarChamada(url, opts, status, corpoResposta) {
      try {
        copRede.push({
          id: ++copRedeSeq,
          metodo: (opts && opts.method) || 'GET',
          url: copUrlSegura(url),
          status,
          pedido: copCorpoSeguro(opts && opts.body),
          resposta: copCorpoSeguro(corpoResposta),
          em: Date.now(),
        });
        while (copRede.length > COP_REDE_MAX) copRede.shift();
      } catch (_) { /* contexto é conforto, nunca quebra a chamada real */ }
    }

    const COP_TELAS = {
      screenLogin: 'Login',
      screenService: 'Lista de serviços/fluxos',
      screenFormPicker: 'Escolha do formulário da etapa',
      screenEditor: 'Editor de formulário',
    };

    // Onde o usuário está AGORA. É barato e cabe sempre — diferente do JSON das
    // chamadas, que é grande e vai por demanda (ver `detalhe_da_chamada`).
    // Primeiro nome de quem está logado, para a Ísis chamar a pessoa pelo
    // nome em vez de "você" o tempo todo. O usuário loga com algo como
    // "renato.silva" (ver placeholder de #loginUser) — pega só a primeira
    // parte (antes de ponto/espaço) e capitaliza.
    function copPrimeiroNome() {
      const bruto = String(loggedUser || sessionStorage.getItem('acto_user') || '').trim();
      if (!bruto) return '';
      const primeiro = bruto.split(/[.\s@]+/)[0] || '';
      return primeiro ? primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase() : '';
    }
    // Descreve a tela atual para a IA.
    function copContextoTela() {
      const idTela = Object.keys(COP_TELAS)
        .find(k => { const el = $(k); return el && el.style.display !== 'none'; });
      const cliente = (typeof getAllClients === 'function' ? getAllClients() : paramClientes)[activeClientIdx] || {};
      const nome = copPrimeiroNome();
      const linhas = [
        'Ambiente ACTO: ' + ((ACTO_ENVS[activeEnvKey] || {}).label || activeEnvKey),
        'Pessoa logada: ' + (nome || '—'),
        'Cliente: ' + (cliente.chave ? `${cliente.chave} (cód. ${cliente.valor})` : '—'),
        'Tela aberta: ' + (COP_TELAS[idTela] || '—'),
      ];
      if (selFluxo) {
        linhas.push(`Serviço/fluxo selecionado: ${selFluxo.nome || '—'} `
          + `(codFluxo ${selFluxo.codFluxo || selFluxo.codigo || '?'})`);
      }
      if (selEtapa) linhas.push(`Etapa selecionada: ${selEtapa.nome || '—'}`);
      if (iaEditor.ativo) {
        linhas.push(`Formulário do rascunho aberto no editor embutido: ${iaEditor.ativo.nome || '—'} `
          + `(etapa ${iaEditor.ativo.etapa || '—'}, ${campos.length} campo(s); ainda não existe no ACTO)`);
      } else if (formRaw) {
        linhas.push(`Formulário aberto: ${formRaw.nome || '—'} `
          + `(codFormulario ${formRaw.codFormulario || '?'}, ${campos.length} campo(s))`);
      }
      // Sem esta lista a IA só sabia o NOME da tela, nunca o que tinha nela —
      // e "clicar_elemento"/"preencher_campo" viravam chute de texto. Isto é o
      // que o usuário pediu: uma cópia (resumida) do que está na tela para ela
      // enxergar de verdade os botões/campos, sobretudo dentro de um modal.
      const acionaveis = copListarAcionaveis();
      if (acionaveis.length) {
        const modalAtivo = copContainerAtivo();
        linhas.push((modalAtivo
          ? 'Elementos clicáveis/preenchíveis DENTRO do modal/painel aberto agora'
          : 'Elementos clicáveis/preenchíveis visíveis nesta tela')
          + ' — use o texto ENTRE ASPAS como "alvo" em clicar_elemento/preencher_campo:');
        linhas.push(...acionaveis);
      }
      // Cópia do HTML de verdade (resumido/redigido) do modal aberto ou da
      // tela de fundo — some da lista acima quando o pedido é confuso, mas
      // este bloco mostra a estrutura real, então serve de reforço/desempate.
      const htmlResumido = copHtmlResumido();
      if (htmlResumido) {
        linhas.push('HTML resumido (segredos removidos) de '
          + (copContainerAtivo() ? 'quem está aberto agora' : 'esta tela') + ':');
        linhas.push(htmlResumido);
      }
      return '\nTELA ATUAL\n' + linhas.join('\n') + '\n';
    }

    // Catálogo compacto do que dá para clicar/preencher AGORA. Prioriza o
    // modal/painel aberto (é o que o usuário está olhando e mexendo) — quando
    // não há nenhum aberto, lista a tela de fundo inteira. Um teto de linhas
    // evita que uma tela cheia de campos vire um prompt gigante por engano.
    // O teto NÃO filtra por estar dentro da parte rolada e visível na janela
    // agora — só por estar no DOM e não ter `display:none`/`visibility:hidden`
    // em algum ancestral. Ou seja: um botão "Salvar" no rodapé de um modal
    // longo, que só aparece rolando, ENTRA na lista do mesmo jeito (scroll não
    // é filtro aqui). O teto por quantidade é o que existia antes e cortava
    // justamente esse tipo de elemento em modal/tela com muito campo — por
    // isso o valor subiu bastante em vez de continuar em 60.
    const COP_ACIONAVEIS_MAX = 200;
    const COP_ACIONAVEL_TEXTO_MAX = 60;
    // Lista botões e campos visíveis.
    function copListarAcionaveis() {
      const modalAtivo = copContainerAtivo();
      const raiz = modalAtivo || document;
      const els = Array.from(raiz.querySelectorAll(
        'button, a, input, textarea, select, [role="button"]'))
        .filter(el => !el.disabled && copVisivel(el));
      const linhas = [];
      for (const el of els) {
        if (linhas.length >= COP_ACIONAVEIS_MAX) {
          linhas.push(`… (${els.length - COP_ACIONAVEIS_MAX} a mais, cortados aqui — descreva melhor o alvo ou a tela se não achar o que precisa)`);
          break;
        }
        const tag = el.tagName.toLowerCase();
        // NUNCA o valor digitado em campo de senha/segredo vai para o prompt —
        // isto vira contexto para um provedor de IA EXTERNO, e `#envAuthPass`
        // (senha do login ACTO) fica dentro de um modal, exatamente onde esta
        // lista prioriza olhar. `SEG_CHAVE` é o mesmo filtro que já redige o
        // contexto de rede (ver `copRedigir`) — reaproveitado aqui de propósito.
        const tipo = String(el.type || '').toLowerCase();
        const ehSegredo = tipo === 'password' || SEG_CHAVE.test(el.id || '') || SEG_CHAVE.test(el.name || '');
        const texto = String(
          (ehSegredo ? '' : el.value) || el.textContent || el.getAttribute('aria-label')
          || el.getAttribute('title') || el.placeholder || (ehSegredo ? '(campo protegido)' : '')
        ).trim().replace(/\s+/g, ' ').slice(0, COP_ACIONAVEL_TEXTO_MAX);
        if (!texto) continue; // ícone sem rótulo: só dá para citar por #id, que não temos como sugerir aqui
        linhas.push(`- [${tag}]${el.id ? ' #' + el.id : ''} "${texto}"${ehSegredo ? ' — senha/segredo, NUNCA peça nem repita o valor' : ''}`);
      }
      return linhas;
    }

    // Cópia enxuta do HTML do modal aberto (ou da tela de fundo, sem modal) —
    // pedido do usuário depois que a lista resumida (`copListarAcionaveis`)
    // ainda deixava a IA "chutando" texto de botão em telas mais complexas.
    // Aqui ela vê a estrutura de verdade (tag, id, name, type, texto), não só
    // uma linha por elemento. Redige o que não pode vazar para um provedor de
    // IA EXTERNO: remove `<script>`/`<style>`/`<svg>`/comentário inteiros,
    // apaga `value` de campo tipo password/hidden ou cujo id/name bate com
    // `SEG_CHAVE` (mesmo filtro do resto do arquivo), some com `href` que
    // pareça carregar token/sessão, e mantém só os atributos realmente úteis
    // pra IA localizar o alvo (nada de `onclick`, `style` inline etc.).
    const COP_HTML_MAX = 600000;
    const COP_HTML_ATTR_OK = new Set([
      'id', 'class', 'name', 'type', 'role', 'placeholder', 'aria-label',
      'title', 'href', 'disabled', 'checked', 'selected', 'value', 'maxlength',
    ]);
    // HTML resumido da área ativa.
    function copHtmlResumido() {
      const modalAtivo = copContainerAtivo();
      let raiz = modalAtivo;
      if (!raiz) {
        const idTela = Object.keys(COP_TELAS)
          .find(k => { const el = $(k); return el && el.style.display !== 'none'; });
        raiz = idTela ? $(idTela) : null;
      }
      if (!raiz) return '';
      const clone = raiz.cloneNode(true);
      clone.querySelectorAll('script, style, svg, noscript, link').forEach(n => n.remove());
      // O canvas e a paleta repetem a lista de campos e de botões já enviada, e eram a maior parte do prompt.
      clone.querySelectorAll('#formCanvas, #ctrlTypes').forEach(n => { n.textContent = '(omitido: ver campos e elementos acima)'; });
      const it = document.createNodeIterator(clone, NodeFilter.SHOW_COMMENT);
      const comentarios = [];
      for (let n = it.nextNode(); n; n = it.nextNode()) comentarios.push(n);
      comentarios.forEach(n => n.remove());
      // Achado do QA de segurança: só filtrar por nome de campo (id/name)
      // deixa passar `value` de segredo com nome genérico, e não cobria o
      // TEXTO visível dos nós (célula de tabela, label preenchido) — que pode
      // ser CPF/e-mail/telefone/hash de cliente real. `copPareceSegredo`
      // (JWT/token/hash longo) e um regex de CPF/e-mail cobrem os dois.
      const RE_PII = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b|\b[\w.+-]+@[\w-]+\.[\w.-]+\b/;
      clone.querySelectorAll('*').forEach(el => {
        const tipo = String(el.getAttribute('type') || '').toLowerCase();
        const valorAttr = el.getAttribute('value') || '';
        const ehSegredo = tipo === 'password' || tipo === 'hidden'
          || SEG_CHAVE.test(el.id || '') || SEG_CHAVE.test(el.getAttribute('name') || '')
          || copPareceSegredo(valorAttr) || RE_PII.test(valorAttr);
        if (ehSegredo) el.removeAttribute('value');
        const href = el.getAttribute('href');
        if (href && (SEG_CHAVE.test(href) || copPareceSegredo(href))) el.removeAttribute('href');
        Array.from(el.attributes).forEach(attr => {
          if (!COP_HTML_ATTR_OK.has(attr.name)) el.removeAttribute(attr.name);
        });
      });
      // Texto visível (célula de tabela, label já preenchido) também pode
      // carregar CPF/e-mail/token de cliente real — percorre os nós de texto
      // do clone e troca pela marca quando bate no mesmo filtro usado acima.
      const itTexto = document.createNodeIterator(clone, NodeFilter.SHOW_TEXT);
      const nosTexto = [];
      for (let n = itTexto.nextNode(); n; n = itTexto.nextNode()) nosTexto.push(n);
      nosTexto.forEach(n => {
        const v = n.nodeValue;
        if (!v) return;
        if (copPareceSegredo(v.trim())) { n.nodeValue = SEG_MARCA; return; }
        if (RE_PII.test(v)) n.nodeValue = v.replace(new RegExp(RE_PII, 'g'), SEG_MARCA);
      });
      let html = (clone.outerHTML || '').replace(/\s+/g, ' ').trim();
      if (html.length > COP_HTML_MAX) {
        html = html.slice(0, COP_HTML_MAX) + ` …(cortado em ${COP_HTML_MAX} car., use "alvo" mais específico se precisar de algo depois daqui)`;
      }
      return html;
    }

    // ÍNDICE das chamadas, não o conteúdo: mandar o JSON inteiro de 12 chamadas
    // estourava o contexto do modelo. Aqui ela vê o que existe e PEDE o que
    // precisa, uma de cada vez, pela consulta `detalhe_da_chamada`.
    function copContextoRede() {
      if (!copRede.length) return '';
      const linhas = copRede.map(c =>
        `#${c.id} ${c.metodo} ${c.url} → ${c.status}`
        + (c.pedido ? ` · pedido ${c.pedido.length} car.` : '')
        + (c.resposta ? ` · resposta ${c.resposta.length} car.` : ''));
      return `\n\u00daLTIMAS CHAMADAS AO ACTO nesta tela (mais recente por \u00faltimo). Abaixo vai s\u00f3 o \u00cdNDICE: `
        + `m\u00e9todo, endere\u00e7o, status e o tamanho dos corpos. Para LER o JSON enviado ou recebido de `
        + `qualquer uma, devolva {"consulta":"detalhe_da_chamada","chamada":<n\u00famero depois do #>} e eu `
        + `te mando o conte\u00fado. Pe\u00e7a s\u00f3 as que precisar. Credenciais foram REMOVIDAS: onde aparece `
        + `"${SEG_MARCA}" havia um segredo \u2014 n\u00e3o pe\u00e7a nem tente reconstruir esse valor.\n`
        + linhas.join('\n') + '\n';
    }

    // Prepara o pedido do modo copiar e colar.
    async function copEnviarManual() {
      const ta = $('copTextoM');
      const texto = ta.value.trim();
      if (!texto) { copErro('Escreva o que você quer pedir ao Copilot.'); return; }
      // Quem digita aqui com um rascunho na tela está ajustando o que existe;
      // com o formulário do rascunho aberto no editor embutido, o pedido é sobre ele.
      if (iaEditor.ativo) cop.destino = 'form';
      else if (cop.destino !== 'form') cop.destino = iaPlano ? 'p2' : 'p1';
      await copPrepararManual(copMontarPedido(cop.destino === 'p2' ? iaMontarPromptAjuste(texto) : texto), texto);
      ta.value = '';
      // O `window.open` sai da MESMA pilha do clique (só houve `await` de
      // clipboard, que não perde o gesto no Chrome). Fora dela seria bloqueado.
      copAbrirChat();
    }

    // Prepara e copia um pedido já montado (vindo do modal ou do campo do
    // painel). Devolve se a CÓPIA deu certo: quem chama escreve uma frase na
    // tela, e "Pedido copiado" ao lado de "não consegui copiar" seria a tela se
    // contradizendo na mesma rodada.
    async function copPrepararManual(pedido, rotulo) {
      copBolha('Você', rotulo || pedido.slice(0, 500), 'cop-msg-user');
      copMostrarPedido(pedido);
      const ok = await copParaAreaTransferencia(pedido);
      if (ok) cop.baseCopiada = true;
      copNota(ok
        ? 'Pedido copiado. Cole no chat do Copilot (Ctrl+V), copie a resposta dele e cole aqui embaixo — eu aplico sozinho.'
        : 'Não consegui copiar sozinho. Abra “Ver o texto exato” aqui embaixo, copie o conteúdo e cole no chat do Copilot.');
      $('copCola').focus();
      return ok;
    }

    // Colou a resposta: interpreta sozinha. O `setTimeout` espera o navegador
    // escrever o texto no campo — no evento `paste` o valor ainda é o antigo.
    function copColou() {
      setTimeout(() => copInterpretarColado(true), 0);
    }

    // Interpreta a resposta colada.
    async function copInterpretarColado(automatico) {
      const ta = $('copCola');
      const bruto = ta.value.trim();
      if (!bruto) {
        if (!automatico) copErro('Cole a resposta do Copilot na caixa acima primeiro.');
        return;
      }
      // Reentrada: o caminho do fluxo tem `await` (inclusive uma ida ao ACTO
      // por `carregarServicosLivres`), e a caixa só é limpa DEPOIS. Sem esta
      // trava, clicar "Interpretar" durante a espera reprocessaria o mesmo
      // texto e faria a segunda chamada ao ACTO à toa. É o `cop.ocupado` que o
      // modo automático já usa, aqui aplicado ao colar.
      if (cop.interpretando) {
        if (!automatico) copErro('Ainda estou interpretando a resposta anterior — espere terminar.');
        return;
      }
      cop.interpretando = true;
      try {
        // Mesmo despacho do modo automático (por FORMATO da resposta). Antes
        // havia aqui uma cópia com gate por `cop.destino`: um plano de fluxo
        // colado com o editor aberto morria como "campos inválidos", e nenhuma
        // tela abria. Sem `ta.value = ''` quando falha, de propósito — apagar
        // a resposta obrigaria o usuário a copiar tudo de novo no chat.
        const antesPlano = iaPlano;
        const antesCampos = campos.length;
        await copInterpretar(bruto, false, {});
        if (iaPlano !== antesPlano || campos.length !== antesCampos) ta.value = '';
      } finally { cop.interpretando = false; }
    }

    // Ponto de entrada vindo do modal: manda o pedido montado e passa a
    // conversar. `destino` diz para onde a resposta vai ('p1' cria o plano,
    // 'p2' substitui o rascunho aberto). Devolve o que REALMENTE aconteceu —
    // 'manual', 'enviado' ou 'pendente' —, porque quem chama escreve uma frase
    // na tela e ela precisa ser verdadeira em todos os ramos.
    async function copIniciar(prompt, destino, rotulo) {
      cop.destino = destino || 'p1';
      const visivel = rotulo || (destino === 'p2' ? 'Ajuste no rascunho' : 'Pedido de criação do fluxo');
      // `copAbrir` já consulta o status; esperar a MESMA promessa evita uma
      // segunda ida ao servidor e a corrida entre as duas respostas.
      await copAbrir();
      if (cop.modo !== 'auto') {
        // Distingue "copiei" de "não consegui copiar": quem chama escreve uma
        // frase de status, e prometer "Pedido copiado" enquanto o painel diz o
        // contrário seria a tela se contradizendo na mesma rodada.
        const ok = await copPrepararManual(copMontarPedido(prompt), visivel);
        return ok ? 'manual' : 'manual-sem-copia';
      }
      // /ia não tem logon que destrave um pedido pendente: sem IA configurada, recusa.
      if (!cop.conectado && SIGA_MODULO === 'ia') {
        copErro(copMsgDesconectada());
        return 'recusado';
      }
      if (!cop.conectado) {
        copNota('Conecte sua conta do GitHub da Eicon aqui ao lado — assim que autorizar, eu envio o pedido.');
        // O pedido fica guardado e sai sozinho depois do logon: sem isso o
        // usuário conectaria e teria de refazer o passo 1 inteiro só para
        // reconstruir o mesmo texto.
        cop.pendente = { texto: prompt, rotulo: visivel, destino: cop.destino };
        return 'pendente';
      }
      // `copMandar` é async: testar o retorno dele aqui avaliaria uma Promise,
      // sempre verdadeira. A mesma guarda, feita antes, é confiável porque
      // `cop.ocupado` é ligado de forma síncrona no começo do envio — e sem ela
      // quem chama escreveria "Pedido enviado" para um pedido recusado.
      if (cop.ocupado) {
        copErro('Espere a resposta anterior terminar.');
        return 'recusado';
      }
      copMandar(prompt, visivel);
      return 'enviado';
    }

    // Botão ✨ Copilot da topbar. Dentro do editor de formulário o painel passa
    // a trabalhar sobre os CAMPOS abertos (destino 'form') e já entrega o prompt
    // base — o chat não tem "system", então sem ele o Copilot responde em prosa
    // e nada é aplicado. Fora do editor, segue sendo o assistente de fluxo.
    async function copAbrirAssistente() {
      // Vale nos DOIS modos: o automático também sabe aplicar array de campos
      // (ver o ramo 'form' em copInterpretar). Enquanto esta linha exigia
      // `cop.modo !== 'auto'`, abrir o assistente dentro do editor no modo
      // automático caía em p1/p2 e nenhum campo era criado.
      const noEditor = $('screenEditor').style.display !== 'none';
      const destinoNovo = noEditor ? 'form' : (iaPlano ? 'p2' : 'p1');
      if (cop.destino !== destinoNovo) {
        // Contexto trocou: o prompt base antigo descreve outro formulário (ou
        // outro assunto). Reaproveitá-lo mandaria o Copilot editar o que não
        // está mais na tela.
        cop.destino = destinoNovo;
        cop.baseCopiada = false;
        copLimparMsgs();
      }
      // Sem condição de destino aqui: o painel abre sozinho ainda na tela de
      // serviços (destino 'p1'), e quando o usuário entra no editor
      // `copSistemaDoDestino` já monta o prompt de formulário — que só embute o
      // exemplo do formulário padrão se `iaBase` estiver carregada. Amarrado a
      // `destinoNovo === 'form'`, o exemplo nunca ia no caminho mais comum.
      // É idempotente (`iaBase.carregado` corta na entrada).
      iaCarregarBase();
      copPintarDestino();
      await copAbrir();
      if (noEditor && cop.modo !== 'auto' && !cop.baseCopiada) {
        const ok = await copCopiarBase();
        copNota(ok
          ? 'Abra o chat ao lado (↗), cole o prompt base e depois descreva o formulário aqui embaixo.'
          : 'Abra o chat ao lado (↗) e cole lá o prompt base que está em “Ver o texto exato”, aqui embaixo.');
      }
    }

    // Envio pelo campo de texto do painel.
    // ── Voz: ditado, palavra de ativação e fala de retorno ────────────────
    // Reconhecimento e síntese são os do NAVEGADOR (Web Speech API): não custa
    // token, não sobe áudio para o nosso servidor e não pede credencial nova.
    // Só existe em Chrome/Edge — daí a checagem antes de mostrar os botões.
    const CopRec = window.SpeechRecognition || window.webkitSpeechRecognition;

    // Pausa tolerada antes de dar o ditado por encerrado. O padrão do
    // navegador (`continuous:false`) corta no primeiro respiro, o que atrapalha
    // pedido longo — aqui a contagem é nossa e só zera quando você volta a falar.
    // Pausa tolerada DENTRO do ditado, depois que você começou a falar o pedido.
    const COP_MIC_SILENCIO_MS = 4000;
    // Espera bem maior enquanto o pedido ainda não começou: quem diz "Ísis..."
    // e só depois pensa no que pedir não pode ser cortado no meio da pausa.
    const COP_MIC_ESPERA_INICIO_MS = 10000;

    // O reconhecedor erra o nome próprio de várias formas previsíveis; aceitar
    // só "isis" faria a ativação falhar na maioria das tentativas.
    const COP_ACORDA = ['isis', 'ísis', 'íris', 'iris', 'isys', 'izis', 'ísis,', 'hey isis', 'ei isis'];

    const COP_FRASES_FIM = ['Vualá.'];
    const escolher = arr => arr[Math.floor(Math.random() * arr.length)];

    // Bipe curto de confirmação de envio — Web Audio puro, sem arquivo de
    // áudio, sem custo, sem chamada de rede. Substitui a antiga fala
    // ("Já estou nisso" etc.): quem já ouve a Ísis falar demais nas outras
    // respostas não precisa TAMBÉM ouvir uma frase só para dizer "recebi".
    function copBip() {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
        osc.onended = () => ctx.close();
      } catch (_) { /* bipe é conforto, nunca bloqueia o envio */ }
    }

    // Tira o nome do começo da fala. A transcrição da sessão contém tudo desde
    // a ativação, então sem isto o pedido chegaria ao modelo começando com "Isis".
    function copTirarGatilho(s) {
      const t = String(s || '');
      const baixo = t.toLowerCase();
      for (const p of COP_ACORDA) {
        const i = baixo.indexOf(p);
        if (i >= 0) return t.slice(i + p.length).replace(/^[\s,.:;!?]+/, '');
      }
      return t;
    }

    const copVoz = {
      rec: null,
      // 'off' = desligado · 'esperando' = escutando a palavra de ativação ·
      // 'ouvindo' = capturando o comando
      modo: 'off',
      continua: false,      // true = modo "Isis": volta a escutar o nome após cada pedido
      // O pedido em curso veio do microfone. Precisa ser um sinal próprio: ao
      // despachar, `modo` já voltou para 'off', então testá-lo na hora da
      // resposta dizia "não foi por voz" mesmo tendo sido — e a Ísis respondia
      // só por escrito a quem tinha falado com ela.
      porVoz: false,
      pararPedido: false,   // stop() veio de nós (silêncio/usuário), não do navegador
      timer: null,
      voz: null,
    };

    // Voz fixa: Thalita (neural do Edge). O ranking abaixo só existe para
    // quando ela não está disponível — noutro navegador ou antes de as vozes
    // online carregarem — e nunca para dar escolha ao usuário.
    const COP_VOZ_PREFERIDA = 'thalita';
    const COP_VOZ_VELOCIDADE = 1.2;
    // Tom bem abaixo do padrão: grave soa mais quente e próximo. Abaixo de ~0.8
    // a voz neural começa a "engrolar" e o efeito se perde.
    const COP_VOZ_TOM = 0.84;

    // Escolhe a voz em português.
    function copEscolherVoz() {
      if (!window.speechSynthesis) return null;
      const vozes = window.speechSynthesis.getVoices()
        .filter(v => /^pt(-|_)?BR/i.test(v.lang) || /portug/i.test(v.name));
      if (!vozes.length) return null;
      const FEMININAS = ['francisca', 'brenda', 'leila', 'yara', 'giovanna',
        'camila', 'fernanda', 'luciana', 'joana', 'maria', 'letícia', 'leticia', 'elza'];
      const nota = v => {
        const n = (v.name || '').toLowerCase();
        let p = 0;
        if (n.includes(COP_VOZ_PREFERIDA)) p += 100;   // Thalita ganha de qualquer outra
        if (n.includes('natural')) p += 30;            // neural da Microsoft
        else if (n.includes('online')) p += 22;
        else if (n.includes('google')) p += 12;
        if (v.localService === false) p += 6;
        if (FEMININAS.some(f => n.includes(f))) p += 8;
        if (/female|mulher/.test(n)) p += 4;
        return p;
      };
      return vozes.slice().sort((a, b) => nota(b) - nota(a))[0] || null;
    }

    if (window.speechSynthesis) {
      copVoz.voz = copEscolherVoz();
      // `getVoices()` costuma vir vazia no primeiro acesso, e as neurais do
      // Edge chegam alguns instantes depois das locais — sem reavaliar aqui, a
      // escolha ficaria congelada numa voz local.
      window.speechSynthesis.onvoiceschanged = () => { copVoz.voz = copEscolherVoz(); };
    }

    // `cancel()` antes de falar porque, num segundo pedido rápido, a fala
    // anterior ainda na fila atrasaria esta em vários segundos.
    // `aoTerminar` (opcional) roda quando o áudio acaba — usado para reabrir o
    // microfone sozinho depois de uma PERGUNTA, sem esperar dizer "Ísis" de novo.
    function copFalar(texto, aoTerminar) {
      try {
        if (!window.speechSynthesis || !texto) { if (aoTerminar) aoTerminar(); return; }
        window.speechSynthesis.cancel();
        const f = new SpeechSynthesisUtterance(String(texto));
        f.lang = 'pt-BR';
        if (copVoz.voz) f.voice = copVoz.voz;
        f.rate = COP_VOZ_VELOCIDADE;
        f.pitch = COP_VOZ_TOM;
        if (aoTerminar) { f.onend = aoTerminar; f.onerror = aoTerminar; }
        window.speechSynthesis.speak(f);
      } catch (_) { /* voz é conforto, nunca bloqueia o pedido */ if (aoTerminar) aoTerminar(); }
    }

    // Só quem já falava com ela por voz continua por voz: se a pergunta veio
    // de um pedido digitado, a resposta esperada também é digitada.
    // O atraso importa: o Chrome dispara `onend` da fala um instante ANTES de
    // soltar de vez o dispositivo de áudio — ligar o reconhecimento na hora
    // fazia o microfone "ouvir" sem nunca captar nada (ficava no estado
    // "ouvindo" até estourar o silêncio, sem reconhecer uma palavra sequer).
    // Era exatamente esse o sintoma relatado: áudio habilitado, mas surdo.
    function copVozReabrirParaResposta() {
      if (!copVoz.porVoz) return;
      // Se a escuta contínua já religou em 'esperando', `copVozIniciar` troca
      // a instância — nunca soma uma segunda. Já em 'ouvindo', não mexe.
      setTimeout(() => {
        if (copVoz.modo === 'ouvindo') return;
        copVozIniciar('ouvindo');
      }, 400);
    }

    // Anúncio de conclusão — só para quem pediu por voz, e sempre no FIM de um
    // caminho bem-sucedido. `porVoz` zera aqui: a próxima resposta pode ser de
    // um pedido digitado, e aí a Ísis deve ficar calada.
    function copFalarFim() {
      if (!copVoz.porVoz) return;
      copVoz.porVoz = false;
      copFalar(escolher(COP_FRASES_FIM));
    }

    // Atualiza os botões de voz.
    function copVozPintar() {
      const mic = $('copMicBtn');
      if (mic) {
        mic.textContent = copVoz.modo === 'ouvindo' ? '⏹ Ouvindo…' : '🎤 Falar';
        mic.classList.toggle('cop-mic-on', copVoz.modo === 'ouvindo');
      }
      const isis = $('copIsisBtn');
      if (isis) {
        isis.classList.toggle('cop-mic-on', copVoz.modo !== 'off');
        isis.title = copVoz.modo === 'off'
          ? 'Ativar escuta contínua — diga "Isis" e depois o pedido'
          : 'Escuta contínua ligada — clique para desligar';
      }
      const dica = $('copDica');
      if (dica) {
        dica.textContent = copVoz.modo === 'esperando' ? 'Diga “Isis” para falar comigo.'
          : copVoz.modo === 'ouvindo' ? 'Ouvindo… pode falar.'
            : '';
      }
    }

    // Cancela o temporizador de silêncio.
    function copVozLimparTimer() { clearTimeout(copVoz.timer); copVoz.timer = null; }

    // Silêncio prolongado = fim do pedido. Só vale no modo 'ouvindo': em
    // 'esperando' o silêncio é o estado normal.
    function copVozArmarSilencio(ms) {
      copVozLimparTimer();
      copVoz.timer = setTimeout(() => {
        if (copVoz.modo !== 'ouvindo') return;
        copVoz.pararPedido = true;
        try { copVoz.rec.stop(); } catch (_) { /* já parou */ }
      }, ms || COP_MIC_SILENCIO_MS);
    }

    // Inicia o reconhecimento de voz.
    function copVozIniciar(modo) {
      if (!CopRec) {
        copErro('Este navegador não faz reconhecimento de voz. Use o Chrome ou o Edge, ou digite o pedido.');
        return;
      }
      // Um reconhecedor por vez. Sem isto, a pergunta da Ísis (que reabre o
      // microfone em 'ouvindo') chegava com a escuta contínua já religada em
      // 'esperando' — dois SpeechRecognition disputavam o microfone, o Chrome
      // abortava um, o `onend` dele religava por cima do outro, e a escuta
      // caía em erro. O antigo é descartado em silêncio: handlers soltos,
      // abort() sem reclamar.
      copVozDescartarRec();
      copVozLimparTimer();
      copVoz.modo = modo;
      copVoz.pararPedido = false;
      const rec = new CopRec();
      copVoz.rec = rec;
      rec.lang = 'pt-BR';
      rec.continuous = true;      // a pausa quem julga somos nós, não o navegador
      rec.interimResults = true;

      // Só a instância corrente manda no estado; uma antiga que ainda dispare
      // evento (o descarte não é instantâneo) não pode religar nem parar nada.
      const atual = () => copVoz.rec === rec;

      rec.onstart = () => { if (!atual()) return; copVozPintar(); if (modo === 'ouvindo') copVozArmarSilencio(COP_MIC_ESPERA_INICIO_MS); };

      rec.onresult = (ev) => {
        if (!atual()) return;
        // Reconstrói a transcrição INTEIRA da sessão a cada evento. Somar só o
        // pedaço novo duplicava texto: um resultado interino reaparece como
        // final depois e era contado duas vezes.
        let tudo = '';
        for (let i = 0; i < ev.results.length; i++) tudo += ev.results[i][0].transcript;
        tudo = tudo.trim();
        if (!tudo) return;

        if (copVoz.modo === 'esperando') {
          const baixo = tudo.toLowerCase();
          const gatilho = COP_ACORDA.find(p => baixo.includes(p));
          if (!gatilho) return;   // ainda não me chamaram
          // Tudo que veio DEPOIS do nome já é o pedido — quem diz "Isis, crie
          // um campo de CPF" numa tacada só não deveria ter de repetir.
          const resto = tudo.slice(baixo.indexOf(gatilho) + gatilho.length)
            .replace(/^[\s,.:;!?]+/, '');
          copVoz.modo = 'ouvindo';
          $('copTexto').value = resto;
          // Sem responder nada ao ser chamada: falar aqui atropelaria quem diz
          // "Ísis, cria um campo..." de uma vez, e a fala dela entraria no
          // próprio microfone. Ela só escuta até o pedido vir.
          copVozPintar();
          copVozArmarSilencio(resto ? COP_MIC_SILENCIO_MS : COP_MIC_ESPERA_INICIO_MS);
          return;
        }

        // No modo "Isis" o nome ficou no começo da transcrição da sessão —
        // sem tirar, ele iria junto no pedido enviado ao modelo.
        const cmd = copVoz.continua ? copTirarGatilho(tudo) : tudo;
        $('copTexto').value = cmd;
        // Enquanto só há o nome (pedido ainda não começou), vale a espera
        // longa: em `continuous` a transcrição repete "Ísis" a cada evento e,
        // sem esta distinção, o relógio curto encerraria a vez no meio da pausa.
        copVozArmarSilencio(cmd ? COP_MIC_SILENCIO_MS : COP_MIC_ESPERA_INICIO_MS);
      };

      rec.onerror = (ev) => {
        if (!atual()) return;
        // 'no-speech'/'aborted' são rotina na escuta contínua: reclamar deles
        // encheria o painel de erro sem nada ter dado errado.
        if (ev.error === 'no-speech' || ev.error === 'aborted') return;
        copVozParar();
        copErro(ev.error === 'not-allowed'
          ? 'Preciso de permissão do microfone. Libere no cadeado da barra de endereço e tente de novo.'
          : 'Não consegui ouvir: ' + ev.error);
      };

      rec.onend = () => {
        if (!atual()) return;
        // O navegador encerra sozinho de tempos em tempos, mesmo com
        // `continuous` — e a cada silêncio longo, que no modo "Isis" é o estado
        // normal. Religar é obrigatório, senão a escuta morre calada.
        if (!copVoz.pararPedido && copVoz.modo !== 'off') {
          // `start()` síncrono aqui dentro lança InvalidStateError no Chrome (o
          // reconhecedor ainda não soltou o microfone) — era isso que matava a
          // escuta na primeira reciclagem. Com o respiro ele religa; se ainda
          // assim recusar, um reconhecedor novo resolve.
          const modoAtual = copVoz.modo;
          setTimeout(() => {
            if (!atual() || copVoz.modo === 'off') return;
            try { rec.start(); } catch (_) { copVozIniciar(modoAtual); }
          }, 300);
          return;
        }
        copVozLimparTimer();
        const texto = $('copTexto').value.trim();
        const eraOuvindo = copVoz.modo === 'ouvindo';
        const voltarAEsperar = copVoz.modo !== 'off' && copVoz.continua;
        copVoz.modo = 'off';
        copVoz.rec = null;
        copVozPintar();
        if (eraOuvindo && texto) {
          // `copEnviar` já dá o bipe de confirmação — não duplica aqui. Antes
          // esta linha falava uma frase tipo "já estou nisso"; o usuário
          // pediu para trocar por só o bipe (menos fala, mais rápido).
          copEnviar(true);
        }
        // Modo "Isis": volta a escutar o nome depois de despachar o pedido —
        // a menos que, nesse meio-tempo, a resposta já tenha reaberto o
        // microfone para ouvir a réplica (aí quem manda é ela).
        if (voltarAEsperar) setTimeout(() => { if (copVoz.modo === 'off' && copVoz.continua) copVozIniciar('esperando'); }, 700);
      };

      try { rec.start(); }
      catch (_) { copVoz.modo = 'off'; copVoz.rec = null; copVozPintar(); }
      copVozPintar();
    }

    // Solta o reconhecedor corrente sem deixar rastro: nenhum handler dele
    // volta a mexer no estado, e o microfone é liberado na hora (abort, não
    // stop — stop ainda entregaria um último resultado).
    function copVozDescartarRec() {
      const velho = copVoz.rec;
      if (!velho) return;
      copVoz.rec = null;
      velho.onstart = velho.onresult = velho.onerror = velho.onend = null;
      try { velho.abort(); } catch (_) { /* já parou */ }
    }

    // Para o reconhecimento de voz.
    function copVozParar() {
      copVoz.continua = false;
      copVoz.pararPedido = true;
      copVoz.modo = 'off';
      copVozLimparTimer();
      copVozDescartarRec();
      copVozPintar();
    }

    // 🎤 Falar — ditado avulso, sem palavra de ativação.
    function copMicAlternar() {
      if (copVoz.modo !== 'off') {
        copVoz.pararPedido = true;
        try { copVoz.rec.stop(); } catch (_) { /* já parou */ }
        return;
      }
      copVoz.continua = false;
      copVozIniciar('ouvindo');
    }

    // 👂 Isis — escuta contínua esperando a palavra de ativação.
    function copIsisAlternar() {
      if (copVoz.modo !== 'off') { copVozParar(); return; }
      copVoz.continua = true;
      copVozIniciar('esperando');
    }

    // Envia o pedido à Ísis.
    function copEnviar(porVoz) {
      const ta = $('copTexto');
      const texto = ta.value.trim();
      if (!texto) return;
      if (!cop.conectado) { copErro(SIGA_MODULO === 'ia' ? copMsgDesconectada() : 'Conecte sua conta do GitHub da Eicon primeiro.'); return; }
      if (cop.ocupado) { copErro('Espere a resposta anterior terminar.'); return; }
      copVoz.porVoz = !!porVoz;
      copBip(); // confirmação curta de que a mensagem foi enviada — nada de fala aqui
      copConsultasSeguidas = 0;   // pedido novo do usuário zera o teto de consultas
      copConsultasFeitas.clear();
      ta.value = '';
      // No destino 'form' o pedido é sobre os CAMPOS do formulário aberto —
      // forçar p1/p2 aqui (como esta linha fazia sempre) jogava todo pedido no
      // caminho do plano de fluxo, e criar campo nunca funcionava.
      // Fora dele, quem digita está ajustando o que já existe: com rascunho
      // aberto o pedido segue com o snapshot do ajuste (iaMontarPromptAjuste),
      // para a resposta ser reconciliada por nome sem perder estado local.
      // Com o formulário do rascunho aberto no editor embutido, o pedido é
      // sobre ELE (campos) — o prompt de sistema já diz à Ísis como tratar
      // pedidos de etapas/ações nesse caso.
      const destino = iaEditor.ativo ? 'form' : (cop.destino === 'form' ? 'form' : (iaPlano ? 'p2' : 'p1'));
      copMandar(destino === 'p2' ? iaMontarPromptAjuste(texto) : texto, texto, destino);
    }

    // ── Compactação automática da conversa ────────────────────────────────
    // Descartar os turnos antigos é barato, mas o usuário sente como
    // esquecimento: some o nome do serviço, o que já foi decidido, o que ela
    // acabou de preparar. Resumir preserva isso por uma fração do tamanho.
    const copTamanhoTurnos = () =>
      cop.turnos.reduce((n, t) => n + String(t.content || '').length, 0);

    // ~3,5 caracteres por token é a régua grosseira para JSON em pt-BR. O resto
    // do contexto fica para o prompt de sistema (regras, tela, índice de
    // chamadas) e para a resposta.
    function copOrcamentoConversa() {
      const m = cop.modelos.find(x => x.id === cop.modelo);
      return Math.max(8000, Math.round(((m && m.entrada) || 8000) * 3.5 * 0.4));
    }

    // Compacta mensagens antigas da conversa.
    async function copResumirAntigos() {
      const antigos = cop.turnos.slice(0, -COP_TURNOS_RECENTES);
      if (antigos.length < 2) return false;
      const recentes = cop.turnos.slice(-COP_TURNOS_RECENTES);
      const transcricao = antigos
        .map(t => (t.role === 'user' ? 'PEDIDO: ' : 'RESPOSTA: ') + String(t.content || ''))
        .join('\n')
        .slice(0, copOrcamentoConversa());
      const r = await copChamarModelo({
        model: cop.modelo,
        messages: [
          { role: 'system', content:
            'Resuma a conversa abaixo entre um operador do ACTO e a assistente Ísis. '
            + 'Responda em TEXTO CORRIDO, em português, no máximo 15 linhas, sem markdown e sem JSON. '
            + 'Preserve: o serviço/fluxo/formulário em questão e seus códigos, o que já foi decidido ou '
            + 'combinado, o que já foi preparado ou salvo, valores e nomes citados, e o que ficou pendente. '
            + 'Descarte cortesias e JSON repetido. Escreva como anotação para quem vai continuar o trabalho.' },
          { role: 'user', content: transcricao },
        ],
      });
      const resumo = r.ok ? String(r.d.text || '').trim() : '';
      if (!resumo) return false;
      cop.turnos = [
        { role: 'user', content: 'RESUMO DO QUE JÁ CONVERSAMOS (o histórico anterior foi compactado '
          + 'para caber no contexto; trate como fato):\n' + resumo },
        // Resposta no mesmo contrato JSON das demais: o modelo imita o formato
        // do que vê no histórico, e um "ok" solto aqui o convidaria a responder
        // em prosa na próxima vez.
        { role: 'assistant', content: '{"mensagem":"Certo, estou com o resumo do que já fizemos."}' },
        ...recentes,
      ];
      return true;
    }

    // `aviso` é a bolha de espera, reaproveitada: compactar leva alguns
    // segundos e sem isso a espera parece a resposta demorando à toa.
    async function copCompactarSePreciso(aviso, rotulo) {
      if (cop.turnos.length <= COP_TURNOS_RECENTES + 2) return;
      if (cop.turnos.length <= COP_MAX_TURNOS && copTamanhoTurnos() <= copOrcamentoConversa()) return;
      if (aviso && aviso.parentNode) aviso.textContent = 'resumindo a conversa para caber no contexto…';
      let ok = false;
      try { ok = await copResumirAntigos(); } catch (_) { ok = false; }
      // Falhou o resumo (rede, modelo fora): volta ao descarte em PARES, que
      // não deixa a conversa começando por uma resposta sem a pergunta.
      if (!ok) {
        while (cop.turnos.length > COP_TURNOS_RECENTES
          && (cop.turnos.length > COP_MAX_TURNOS || copTamanhoTurnos() > copOrcamentoConversa())) {
          cop.turnos.splice(0, 2);
        }
      }
      if (aviso && aviso.parentNode) aviso.textContent = rotulo;
    }

    // `rotulo` é o que aparece na tela; `texto` é o que vai ao modelo. Eles
    // diferem no pedido do modal, que tem milhares de caracteres de contexto
    // (carta, documento, formulário de referência) — despejar isso na bolha
    // esconderia a conversa dentro do próprio pedido.
    async function copMandar(texto, rotulo, destino) {
      if (cop.ocupado) { copErro('Espere a resposta anterior terminar.'); return; }
      if (destino) cop.destino = destino;
      cop.ocupado = true;
      // Selo da geração: abrir outro assistente zera a conversa, mas a
      // requisição anterior continua no ar — sem o selo, a resposta atrasada
      // cairia como plano novo e sobrescreveria o rascunho recém-criado.
      const geracao = cop.geracao;
      $('copEnviar').disabled = true;
      copBolha('Você', rotulo, 'cop-msg-user');
      // Numa rodada de consulta o usuário não pediu nada novo — ele ainda
      // espera a resposta do pedido anterior. "pensando…" aqui daria a
      // impressão de que a conversa recomeçou.
      const espera = copConsultasSeguidas > 0 ? 'Consultando…' : 'pensando…';
      const pensando = copBolha('Ísis', espera, 'cop-msg-nota');
      cop.turnos.push({ role: 'user', content: texto });
      try {
        // Dentro do try para o `finally` liberar `cop.ocupado` mesmo se a
        // compactação falhar no meio.
        await copCompactarSePreciso(pensando, espera);
        if (geracao !== cop.geracao) return;
        // O texto vai aparecendo na própria bolha do "pensando…". A resposta é
        // JSON, então mostrar o JSON cru seria ruído: o que interessa a quem
        // espera é a PROVA DE VIDA — quantos caracteres já chegaram.
        const cx = $('copMsgs');
        // Enquanto escreve, a bolha sai do fluxo do leitor de tela: são ~18
        // atualizações por segundo, e `aria-live="polite"` no contêiner viraria
        // uma enxurrada. A mensagem que importa é anunciada no fim.
        pensando.setAttribute('aria-hidden', 'true');
        // …mas trocar enxurrada por silêncio seria pior: sem isto, quem usa
        // leitor de tela ouviria "Ísis" e mais nada por até 90 s.
        // Aqui o anúncio é grosseiro de propósito — 1x a cada 15 s.
        const vivo = $('copVivo');
        vivo.textContent = 'Pedido enviado, aguardando a Ísis.';
        let ultimoVivo = Date.now();
        let ultimoPinta = 0;
        const aoTexto = (parcial) => {
          if (geracao !== cop.geracao || !pensando.parentNode) return;
          // Uma repintura por segundo basta para provar vida; 1.463 pedaços em
          // 79 s (medidos no GHE real) fariam a tela tremer à toa.
          const agora = Date.now();
          if (agora - ultimoPinta < 1000) return;
          ultimoPinta = agora;
          // Só acompanha o fim se o usuário JÁ estava no fim. Rolar sempre
          // sequestra a leitura de quem subiu para reler o pedido.
          const noFim = cx.scrollHeight - cx.scrollTop - cx.clientHeight < 40;
          pensando.textContent = 'escrevendo… ' + parcial.length.toLocaleString('pt-BR') + ' caracteres';
          if (noFim) cx.scrollTop = cx.scrollHeight;
          if (agora - ultimoVivo >= 15000) {
            ultimoVivo = agora;
            vivo.textContent = 'Escrevendo, ' + parcial.length.toLocaleString('pt-BR') + ' caracteres.';
          }
        };
        const r = await copChamarModelo({
          model: cop.modelo,
          // Sai de `copSistemaDoDestino()`, não de um prompt fixo: um prompt só
          // de fluxo aqui ignorava o contrato de campos e nenhum campo era criado.
          messages: [{ role: 'system', content: copSistemaDoDestino() }, ...cop.turnos],
        }, aoTexto);
        if (geracao !== cop.geracao) return;
        if (pensando.parentNode) pensando.parentNode.remove();
        if (!r.ok) {
          // O turno que falhou não pode ficar na conversa: ele seria reenviado
          // na próxima tentativa e, se o problema foi tamanho, o erro se
          // repetiria para sempre.
          cop.turnos.pop();
          if (r.status === 401) { cop.conectado = false; copPintarConexao(false); }
          const msg = r.d.error || 'Falha ao falar com a Ísis.';
          copErro(msg);
          copEspelharErro(msg);
          return;
        }
        // Resposta vazia (acontece quando o filtro do provedor engole o conteúdo)
        // viraria uma bolha em branco, que parece defeito da tela.
        if (!String(r.d.text || '').trim()) {
          cop.turnos.pop();
          copErro('A Ísis respondeu sem conteúdo. Reformule o pedido e tente de novo.');
          copEspelharErro('A Ísis respondeu sem conteúdo.');
          return;
        }
        cop.turnos.push({ role: 'assistant', content: r.d.text });
        copInterpretar(r.d.text, !!r.d.cortado, r.d.usage || {});
      } catch (e) {
        if (geracao !== cop.geracao) return;
        if (pensando.parentNode) pensando.parentNode.remove();
        cop.turnos.pop();
        copErro(e.message);
        copEspelharErro(e.message);
      } finally {
        if (geracao === cop.geracao) {
          cop.ocupado = false;
          $('copEnviar').disabled = false;
          // A partir daqui o resultado (bolha ou erro) já está em `#copMsgs`,
          // que é a região viva de verdade. Deixar o "escrevendo…" aqui faria
          // o leitor repetir um estado que acabou.
          $('copVivo').textContent = '';
        }
      }
    }

    // O modal ficou com a frase de sucesso do envio ("Pedido enviado ao Copilot
    // da Eicon — acompanhe no painel à direita"). Se o pedido falhou, essa frase
    // vira mentira ativa — e o usuário pode nem estar olhando para o painel.
    function copEspelharErro(msg) {
      // Destino 'form' não tem status no modal do fluxo — escrever em
      // `iaStatus1` colocaria um erro do formulário numa tela que nem está
      // aberta, e que o usuário encontraria depois, fora de contexto.
      if (cop.destino === 'form') return;
      const alvo = $(cop.destino === 'p2' ? 'iaAjusteStatus' : 'iaStatus1');
      if (alvo) alvo.innerHTML = '<span style="color:var(--danger)">Ísis: ' + esc(msg) + '</span>';
    }

    // Interpreta a resposta e mexe no rascunho — é o que substitui o
    // copiar e colar.
    async function copInterpretar(bruto, cortado, uso) {
      // Ajuste de campos do formulário aberto (inclusive vindo de foto/PDF): a
      // resposta é um ARRAY de campos, contrato totalmente diferente do plano
      // de fluxo — não passa por iaDesembrulharPlano/iaSanitizarPlano. Só
      // existia no modo colar (copInterpretarColado); faltava aqui, então o
      // modo automático nunca criava campo nenhum no destino 'form'.
      let raiz = null;
      try { raiz = iaParseJson(bruto); }
      catch (e) {
        if (cortado) {
          // `finish_reason: length` distingue "o modelo cortou" de "o modelo
          // respondeu outra coisa" — sem isso a tela culparia o parser e
          // mandaria o usuário reescrever um pedido que estava certo.
          copErro('A resposta foi cortada no limite de saída do modelo. Peça menos etapas '
            + 'ou menos campos de uma vez, ou escolha um modelo com saída maior aqui em cima.');
          return;
        }
        copErro('Não consegui interpretar a resposta: ' + e.message);
        copBolha('Ísis', bruto.slice(0, 2000));
        return;
      }

      // Dúvida da Ísis: quadro com título e opções; a resposta continua a conversa.
      const perguntas = copLerPerguntas(raiz);
      if (perguntas.length && !raiz.etapas && !raiz.formularios && !raiz.acao) {
        if (!copAberto()) copAbrir();
        if (typeof raiz.mensagem === 'string' && raiz.mensagem.trim()) copBolha('Ísis', raiz.mensagem);
        copPerguntar(perguntas);
        if (copVoz.porVoz) copFalar(perguntas.map(p => p.pergunta || p.titulo).join(' '), copVozReabrirParaResposta);
        return;
      }

      // Despacho pelo FORMATO da resposta, não por `cop.destino`: o mesmo
      // painel atende campos, plano de fluxo, ação e conversa, e o usuário
      // troca de assunto sem avisar. Preso ao destino, um pedido de fluxo
      // feito com o editor aberto morria no ramo de campos e nenhuma tela abria.
      const ehCampo = c => c && typeof c === 'object' && !Array.isArray(c)
        && !c.etapas && !c.formularios && !c.acao
        && (c.tipoCampo !== undefined || c.nome !== undefined || c.legenda !== undefined);
      const listaCampos = Array.isArray(raiz) ? raiz
        : (raiz && Array.isArray(raiz.campos) ? raiz.campos : null);
      const ajuste = aiEhAjuste(raiz) ? raiz : null;
      if (ajuste || (listaCampos && listaCampos.length && listaCampos.every(ehCampo))) {
        try {
          // Pedido de formulário feito fora do editor: abre um em branco antes
          // de aplicar, senão os campos não teriam onde entrar.
          const editorAberto = $('screenEditor').style.display !== 'none';
          const rascunho = iaEditor.ativo;   // formulário do rascunho no editor embutido
          if (!editorAberto && !rascunho) {
            if (ajuste && (ajuste.alterar?.length || ajuste.excluir?.length)) {
              throw new Error('Abra o formulário antes de alterar ou excluir campos.');
            }
            novoFormularioEmBranco();
          }
          const protegidos = rascunho ? (iaEditor.formularios.get(rascunho) || {}).baseIds : null;
          const msg = aiAplicarCampos(ajuste || listaCampos, campos.length > 0, protegidos);
          if (rascunho) iaGuardarEditor();   // leva ao plano e propaga às etapas seguintes
          const novos = campos.filter(c => c.campoNovoIA).length;
          copBolha('Ísis', msg
            + (novos ? ' Os ' + novos + ' campo(s) novo(s) estão destacados em verde no formulário.' : '')
            + (rascunho
              ? ' Já está no rascunho do fluxo (formulário "' + (rascunho.nome || '') + '"); nada vai ao ACTO até você criar ou alterar o fluxo.'
              : ' Revise e clique em "Salvar Formulário" para enviar ao ACTO.'), 'cop-msg-nota');
          copFalarFim();
        } catch (e) {
          copErro('Não consegui aplicar os campos: ' + e.message);
          copBolha('Ísis', bruto.slice(0, 2000));
        }
        return;
      }

      const obj = iaDesembrulharPlano(raiz);
      // Consulta (só leitura) vem antes das ações: é o passo que ela dá para
      // BUSCAR o dado de que precisa antes de propor qualquer coisa.
      if (obj && typeof obj.consulta === 'string') {
        await copExecutarConsulta(obj);
        return;
      }
      // Ação direta sobre o formulário aberto (clonar, mapear integração etc.) —
      // vem ANTES do plano de fluxo porque o contrato é diferente e mais restrito.
      if (obj && typeof obj.acao === 'string') {
        await copExecutarAcao(obj);
        return;
      }
      if (obj && typeof obj.mensagem === 'string' && !obj.etapas && !obj.formularios) {
        if (!copAberto()) copAbrir();
        copBolha('Ísis', obj.mensagem);
        // Quem falou espera ouvir de volta — ler a bolha na tela seria trocar
        // conversa por leitura no meio de uma interação por voz. Aqui a fala é
        // a própria resposta, então não cabe o "vualá" de conclusão.
        if (copVoz.porVoz) {
          const perguntou = /\?\s*$/.test(obj.mensagem.trim());
          copFalar(obj.mensagem, perguntou ? copVozReabrirParaResposta : null);
        }
        return;
      }
      // `iaSanitizarPlano` nunca lança — ele COMPLETA o que falta. Sem esta
      // guarda, uma resposta fora do formato viraria um plano vazio que
      // SOBRESCREVE o rascunho e ainda anuncia sucesso.
      if (!obj || typeof obj !== 'object'
          || (!Array.isArray(obj.etapas) && !Array.isArray(obj.formularios))) {
        copErro('A resposta é um JSON válido, mas não é o plano do fluxo (não tem "etapas" '
          + 'nem "formularios"). O rascunho atual foi mantido.');
        copBolha('Ísis', bruto.slice(0, 2000));
        return;
      }
      try {
        // Com o editor do rascunho aberto o pedido sai como 'form', mas um
        // plano de volta ainda é AJUSTE do rascunho — nunca substituição.
        const plano = iaPlano && (cop.destino === 'p2' || iaEditor.ativo) ? iaReconciliarAjuste(obj) : iaSanitizarPlano(obj);
        iaPlano = plano;
        iaEtapasFechadas = null;
        iaRenderRascunho();
        // O rascunho vive dentro do modal: aplicar com ele fechado mudaria o
        // fluxo sem ninguém ver. Reabrir no passo 2 mostra o resultado.
        $('iaFluxoModal').classList.add('on');
        $('iaPasso1').style.display = 'none';
        $('iaPasso2').style.display = '';
        copBolha('Ísis', 'Rascunho atualizado: ' + plano.etapas.length + ' etapa(s) e '
          + plano.formularios.length + ' formulário(s).'
          + (uso.entrada ? ' (' + uso.entrada + ' tokens de entrada, ' + (uso.saida || 0) + ' de saída)' : '')
          // Abaixo de 720px o painel ocupa a tela inteira e cobre o modal que
          // acabou de ser reaberto: sem esta frase o usuário lê "atualizado" e
          // não vê nada mudar.
          + (window.innerWidth <= 720 ? ' Feche o chat (×) para ver o rascunho.' : ''),
          'cop-msg-nota');
        copFalarFim();
        if (cop.destino === 'p2') {
          // Os elementos do ajuste no modal não existem mais neste módulo (o
          // chat lateral faz esse papel) — o aviso de sucesso vai só na bolha.
          const cx = $('iaAjuste'); if (cx) cx.value = '';
          const st = $('iaAjusteStatus');
          if (st) st.innerHTML = '<span style="color:var(--ok)">Rascunho atualizado pela Ísis.</span>';
        } else {
          $('iaStatus2').textContent = 'Plano trazido pela Ísis. Revise o rascunho abaixo.';
          $('iaServico').innerHTML = '<option value="">Carregando serviços livres...</option>';
          try {
            iaServicosLivres = await carregarServicosLivres();
            // O "Implantar" do planejamento pré-preenche a busca com o nome
            // do serviço; sem correspondência, volta a lista inteira.
            iaFiltrarServicos();
            if (!$('iaServico').value) {
              $('iaServBusca').value = ''; iaRenderServicosLivres('');
              // Serviço planejado sem correspondente livre: sugere criá-lo.
              if (iaSvPlanejado && iaSvPlanejado.nome) {
                catModoServico('ia', 'novo');
                catPrepararNovoServico('ia', iaSvPlanejado);
              }
            }
            iaSvPlanejado = null;
          } catch (e) {
            $('iaServico').innerHTML = '<option value="">Erro: ' + esc(e.message) + '</option>';
          }
        }
        // A partir daqui qualquer nova mensagem é ajuste do que já existe.
        cop.destino = 'p2';
      } catch (e) {
        copErro('Não consegui montar o rascunho: ' + e.message);
      }
    }

    // Zera a conversa ao abrir um assistente novo. O painel e a CONEXÃO
    // sobrevivem: reconectar a conta a cada fluxo seria um logon por fluxo.
    function copResetFluxo() {
      // A requisição anterior pode estar no ar. Trocar de geração faz a resposta
      // atrasada ser descartada em vez de sobrescrever o rascunho novo — e
      // libera o campo de envio, que o `finally` daquela chamada não vai mais
      // destravar.
      cop.geracao++;
      cop.ocupado = false;
      const be = $('copEnviar');
      if (be) be.disabled = false;
      cop.turnos = [];
      cop.destino = 'p1';
      cop.pendente = null;
      // Conversa nova no chat do Copilot também: sem isto o próximo pedido sairia
      // curto ("lembrete: responda em JSON") para um chat que nunca leu as regras.
      cop.baseCopiada = false;
      const pd = $('copPedido');
      if (pd) { pd.value = ''; $('copPedidoDet').style.display = 'none'; }
      const cl = $('copCola');
      if (cl) cl.value = '';
      copLimparMsgs();
      // O `finally` da chamada abandonada não roda mais (geração trocada), então
      // o anúncio de progresso ficaria repetindo um pedido que não existe.
      const v = $('copVivo');
      if (v) v.textContent = '';
      copPintarRotuloGerar();
    }

    // O botão do passo 1 do modal descreve o que ele REALMENTE faz: no modo
    // copiar e colar nada é enviado, o pedido só vai para a área de transferência.
    function copPintarRotuloGerar() {
      const b = $('iaBtnGerar');
      if (!b) return;
      b.textContent = !iaModoExterno ? 'Gerar plano'
        : (cop.modo === 'auto' ? 'Enviar à Ísis' : 'Copiar pedido para o Copilot');
    }

    // Arraste da borda esquerda. Um painel de largura fixa atrapalha justamente
    // quem está comparando o rascunho com o fluxo atrás dele.
    (function copRedimensionar() {
      const grip = $('copGrip'), painel = $('copPanel');
      if (!grip) return;
      let arrastando = false;
      const mover = (ev) => {
        if (!arrastando) return;
        // Só mouse: abaixo de 720px o painel já ocupa a tela inteira, então em
        // toque não há o que redimensionar.
        const x = ev.clientX;
        // Tetos: estreito demais esconde a conversa; largo demais espreme o
        // modal que a conversa está editando — 720px é o mínimo em que a coluna
        // de botões do rascunho ainda cabe ao lado do painel.
        painel.style.width = Math.max(320, Math.min(Math.max(320, window.innerWidth - 720), window.innerWidth - x)) + 'px';
        copLargura();
      };
      const soltar = () => { arrastando = false; document.body.style.userSelect = ''; };
      grip.addEventListener('mousedown', () => { arrastando = true; document.body.style.userSelect = 'none'; });
      document.addEventListener('mousemove', mover);
      document.addEventListener('mouseup', soltar);

      // Sem isto, `--cop-w` e a largura inline do arraste ficam presas ao tamanho
      // de janela em que foram escritas: abrir estreito e alargar deixa uma faixa
      // morta na topbar e no véu; arrastar largo e estreitar joga o painel para
      // fora da tela pela esquerda, cortando o campo de texto.
      let agendado = false;
      window.addEventListener('resize', () => {
        if (agendado) return;
        agendado = true;
        requestAnimationFrame(() => {
          agendado = false;
          if (window.innerWidth <= 720) painel.style.width = '';   // volta ao 100% do breakpoint
          else if (painel.style.width) {
            const teto = Math.max(320, window.innerWidth - 720);
            painel.style.width = Math.max(320, Math.min(teto, parseFloat(painel.style.width) || 420)) + 'px';
          }
          if (copAberto()) copLargura();
        });
      });
    })();

    // ── Formulário(s) de referência para a IA (contexto extra no prompt) ──
    // Usado tanto no modal de formulário único (prefixo 'ai') quanto no de
    // fluxo (prefixo 'ia'); a IA usa a estrutura de campos só como contexto/
    // estilo, sem copiar os campos automaticamente.
    const refFormState = {};
    let refFormBuscaTimer = null;
    // Todos os formulários do cliente.
    async function listaTodosFormularios() {
      if (allForms) return allForms;
      const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarFormulario?dataCriacaoFim=&dataCriacaoIni=&nome=');
      allForms = extrairArray(await r.json()).sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));
      return allForms;
    }
    // Busca formulário de referência (com espera).
    function refFormBuscar(prefix, slot) {
      clearTimeout(refFormBuscaTimer);
      refFormBuscaTimer = setTimeout(() => refFormBuscarAgora(prefix, slot), 300);
    }
    // Consulta formulários de referência.
    async function refFormBuscarAgora(prefix, slot) {
      const q = $(prefix + 'RefBusca' + slot).value.trim();
      const cx = $(prefix + 'RefLista' + slot);
      if (q.length < 2) { cx.style.display = 'none'; return; }
      cx.style.display = '';
      cx.innerHTML = '<div style="padding:8px;font-size:12px;color:var(--t3)">Buscando...</div>';
      try {
        const all = await listaTodosFormularios();
        const ql = q.toLowerCase();
        const res = all.filter(f => (f.nome || '').toLowerCase().includes(ql) || String(f.codFormulario || '').includes(q)).slice(0, 40);
        cx.innerHTML = res.length
          ? res.map(f => `
            <div style="padding:7px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer"
              onclick="refFormSelecionar('${prefix}',${slot},${f.codFormulario})"
              onmouseover="this.style.background='var(--bg)'" onmouseout="this.style.background=''">
              ${esc(f.nome || '?')}
              <span style="color:var(--t3);font-family:monospace"> ${esc(String(f.codFormulario || ''))}</span>
            </div>`).join('')
          : '<div style="padding:8px;font-size:12px;color:var(--t3)">Nenhum formulário encontrado.</div>';
      } catch (e) {
        cx.innerHTML = '<div style="padding:8px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
      }
    }
    // Seleciona o formulário de referência.
    async function refFormSelecionar(prefix, slot, cod) {
      $(prefix + 'RefLista' + slot).style.display = 'none';
      const selDiv = $(prefix + 'RefSel' + slot);
      selDiv.textContent = 'Carregando formulário de referência...';
      try {
        const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarCampos?codFormulario=' + cod + '&configMode=true');
        const d = await r.json();
        const raw = d?.data ?? d ?? [];
        const arr = Array.isArray(raw) ? raw : (raw.camposformulario || extrairArray(raw));
        const nomes = arr.map(c => (c.legenda || c.nome || '').trim()).filter(Boolean);
        if (!refFormState[prefix]) refFormState[prefix] = [null, null];
        const nomeForm = (allForms || []).find(f => f.codFormulario === cod)?.nome || ('FORM_' + cod);
        refFormState[prefix][slot - 1] = { cod, nome: nomeForm, campos: nomes };
        $(prefix + 'RefBusca' + slot).value = nomeForm;
        selDiv.innerHTML = '✓ "' + esc(nomeForm) + '" (' + nomes.length + ' campos) será usado como referência.' +
          ' <a href="#" onclick="refFormLimpar(\'' + prefix + '\',' + slot + ');return false" style="color:var(--danger)">remover</a>';
      } catch (e) {
        selDiv.textContent = 'Erro ao carregar: ' + e.message;
      }
    }
    // Remove a referência.
    function refFormLimpar(prefix, slot) {
      if (refFormState[prefix]) refFormState[prefix][slot - 1] = null;
      $(prefix + 'RefBusca' + slot).value = '';
      $(prefix + 'RefSel' + slot).textContent = '';
      $(prefix + 'RefLista' + slot).style.display = 'none';
    }
    // texto de contexto (para entrar no prompt) com os campos dos formulários
    // de referência escolhidos, ou '' se nenhum foi selecionado
    function refFormContexto(prefix) {
      const st = refFormState[prefix];
      if (!st) return '';
      const partes = st.filter(Boolean).map(s =>
        'Formulário de referência "' + s.nome + '" tem os campos: ' + s.campos.join(', ') + '.');
      return partes.length
        ? '\nFormulário(s) de referência (use apenas como inspiração de estrutura/nomenclatura, adapte à finalidade pedida — NÃO copie campos que não fizerem sentido):\n' + partes.join('\n')
        : '';
    }
    // Limpa as referências.
    function refFormReset(prefix) {
      refFormState[prefix] = [null, null];
      [1, 2].forEach(slot => {
        const b = $(prefix + 'RefBusca' + slot); if (b) b.value = '';
        const s = $(prefix + 'RefSel' + slot); if (s) s.textContent = '';
        const l = $(prefix + 'RefLista' + slot); if (l) l.style.display = 'none';
      });
    }

    // pesquisa de serviço/carta (debounce simples)
    let iaBuscaTimer = null;
    // Busca carta de serviço (com espera).
    function iaBuscarServicos() {
      clearTimeout(iaBuscaTimer);
      iaBuscaTimer = setTimeout(iaBuscarServicosAgora, 300);
    }
    // Consulta serviços para a carta.
    async function iaBuscarServicosAgora() {
      const q = $('iaCartaBusca').value.trim();
      const cx = $('iaCartaLista');
      if (q.length < 2) { cx.style.display = 'none'; return; }
      cx.style.display = '';
      cx.innerHTML = '<div style="padding:8px;font-size:12px;color:var(--t3)">Buscando...</div>';
      try {
        const r = await fetchRetry(ACTO + '/api/Catalogo/PesquisarServicoFilho?nome=' + encodeURIComponent(q));
        iaServicos = (r.ok ? extrairArray(await r.json()) : []).slice(0, 60);
        cx.innerHTML = iaServicos.length
          ? iaServicos.map((s, i) => `
            <div style="padding:7px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer"
              onclick="iaSelecionarCarta(${i})"
              onmouseover="this.style.background='var(--bg)'" onmouseout="this.style.background=''">
              ${esc(s.nome || s.descricao || '?')}
              <span style="color:var(--t3);font-family:monospace"> ${esc(String(s.codCatalogo || ''))}</span>
            </div>`).join('')
          : '<div style="padding:8px;font-size:12px;color:var(--t3)">Nenhum serviço encontrado.</div>';
      } catch (e) {
        cx.innerHTML = '<div style="padding:8px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
      }
    }

    // Usa a carta do serviço escolhido.
    async function iaSelecionarCarta(i) {
      const s = iaServicos[i];
      if (!s) return;
      $('iaCartaLista').style.display = 'none';
      $('iaCartaBusca').value = s.nome || '';
      $('iaCartaSel').textContent = 'Carregando carta...';
      iaCartaNome = s.nome || '';
      iaCartaTexto = '';
      try {
        const cliente = paramClientes[activeClientIdx];
        const codCliente = cliente?.valor || cliente?.id || '';
        const r = await fetchRetry(ACTO + '/api/CartaServico/ObterCartaServico?codCatalogo=' +
          s.codCatalogo + '&codCliente=' + codCliente);
        const d = r.ok ? await r.json().catch(() => ({})) : {};
        iaCartaTexto = iaExtrairTextoCarta(d?.data ?? d);
        $('iaCartaSel').textContent = iaCartaTexto
          ? '✓ Carta de "' + iaCartaNome + '" carregada (' + iaCartaTexto.length + ' caracteres de contexto).'
          : 'Serviço "' + iaCartaNome + '" selecionado, mas sem carta preenchida.';
      } catch (e) {
        $('iaCartaSel').textContent = 'Não foi possível ler a carta: ' + e.message;
      }
    }

    // lê um documento anexado (instruções de criação do fluxo). Texto é lido no
    // navegador; PDF/DOCX vão ao servidor (/api/extrair-doc) para extração.
    function iaLerDocumento(input) {
      const file = input.files && input.files[0];
      if (!file) { iaDocTexto = ''; iaDocNome = ''; $('iaDocSel').textContent = ''; return; }
      if (file.size > 8 * 1024 * 1024) { $('iaDocSel').textContent = 'Arquivo grande demais (máx. 8 MB).'; input.value = ''; return; }
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      iaDocTexto = ''; iaDocNome = '';
      if (['pdf', 'docx'].includes(ext)) {
        $('iaDocSel').textContent = 'Extraindo texto de "' + file.name + '"...';
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            // arrayBuffer → base64 (sem estourar a pilha com fromCharCode)
            const bytes = new Uint8Array(reader.result);
            let bin = '';
            for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
            const base64 = btoa(bin);
            const tok = localStorage.getItem(SIGA_TOKEN_KEY);
            const r = await fetch(SIGA_API + '/api/extrair-doc', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
              body: JSON.stringify({ nome: file.name, base64 })
            });
            const d = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(d?.error || 'HTTP ' + r.status);
            iaDocTexto = d.texto || '';
            iaDocNome = file.name;
            $('iaDocSel').textContent = '✓ "' + file.name + '" — ' + iaDocTexto.length + ' caracteres de instruções.';
          } catch (e) {
            $('iaDocSel').textContent = 'Não foi possível extrair: ' + e.message;
            input.value = '';
          }
        };
        reader.onerror = () => { $('iaDocSel').textContent = 'Não foi possível ler o arquivo.'; };
        reader.readAsArrayBuffer(file);
        return;
      }
      // arquivos de texto: lidos no próprio navegador
      const reader = new FileReader();
      reader.onload = () => {
        let t = String(reader.result || '');
        if (/�/.test(t.slice(0, 2000))) {
          $('iaDocSel').textContent = 'Arquivo não é texto legível. Use .txt/.md/.csv, PDF ou .docx.';
          input.value = '';
          return;
        }
        iaDocTexto = t.slice(0, 12000);
        iaDocNome = file.name;
        $('iaDocSel').textContent = '✓ "' + file.name + '" anexado — ' + iaDocTexto.length + ' caracteres de instruções.';
      };
      reader.onerror = () => { $('iaDocSel').textContent = 'Não foi possível ler o arquivo.'; };
      reader.readAsText(file);
    }

    // extrai texto legível de qualquer forma que a carta venha (string, array de
    // campos {legenda/valor}, objeto aninhado) — a estrutura varia por tipo
    function iaExtrairTextoCarta(carta) {
      if (!carta) return '';
      // Formato real do ACTO: { cartaServico: [{campo, legenda, valor, visivelCarta, ordem}, ...] }
      // — mesma API usada (e confirmada em produção) por cartas-pdf/gerar-cartas-pdf.js.
      // Sem tratar essa chave, o extrator genérico abaixo nunca descia no array
      // (nenhuma chave do objeto-wrapper batia com a lista fixa antiga), e a
      // carta aparecia como "sem carta preenchida" mesmo existindo no ACTO.
      const lista = Array.isArray(carta.cartaServico) ? carta.cartaServico
        : Array.isArray(carta) ? carta : null;
      if (lista) {
        const partes = lista
          .filter(c => c && c.visivelCarta !== 0 && String(c.valor ?? '').trim())
          .sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
          .map(c => (c.legenda ? c.legenda + ': ' : '') + String(c.valor).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
        if (partes.length) return [...new Set(partes)].join('\n').slice(0, 6000);
      }
      // fallback genérico p/ formatos desconhecidos (outros ambientes/versões)
      const partes = [];
      const visita = v => {
        if (v == null) return;
        if (typeof v === 'string') { const t = v.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); if (t) partes.push(t); }
        else if (typeof v === 'number') partes.push(String(v));
        else if (Array.isArray(v)) v.forEach(visita);
        else if (typeof v === 'object') Object.values(v).forEach(visita);
      };
      visita(carta);
      // dedup e limite para não estourar o contexto do modelo
      return [...new Set(partes)].join('\n').slice(0, 6000);
    }

    // Gera o plano do fluxo com a IA.
    async function iaGerarPlano() {
      if (iaRetomadaObrigatoria()) return;
      const desc = $('iaDesc').value.trim();
      if (!desc) { $('iaStatus1').textContent = 'Descreva o fluxo a ser criado.'; return; }
      if (iaModoExterno) return iaGerarPedidoExterno(desc);
      $('iaBtnGerar').disabled = true;
      // Zera o aviso de quebra da execução anterior: se o pedido novo couber
      // numa chamada só, o texto antigo continuaria na tela prometendo uma
      // espera que não vai acontecer.
      const elAviso = $('iaAvisoQuebra');
      if (elAviso) { elAviso.innerHTML = ''; elAviso.style.display = 'none'; }
      $('iaStatus1').innerHTML = '<span style="color:var(--blue)">Lendo o formulário base (' + esc(iaBaseRotulo()) + ') e gerando o plano...</span>';
      try {
        await iaCarregarBase();
        if (iaBase.erro) $('iaStatus1').innerHTML = '<span style="color:var(--t2)">Aviso: formulário base (' + esc(iaBaseRotulo()) + ') não lido (' + esc(iaBase.erro) + ') — o plano segue sem cabeçalho/rodapé.</span>';

        const previsao = iaPlanoCabeEmUmaChamada(desc);
        let plano;
        if (previsao.cabe) {
          // Caminho normal: uma requisição só, como sempre foi. Se a previsão
          // errar para menos e a resposta vier cortada, o catch abaixo divide
          // em partes em vez de devolver o erro ao usuário.
          try {
            plano = iaSanitizarPlano(iaDesembrulharPlano(iaParseJson(await chamarIA(iaMontarPrompt(desc)))));
          } catch (e) {
            if (!iaErroDeTruncamento(e)) throw e;
            plano = await iaGerarPlanoEmPartes(desc, 'iaStatus1',
              iaAvisarQuebra(desc, previsao, 'A resposta veio maior que o limite do modelo.'));
          }
        } else {
          plano = await iaGerarPlanoEmPartes(desc, 'iaStatus1',
            iaAvisarQuebra(desc, previsao, 'O fluxo pedido não cabe em uma requisição.'));
        }

        iaPlano = plano;
        iaEtapasFechadas = null;
        iaRenderRascunho();
        // serviços livres para relacionar
        $('iaServico').innerHTML = '<option value="">Carregando serviços livres...</option>';
        $('iaPasso1').style.display = 'none';
        $('iaPasso2').style.display = '';
        $('iaStatus2').innerHTML = 'Plano gerado pela IA. Revise o rascunho abaixo.' + iaCustoHtml();
        try {
          iaServicosLivres = await carregarServicosLivres();
          iaRenderServicosLivres('');
        } catch (e) {
          $('iaServico').innerHTML = '<option value="">Erro: ' + esc(e.message) + '</option>';
        }
      } catch (e) {
        $('iaStatus1').innerHTML = '<span style="color:var(--danger)">Erro: ' + esc(e.message) + '</span>';
      } finally {
        $('iaBtnGerar').disabled = false;
        // O aviso de quebra descreve uma operação que já acabou (com sucesso
        // ou não). Deixá-lo na tela contradiz o erro logo abaixo, ou pede para
        // "deixar a janela aberta" quando o rascunho já está pronto.
        const elFim = $('iaAvisoQuebra');
        if (elFim) { elFim.innerHTML = ''; elFim.style.display = 'none'; }
      }
    }

    // Modo externo: em vez de chamar o provedor configurado no Painel, monta o
    // MESMO prompt e o entrega ao chat lateral, que fala com o Copilot da Eicon
    // pela conta do próprio usuário. A quebra por orçamento não se aplica aqui:
    // os modelos do Copilot têm de 128k a 900k tokens de entrada, muito acima do
    // que um fluxo inteiro ocupa, e o teto de SAÍDA vem do catálogo da conta
    // (mostrado no seletor de modelo do painel). Se ainda assim a resposta vier
    // cortada, o hub devolve `finish_reason: length` e o painel diz isso com
    // todas as letras, em vez de culpar o parser.
    async function iaGerarPedidoExterno(desc) {
      $('iaBtnGerar').disabled = true;
      $('iaStatus1').innerHTML = '<span style="color:var(--blue)">Lendo o formulário base (' + esc(iaBaseRotulo()) + ') e montando o pedido...</span>';
      try {
        await iaCarregarBase();
        const situacao = await copIniciar(iaMontarPrompt(desc), 'p1');
        const aviso = iaBase.erro
          ? 'Aviso: formulário base (' + esc(iaBaseRotulo()) + ') não lido (' + esc(iaBase.erro) + ') — o plano segue sem cabeçalho/rodapé. '
          : '';
        const frase = situacao === 'manual'
          ? 'Pedido copiado — clique em “↗ Abrir o chat ao lado” no painel à direita, cole lá e traga a resposta de volta.'
          : situacao === 'manual-sem-copia'
            ? 'Não consegui copiar sozinho — o pedido está em “Ver o texto exato”, no painel à direita.'
            : situacao === 'pendente'
              ? 'Conecte sua conta no painel à direita — o pedido sai assim que você autorizar.'
              : situacao === 'recusado'
                ? 'Ainda há uma resposta em curso no painel à direita — espere ela terminar e peça de novo.'
                : 'Pedido enviado à Ísis — acompanhe no painel à direita.';
        $('iaStatus1').innerHTML = '<span style="color:var(--t2)">' + aviso + frase + '</span>';
      } catch (e) {
        $('iaStatus1').innerHTML = '<span style="color:var(--danger)">Erro: ' + esc(e.message) + '</span>';
      } finally {
        $('iaBtnGerar').disabled = false;
      }
    }

