    // Rota pedida à Ísis no chat do IACTO ("abra o fluxo X em Y"): escolhe o cliente e abre o fluxo.
    const ISIS_ROTA = 'iacto.isis.rota';
    const ROTA_VALIDADE = 10 * 60 * 1000;
    let rotaAtual = null, rotaTimer = null;

    function rotaLer() {
      try {
        const r = JSON.parse(sessionStorage.getItem(ISIS_ROTA) || 'null');
        return r && r.fluxo && Date.now() - r.em < ROTA_VALIDADE ? r : null;
      } catch (_) { return null; }
    }

    // Palavras que contam na busca: sem acento, sem "FLX_" e sem preposições.
    const rotaPalavras = s => norm(s).replace(/[_\-./]+/g, ' ').split(/\s+/)
      .filter(p => p && !['de', 'do', 'da', 'dos', 'das', 'o', 'a', 'e', 'flx', 'fluxo'].includes(p));
    const rotaContem = (texto, palavras) => {
      const alvo = rotaPalavras(texto).join(' ');
      return palavras.length > 0 && palavras.every(p => alvo.includes(p));
    };

    // Clientes com o nome pedido; o nome exato vence os parecidos.
    function rotaClientes(clientes, nome) {
      const palavras = rotaPalavras(nome);
      const achados = clientes.map((c, i) => ({ c, i })).filter(x => rotaContem(x.c.chave, palavras));
      const exatos = achados.filter(x => rotaPalavras(x.c.chave).join(' ') === palavras.join(' '));
      return exatos.length === 1 ? exatos : achados;
    }

    // Fluxos com o nome pedido; quem casa pelo nome do fluxo vence descrição e serviço.
    function rotaFluxos(fluxos, nome) {
      const palavras = rotaPalavras(nome);
      const achados = fluxos.filter(f => rotaContem([f.nome, f.descricao, fluxoServico(f)].join(' '), palavras));
      const peloNome = achados.filter(f => rotaContem(f.nome, palavras));
      return peloNome.length ? peloNome : achados;
    }

    function rotaAviso(texto) {
      let caixa = $('isisRota');
      if (!caixa) {
        caixa = document.createElement('div');
        caixa.id = 'isisRota';
        caixa.className = 'isis-rota';
        caixa.setAttribute('role', 'status');
        caixa.innerHTML = '<span></span><button type="button" aria-label="Fechar">✕</button>';
        caixa.querySelector('button').onclick = () => rotaEncerrar();
        document.body.appendChild(caixa);
      }
      caixa.querySelector('span').textContent = '✨ Ísis: ' + texto;
    }

    function rotaEncerrar(texto) {
      clearInterval(rotaTimer);
      rotaTimer = null;
      rotaAtual = null;
      sessionStorage.removeItem(ISIS_ROTA);
      if (!texto) { $('isisRota')?.remove(); return; }
      rotaAviso(texto);
      setTimeout(() => { if (!rotaAtual) $('isisRota')?.remove(); }, 15000);
    }

    // true quando os fluxos do cliente pedido estão carregados.
    async function rotaCliente(rota) {
      const atual = activeClientIdx >= 0 ? getAllClients()[activeClientIdx] : null;
      const carregado = atual && allFluxos.length > 0;
      if (carregado && (!rotaPalavras(rota.cliente).length || rotaContem(atual.chave, rotaPalavras(rota.cliente)))) return true;
      // a pessoa escolheu na lista: vale a escolha dela
      if (rota.escolhendo) return carregado && activeClientIdx !== rota.idxAntes;
      const achados = rotaPalavras(rota.cliente).length ? rotaClientes(getAllClients(), rota.cliente) : [];
      if (achados.length !== 1 || rota.tentativas >= 2) {
        rota.escolhendo = true;
        rota.idxAntes = activeClientIdx;
        openClientModal();
        if (rota.cliente) { $('clientSearch').value = rota.cliente; filterClients(); }
        rotaAviso(!rota.cliente ? 'escolha o cliente que eu abro o fluxo “' + rota.fluxo + '”.'
          : achados.length > 1 ? 'achei mais de um cliente com “' + rota.cliente + '”. Escolha na lista.'
            : 'não consegui abrir o cliente “' + rota.cliente + '”. Escolha na lista ou ajuste a busca.');
        return false;
      }
      rota.tentativas = (rota.tentativas || 0) + 1;
      rotaAviso('selecionando o cliente ' + achados[0].c.chave + '…');
      await selectClient(achados[0].i);
      // outro ambiente (pede senha) troca a lista de clientes: confere de novo na próxima volta
      if (activeClientIdx !== achados[0].i || achados[0].c._envKey) return false;
      if (!allFluxos.length && /Erro ao carregar/.test($('svcList').textContent)) {
        rotaEncerrar('o ACTO não devolveu os fluxos de ' + achados[0].c.chave + '. Use “Tentar novamente” na lista.');
        return false;
      }
      return true;
    }

    async function rotaAbrirFluxo(rota) {
      const cliente = getAllClients()[activeClientIdx]?.chave || '';
      const achados = rotaFluxos(allFluxos, rota.fluxo);
      if (achados.length === 1) {
        const fluxo = achados[0];
        const nome = fluxo.nome || fluxo.descricao;
        rotaAviso('abrindo o fluxo ' + nome + '…');
        await selectFluxo(allFluxos.indexOf(fluxo));
        rotaEncerrar('pronto! Abri o fluxo ' + nome + (cliente ? ' de ' + cliente : '') + '.');
        return;
      }
      showScreen('service');
      if (searchMode !== 'fluxo') setSearchMode('fluxo');
      if (!achados.length) {
        $('svcSearchInput').value = '';
        filterFluxos();
        rotaEncerrar('não achei fluxo com “' + rota.fluxo + '”' + (cliente ? ' em ' + cliente : '') + '. Procure na lista.');
        return;
      }
      $('svcSearchInput').value = rota.fluxo;
      filtFluxos = achados;
      renderFluxos();
      rotaEncerrar('achei ' + achados.length + ' fluxos com “' + rota.fluxo + '”. Clique no que você quer.');
    }

    async function rotaPasso() {
      const rota = rotaAtual;
      if (!rota || rota.ocupada) return;
      if (Date.now() - rota.em > ROTA_VALIDADE) { rotaEncerrar(); return; }
      if (!loggedUser) { rotaAviso('entre na sua conta ACTO que eu continuo até o fluxo “' + rota.fluxo + '”.'); return; }
      if ($('overlay').classList.contains('on')) return;   // outra carga em andamento
      rota.ocupada = true;
      try {
        if (await rotaCliente(rota) && rotaAtual === rota) await rotaAbrirFluxo(rota);
      } catch (e) {
        rotaEncerrar('não consegui concluir o caminho: ' + e.message);
      } finally { rota.ocupada = false; }
    }

    function rotaIniciar(jaNaTela) {
      const rota = rotaLer();
      if (!rota) return;
      if (jaNaTela && $('screenEditor').style.display !== 'none'
        && !confirm('Abrir o fluxo “' + rota.fluxo + '” vai sair do editor. Alterações não salvas serão perdidas. Continuar?')) {
        sessionStorage.removeItem(ISIS_ROTA);
        return;
      }
      rotaAtual = rota;
      clearInterval(rotaTimer);
      rotaTimer = setInterval(rotaPasso, 500);
      rotaPasso();
    }

    // o IACTO grava o pedido no sessionStorage da aba; o evento chega a este quadro já aberto
    window.addEventListener('storage', e => { if (e.key === ISIS_ROTA && e.newValue) rotaIniciar(true); });
    rotaIniciar(false);
