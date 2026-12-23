// Implantação IA · progresso-clone
// Porcentagem da clonagem e pausa em caso de erro: nada é cancelado. O usuário continua do item
// em que parou (os já gravados não se repetem), pula o item ou encerra vendo o relatório.

    let pg = null;   // clonagem em andamento (null fora dela)

    // Começa a acompanhar. retomar: refaz o contexto do destino antes de repetir um item.
    // reserva: peso do que ainda será planejado (a leitura não pode parecer quase pronta).
    function pgIniciar(pesos, retomar, reserva = 0) {
      pg = { pesos: { ...pesos }, parcial: {}, maximo: 0, item: '', retomar: retomar || null, pularTodos: false, resolver: null, reserva, cancelar: false };
      if ($('ovProg')) $('ovProg').hidden = false;
      pgBotaoCancelar('Cancelar clonagem', false);
      pgRender();
    }
    function pgBotaoCancelar(texto, desativado) {
      const b = $('ovCancelar');
      if (!b) return;
      b.textContent = texto;
      b.disabled = desativado;
      b.hidden = false;
      delete b.dataset?.confirmar;
    }
    // Cancelar (com dois cliques): a gravação em andamento termina e nada novo começa.
    function pgCancelar() {
      if (!pg || pg.cancelar) return;
      const b = $('ovCancelar');
      if (!b.dataset.confirmar) {
        b.dataset.confirmar = '1';
        b.textContent = 'Clique de novo para cancelar';
        setTimeout(() => { if (pg && !pg.cancelar) pgBotaoCancelar('Cancelar clonagem', false); }, 4000);
        return;
      }
      pg.cancelar = true;
      pgBotaoCancelar('Cancelando... terminando a gravação atual', true);
      if (copLeituraCamposCtrl) copCancelarLeituraCampos();
    }
    // Interrompe a clonagem se o usuário pediu o cancelamento.
    function pgChecarCancelamento() {
      if (pg?.cancelar) throw Object.assign(new Error('Clonagem cancelada por você.'), { pgParada: true });
    }
    // Pesos do plano completo, quando conhecido.
    function pgPesos(pesos) { if (pg) { Object.assign(pg.pesos, pesos); pg.reserva = 0; pg.maximo = 0; pgRender(); } }
    function pgFim() {
      pg = null;
      if ($('ovProg')) $('ovProg').hidden = true;
      if ($('ovPausa')) $('ovPausa').hidden = true;
      $('overlay')?.classList.remove('pausado');
    }

    // Peso de cada passo da checklist, proporcional à quantidade de gravações.
    function pgPesosClone(o) {
      const forms = o.forms || [];
      const p = {
        fluxo: 2, nomes: 1, subs: 4 * (o.subforms || 0), vinc: o.nEtapas || 1, copias: o.copias || 0,
        acoes: 2 * (o.acoes || 0), alertas: 3 * (o.alertas || 0), eventos: 3 * (o.eventos || 0), pdf: o.pdf || 0,
        estrut: 2 * (o.estruturas || 0), consumos: 2, conferir: 3 + 2 * forms.length + (o.alertas || 0) + (o.eventos || 0)
      };
      forms.forEach((f, i) => {
        p['form' + i] = 4;
        p['extras' + i] = 1 + (f.extras?.integracoes || []).reduce((n, x) => n + (x.parametros || []).length, 0);
      });
      // no mesmo cliente a leitura faz parte da barra: vale cerca de 20%
      p.ler = Math.max(1, Math.round(Object.values(p).reduce((a, b) => a + b, 0) / 4));
      return p;
    }

    // Avança dentro do passo atual.
    function pgAvancar(n = 1) {
      if (!pg) return;
      const atual = ckPassos.find(p => p.estado === 'atual');
      if (atual) pg.parcial[atual.id] = (pg.parcial[atual.id] || 0) + n;
      pgRender();
    }

    // Passos concluídos valem o peso cheio; o atual, o que já foi gravado. Nunca volta.
    function pgPercentual() {
      let feito = 0, total = pg.reserva;
      for (const p of ckPassos) {
        const peso = pg.pesos[p.id] || 1;
        total += peso;
        if (p.estado === 'ok' || p.estado === 'aviso' || p.estado === 'falha') feito += peso;
        else if (p.estado === 'atual') feito += Math.min(pg.parcial[p.id] || 0, peso * 0.95);
      }
      pg.maximo = Math.max(pg.maximo, total ? Math.min(99, Math.floor(feito * 100 / total)) : 0);
      return pg.maximo;
    }

    function pgRender() {
      if (!pg || !$('ovProg')) return;
      const pct = pgPercentual();
      $('ovProgBarra').value = pct;
      $('ovProgPct').textContent = pct + '%';
      $('ovProgItem').textContent = pg.item ? '· ' + pg.item : '';
    }

    // Orientação para o erro que pausou a clonagem.
    function pgDica(mensagem) {
      const m = String(mensagem || '');
      if (/401|Authorization|expirad/i.test(m)) return 'Sessão expirada: faça login no IACTO React em outra aba e clique em Continuar.';
      if (/não respondeu|prazo|conex|fetch|network|interrompida|HTTP (408|429|5\d\d)/i.test(m)) return 'Verifique a internet ou aguarde o ACTO responder e clique em Continuar.';
      return 'Se precisar, corrija no ACTO (por exemplo, cadastre o que falta) e clique em Continuar.';
    }

    // Mostra a pausa e espera a escolha: 'continuar', 'pular', 'todos' ou 'parar'.
    function pgPausar(rotulo, erro, obrigatorio) {
      showOv('Clonagem pausada. Nada foi perdido.');
      $('overlay').classList.add('pausado');
      $('ovPausaTitulo').textContent = 'A clonagem parou em ' + rotulo;
      $('ovPausaErro').textContent = erro.message + '\n' + pgDica(erro.message);
      $('ovContinuar').textContent = 'Continuar clonagem: ' + rotulo.split(' — ')[0];
      $('ovPular').hidden = $('ovPularTodos').hidden = obrigatorio;
      $('ovPausa').hidden = false;
      $('ovCancelar').hidden = true;   // na pausa, "Parar e ver relatório" faz o mesmo
      ckAnunciar('Clonagem pausada em ' + rotulo + ': ' + erro.message);
      $('ovContinuar').focus();
      return new Promise(resolve => { pg.resolver = resolve; });
    }
    function pgEscolher(escolha) {
      const resolver = pg?.resolver;
      if (!resolver) return;
      pg.resolver = null;
      $('ovPausa').hidden = true;
      $('ovCancelar').hidden = false;('Continuando a clonagem...');
      resolver(escolha);
    }

    // Executa um item. fn(tentativa): tentativa > 0 é repetição e confere o que já foi gravado.
    // Pular (ou parar) devolve o erro para quem chamou registrar no relatório.
    async function pgItem(rotulo, fn, { peso = 1, obrigatorio = false } = {}) {
      if (!pg) return fn(0);
      for (let tentativa = 0; ; tentativa++) {
        pgChecarCancelamento();
        pg.item = rotulo;
        pgRender();
        try {
          if (tentativa && pg.retomar) await pg.retomar();
          const valor = await fn(tentativa);
          pgAvancar(peso);
          return valor;
        } catch (e) {
          if (e.pgParada || e.copCancelada) throw e;
          if (pg.pularTodos && !obrigatorio) { pgAvancar(peso); throw e; }
          const escolha = await pgPausar(rotulo, e, obrigatorio);
          if (escolha === 'continuar') continue;
          if (escolha === 'parar') {
            throw Object.assign(new Error('Parada por você em "' + rotulo + '": ' + e.message), { pgParada: true });
          }
          if (escolha === 'todos') pg.pularTodos = true;
          pgAvancar(peso);
          throw e;
        }
      }
    }

    // Seleciona de novo o cliente de destino (a sessão pode ter sido renovada).
    const pgRetomarCliente = (cliente, envKey) => async () => {
      if (!envSessions[envKey]?.preScoped) await selecionarClientePorId(cliente.id || cliente.valor);
    };

    // ── gravações que conferem, na repetição, o que já existe no destino ──
    async function pgListarFluxos() {
      const r = await fetchRetry(getFluxosUrl());
      const d = await r.json();
      if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
      return extrairArray(d);
    }

    // Cria o fluxo; anteriores = códigos que já existiam (null se não foi possível listar).
    async function pgCriarFluxo(payload, anteriores, tentativa) {
      const cod = f => f.codFluxo ?? f.codigo;
      if (tentativa && anteriores) {
        const criado = (await pgListarFluxos()).find(f => rcNk(f.nome) === rcNk(payload.nome) && !anteriores.has(cod(f)));
        if (criado) return cod(criado);
      }
      const { r, txt } = await iaRequisicaoUnica(ACTO + '/api/Fluxo/Cadastrar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      }, 120000);
      let d; try { d = JSON.parse(txt); } catch (_) { d = { message: txt.slice(0, 200) }; }
      if (!r.ok || d?.result === false) throw new Error('Cadastrar fluxo: ' + (d?.message || 'HTTP ' + r.status));
      if (!d?.data?.codFluxo) throw new Error('Cadastrar fluxo: o ACTO não devolveu o código do fluxo');
      return d.data.codFluxo;
    }

    // Cria o formulário; o nome era livre, então se já existe foi a tentativa anterior.
    async function pgCriarFormulario(dados, tentativa) {
      if (tentativa) {
        const existente = (await formulariosExistentesMapa())[rcNk(dados.nome)];
        if (existente) return existente;
      }
      const cod = await inserirFormularioNoDestino(dados, { timeoutMs: 120000 });
      if (!(Number(cod) > 0)) throw new Error('"' + dados.nome + '": o ACTO não devolveu o código do formulário');
      return cod;
    }

    // Invisibilidades ainda não gravadas no formulário novo.
    async function pgRegrasFaltantes(codForm, regras) {
      const chave = r => [r.codFormularioCampo, r.codFormularioCampoDest, r.valorDeAcao].join('|');
      const gravadas = new Set((await jsonArr(ACTO + '/api/Regra/ObterRegrasFormulario?codFormulario=' + codForm)).map(chave));
      return regras.filter(r => !gravadas.has(chave(r)));
    }

    // Parâmetro de integração já gravado (e o código do mapeamento para os próximos).
    async function pgIntegracaoGravada(codForm, integ, pr) {
      const mp = (await jsonArr(ACTO + '/api/Integracao/pesquisarIntegracoesMapeamento?codFormulario=' + codForm))
        .find(m => rcNk(m.nome) === rcNk(integ.nome));
      if (!mp) return null;
      const params = await jsonArr(ACTO + '/api/Integracao/pesquisarMapeamentosParametroPorIntegracao?codMapeamentoIntegracao='
        + mp.codMapeamentoIntegracao + '&codFormulario=' + codForm + '&codIntegracao=' + (mp.codIntegracao ?? integ.codIntegracao ?? 0));
      return { codMap: mp.codMapeamentoIntegracao,
        parametro: params.some(p => rcNk(p.parametroHttp) === rcNk(pr.parametroHttp) && !p.entrada === !pr.entrada) };
    }

    // Cópia de campo já gravada no fluxo novo.
    async function pgCopiaGravada(codFluxo, copia) {
      const chave = c => [c.etapaFonte, c.nomeFonte, c.etapaDestino, c.nomeDestino].map(rcNk).join('|');
      return (await jsonArr(ACTO + '/api/Fluxo/ObterCopiaCampo?codFluxo=' + codFluxo)).some(c => chave(c) === chave(copia));
    }

    // fechar ou recarregar a aba perde a clonagem pausada: o navegador avisa antes
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('beforeunload', e => { if (pg) { e.preventDefault(); e.returnValue = ''; } });
    }
