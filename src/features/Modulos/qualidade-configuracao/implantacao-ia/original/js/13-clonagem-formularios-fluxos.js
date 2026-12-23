// Implantação IA · clonagem-formularios-fluxos
// Invisibilidades, integrações, ações e condições no clone; novo fluxo.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── INVISIBILIDADES + INTEGRAÇÕES DO FORMULÁRIO (HARs invisibilidade/integração) ──
    // Coleta no formulário ORIGEM: regras de invisibilidade (codRegra 1, com os
    // NOMES dos campos origem/destino) e mapeamentos de integração com seus
    // parâmetros (nome do campo resolvido pelo id na origem).
    // Parâmetro "estrutura JSON" (tipoValor 3) sem conteúdo é apenas o invólucro
    // que o ACTO mantém para agrupar os parâmetros pontuados (Filtro.CPF,
    // Filtro.NOME...): não aponta para campo, não tem valor fixo, configValorEnvio
    // nem regra. Copiado, vira no destino uma linha "Filtro · estrutura JSON"
    // vazia — que o editor nem consegue preencher (o formulário de parâmetro não
    // tem campo de valor para tipoValor 3) e o usuário precisa apagar à mão.
    // Estrutura COM conteúdo continua sendo copiada normalmente.
    function paramEstruturaVazia(pr) {
      if (!pr || (pr.tipoValor ?? 1) !== 3) return false;
      return !String(pr.valorFixo || '').trim()
        && !String(pr.configValorEnvio || '').trim()
        && !String(pr.regra || '').trim()
        && !(pr.codFormularioCampo || 0);
    }

    // Lê invisibilidades e integrações de um formulário.
    async function coletarExtrasFormulario(codFormulario, camposOrigem, opcoes = {}) {
      const ler = opcoes.lerJson || (async url => {
        const r = await fetchRetry(url);
        const d = r.ok ? await r.json() : null;
        if (opcoes.estrito && (!r.ok || d?.result === false)) throw new Error(d?.message || 'HTTP ' + r.status);
        return r.ok ? d : [];
      });
      const nomePorId = {};
      (camposOrigem || []).forEach(c => { nomePorId[String(c.codFormularioCampo)] = c.nome || ''; });
      const extras = { regras: [], integracoes: [], nomesCampos: nomePorId };
      if (opcoes.invis !== false) try {
        const d = await ler(ACTO + '/api/Regra/ObterRegrasFormulario?codFormulario=' + codFormulario, 'invisibilidades do formulário ' + codFormulario);
        extras.regras = extrairArray(d)
          .filter(rg => rg.codRegra === 1)
          .map(rg => ({
            origNome: rg.formularioCampoRegraOrig || nomePorId[String(rg.codFormularioCampo)] || '',
            destNome: rg.formularioCampoRegraDest || nomePorId[String(rg.codFormularioCampoDest)] || '',
            valorDeAcao: rg.valorDeAcao,
            descAcao: rg.descAcao || ''
          }))
          .filter(rg => rg.origNome && rg.destNome);
      } catch (e) {
        if (opcoes.estrito) throw copErroLeitura('as invisibilidades do formulário ' + codFormulario, e);
      }
      if (opcoes.integ !== false) try {
        const d = await ler(ACTO + '/api/Integracao/pesquisarIntegracoesMapeamento?codFormulario=' + codFormulario, 'integrações do formulário ' + codFormulario);
        const maps = extrairArray(d);
        // Parâmetro ligado a campo de SUBFORMULÁRIO traz o ID do filho, que não
        // está entre os campos raiz: os filhos só são lidos se algum aparecer.
        let filhos = null;
        const filhoDe = async id => {
          if (!filhos) {
            filhos = {};
            const subs = [...new Set((camposOrigem || []).map(c => parseInt(c.codFormularioSub, 10)).filter(v => v > 0))];
            for (const sc of subs) {
              try {
                const ds = await ler(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + sc, 'campos do subformulário ' + sc);
                extrairArray(ds).forEach(c => {
                  const k = String(c.codFormularioCampo);
                  if (!filhos[k]) filhos[k] = { nome: c.nome || '', sub: sc };
                });
              } catch (e) { if (e && e.copCancelada) throw e; /* filho sem nome: o parâmetro vira falha relatada */ }
            }
          }
          return filhos[String(id)] || null;
        };
        for (const mp of maps) {
          // os 3 parâmetros são obrigatórios — sem codIntegracao a API devolve
          // lista vazia e a integração é clonada sem nenhum parâmetro
          const dp = await ler(ACTO + '/api/Integracao/pesquisarMapeamentosParametroPorIntegracao?codMapeamentoIntegracao=' +
            mp.codMapeamentoIntegracao + '&codFormulario=' + codFormulario +
            '&codIntegracao=' + (mp.codIntegracao ?? 0), 'parâmetros das integrações do formulário ' + codFormulario);
          const params = [];
          for (const pr of extrairArray(dp)
            .filter(pr => !paramEstruturaVazia(pr))
            .sort((a, b) => (a.ordem || 0) - (b.ordem || 0))) {
            const p = { ...pr, campoNome: pr.codFormularioCampo ? (nomePorId[String(pr.codFormularioCampo)] || '') : '' };
            if (pr.codFormularioCampo && !p.campoNome) {
              const f = await filhoDe(pr.codFormularioCampo);
              if (f) { p.campoNome = f.nome; p.codFormularioSubOrigem = f.sub; }
            }
            params.push(p);
          }
          // nome da INTEGRAÇÃO (não do mapeamento): é por ele que o código é
          // reencontrado em outro cliente/ambiente, onde o código pode diferir
          const nomeInteg = [mp.nomeIntegracao, mp.integracaoNome, mp.integracao]
            .find(v => typeof v === 'string' && v.trim() && !/^[0-9]+$/.test(v.trim())) || '';
          extras.integracoes.push({ nome: mp.nome, codIntegracao: mp.codIntegracao, integracaoNome: nomeInteg,
            tipoExecucao: mp.tipoExecucao || 0, parametros: params });
          await pausa(120);
        }
      } catch (e) {
        if (opcoes.estrito) throw copErroLeitura('as integrações do formulário ' + codFormulario, e);
      }
      return extras;
    }

    // O valorDeAcao de uma invisibilidade é o ID da OPÇÃO no campo de origem.
    // Quando o combobox usa fonte interna (codFonte>0 / codDomProcesso=0), a
    // cópia recria a fonte no destino e as opções ganham IDs novos — o
    // valorDeAcao da origem passa a apontar para nada e a regra nunca dispara.
    // Por isso o valor é reencontrado pela DESCRIÇÃO da opção no campo destino.
    // Em campos ligados a domínio de processo os IDs são globais e o resultado
    // é o mesmo valor. "-1" é o sentinela "Sem Valor" do ACTO e não se remapeia.
    const opcoesCache = {};
    // Opções de um campo (com cache).
    async function opcoesDoCampo(codFormularioCampo) {
      if (opcoesCache[codFormularioCampo]) return opcoesCache[codFormularioCampo];
      let dominios = [];
      try {
        const r = await fetchRetry(ACTO + '/api/Formulario/ObterValorComponete?codFormularioCampo=' + codFormularioCampo);
        const d = await r.json().catch(() => ({}));
        dominios = (d?.data && Array.isArray(d.data.dominios)) ? d.data.dominios : [];
        // fontes internas devolvem id=0 — nesse caso o identificador é o "valor"
        // (mesma normalização do componente de invisibilidade do ACTO)
        if (dominios.some(o => o.id === 0)) dominios = dominios.map(o => ({ ...o, id: o.valor }));
      } catch (_) { /* sem opções — o valor original é mantido */ }
      opcoesCache[codFormularioCampo] = dominios;
      return dominios;
    }

    // Converte o valor de condição para o destino.
    async function remapearValorDeAcao(codCampoOrigemDestino, rg, res) {
      const original = rg.valorDeAcao;
      if (String(original) === '-1' || !rg.descAcao) return original;
      const opcoes = await opcoesDoCampo(codCampoOrigemDestino);
      if (!opcoes.length) return original;
      const alvo = String(rg.descAcao).trim().toUpperCase();
      const hit = opcoes.find(o => String(o.descricao ?? o.nome ?? '').trim().toUpperCase() === alvo);
      if (!hit) {
        res.falhas.push('invisibilidade ' + rg.origNome + '→' + rg.destNome +
          ': opção "' + rg.descAcao + '" não existe no destino (regra criada com o valor da origem)');
        return original;
      }
      return String(hit.id ?? original);
    }

    // Aplica no formulário NOVO: os IDs mudaram, então os campos são
    // remapeados por NOME nos campos do form destino (PesquisarCamposComValor).
    // Invisibilidades: POST Regra/Incluir (array, formato formatarRegraInvisivel).
    // Integrações: POST Integracao/InserirMapeamentoParametro em sequência —
    // a 1ª resposta devolve o codMapeamentoIntegracao novo para as demais.
    async function aplicarExtrasFormulario(extras, novoCodForm, opcoes = {}) {
      const res = { regras: 0, integ: 0, integParams: 0, falhas: [], avisos: [] };
      if (!extras || (!extras.regras.length && !extras.integracoes.length)) return res;
      // invisibilidades e integrações do formulário novo
      const nomeForm = opcoes.nomeForm || 'formulário ' + novoCodForm;
      let camposNovos;
      try {
        camposNovos = await pgItem('Campos de ' + nomeForm, async () => {
          const rc = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + novoCodForm);
          if (!rc.ok && pg) throw new Error('HTTP ' + rc.status);
          return rc.ok ? extrairArray(await rc.json()) : [];
        }, { peso: 0 });
      } catch (e) {
        if (e.pgParada || !pg) throw e;
        res.falhas.push('invisibilidades e integrações de ' + nomeForm + ' (' + e.message + ')');
        return res;
      }
      const nk = s2 => String(s2 || '').trim().toUpperCase();
      const idPorNome = {};
      camposNovos.forEach(c => { idPorNome[nk(c.nome)] = c.codFormularioCampo; });

      // invisibilidades
      const regrasPayload = [];
      for (const rg of extras.regras) {
        const o = idPorNome[nk(rg.origNome)];
        const d = idPorNome[nk(rg.destNome)];
        if (!o || !d) { res.falhas.push('invisibilidade ' + rg.origNome + '→' + rg.destNome + ' (campo não encontrado)'); continue; }
        const valor = await remapearValorDeAcao(o, rg, res);
        regrasPayload.push({
          codFormularioCampo: o,
          codFormularioCampoDest: d,
          codRegra: '1',
          selecionado: true,
          sequencia: 0,
          valorDeAcao: valor,
          descAcao: rg.descAcao
        });
      }
      if (regrasPayload.length) {
        try {
          await pgItem('Invisibilidades (' + regrasPayload.length + ') — ' + nomeForm, async tentativa => {
            const lote = tentativa ? await pgRegrasFaltantes(novoCodForm, regrasPayload) : regrasPayload;
            if (!lote.length) return;
            const r = await fetchRetry(ACTO + '/api/Regra/Incluir', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(lote)
            });
            const d = await r.json().catch(() => ({}));
            if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
          });
          res.regras = regrasPayload.length;
        } catch (e) {
          if (e.pgParada) throw e;
          res.falhas.push('invisibilidades (' + e.message + ')');
        }
        await pausa(200);
      }

      // integrações
      let integs = extras.integracoes;
      if (integs.length && opcoes.resolverIntegracao) {
        let lista = null;
        try {
          const r = await fetchRetry(ACTO + '/api/Integracao/ObterIntegracoesTodas?codFormulario=' + novoCodForm);
          const d = r.ok ? await r.json().catch(() => null) : null;
          if (d && d.result !== false) lista = extrairArray(d);
        } catch (_) { /* sem lista: resolverIntegracaoDestino decide */ }
        integs = [];
        for (const integ of extras.integracoes) {
          const rv = resolverIntegracaoDestino(integ, lista, !!opcoes.crossEnv);
          if (rv.falha) {
            res.falhas.push('integração "' + integ.nome + '": ' + rv.falha + ' — ' +
              (integ.parametros || []).length + ' parâmetro(s) não copiado(s)');
            continue;
          }
          if (rv.aviso) res.avisos.push('integração "' + integ.nome + '": ' + rv.aviso);
          integs.push(String(rv.codIntegracao) === String(integ.codIntegracao) ? integ : { ...integ, codIntegracao: rv.codIntegracao });
        }
      }
      // parâmetros em campo de subformulário: o ID do filho é reencontrado
      // pelo nome dentro do subformulário NOVO (mapaSub); sem mapaSub o
      // subformulário é o mesmo e o ID do filho continua válido
      const filhosNovos = {};
      for (let i = 0; i < integs.length; i++) {
        if (!integs[i].parametros.some(pr => pr.codFormularioSubOrigem)) continue;
        const params = [];
        for (const pr of integs[i].parametros) {
          if (!pr.codFormularioSubOrigem) { params.push(pr); continue; }
          let novo = pr.codFormularioCampo;
          if (opcoes.mapaSub) {
            const subNovo = opcoes.mapaSub[pr.codFormularioSubOrigem];
            novo = 0;
            if (subNovo) {
              if (!filhosNovos[subNovo]) {
                filhosNovos[subNovo] = {};
                try {
                  const rs = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + subNovo);
                  (rs.ok ? extrairArray(await rs.json()) : []).forEach(c => { filhosNovos[subNovo][nk(c.nome)] = c.codFormularioCampo; });
                } catch (_) { /* filho não encontrado vira falha relatada */ }
              }
              novo = filhosNovos[subNovo][nk(pr.campoNome)] || 0;
            }
          }
          params.push({ ...pr, campoDestino: novo });
        }
        integs[i] = { ...integs[i], parametros: params };
      }
      const ri = await clonarIntegracoes(integs, novoCodForm, idPorNome,
        { mapaIds: mapaIdsIntegracao(extras.nomesCampos, idPorNome, integs) });
      res.integ = ri.integ;
      res.integParams = ri.integParams;
      res.falhas.push(...ri.falhas);
      return res;
    }

    // Resumo de invisibilidades/integrações para o relatório final do clone.
    // Aparece também quando NADA foi copiado mas houve falha/aviso — antes
    // só aparecia com regras||integ > 0 e a perda total ficava silenciosa.
    function msgExtrasClone(t) {
      const falhas = t.falhas || [], avisos = t.avisos || [];
      if (!t.regras && !t.integ && !falhas.length && !avisos.length) return '';
      const lista = (arr, max) => arr.slice(0, max).join('\n· ') + (arr.length > max ? '\n· … e mais ' + (arr.length - max) : '');
      return '\n\nInvisibilidades: ' + t.regras + ' · Integrações: ' + t.integ + ' (' + (t.integParams || 0) + ' parâmetros)' +
        (falhas.length ? '\nFalhas:\n· ' + lista(falhas, 15) : ' ✓') +
        (avisos.length ? '\nIntegrações ajustadas no destino:\n· ' + lista(avisos, 15) : '');
    }

    // Escolhe o codIntegracao a usar no destino. lista = ObterIntegracoesTodas
    // do formulário novo ({codIntegracao, nome}); null = não foi possível ler.
    // Devolve { codIntegracao, aviso? } ou { falha } (nunca chuta um código).
    function resolverIntegracaoDestino(integ, lista, crossEnv) {
      const cod = integ.codIntegracao;
      if (!Array.isArray(lista)) {
        return crossEnv
          ? { falha: 'não foi possível ler as integrações do ambiente destino para conferir o código ' + cod }
          : { codIntegracao: cod, aviso: 'lista de integrações do destino indisponível — mantido o código ' + cod + ' da origem; confira no ACTO' };
      }
      const nk = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
      const nomeDe = i => nk(i.nome ?? i.descricao);
      const porCod = lista.find(i => String(i.codIntegracao) === String(cod));
      const porNome = alvo => lista.filter(i => nomeDe(i) === alvo);
      const trocou = c => ({ codIntegracao: c.codIntegracao,
        aviso: 'associada à integração "' + (c.nome ?? c.descricao) + '" do destino (código ' + cod + ' na origem → ' + c.codIntegracao + ' no destino)' });
      const alvo = nk(integ.integracaoNome);
      if (alvo) {
        if (porCod && nomeDe(porCod) === alvo) return { codIntegracao: cod };
        const c = porNome(alvo);
        if (c.length === 1) return trocou(c[0]);
        if (c.length > 1) return { falha: 'há ' + c.length + ' integrações "' + integ.integracaoNome + '" no destino (ambíguo)' };
        if (porCod && !crossEnv) return { codIntegracao: cod, aviso: 'mantido o código ' + cod + ', que no destino se chama "' + (porCod.nome ?? '') + '" — confira' };
        return { falha: 'integração "' + integ.integracaoNome + '" não existe no destino' };
      }
      // sem o nome da integração: no mesmo ambiente o código basta; entre
      // ambientes, procura pelo nome do mapeamento antes de aceitar o código
      if (porCod && !crossEnv) return { codIntegracao: cod };
      const c = porNome(nk(integ.nome));
      if (c.length === 1) return String(c[0].codIntegracao) === String(cod) ? { codIntegracao: cod } : trocou(c[0]);
      if (c.length > 1) return { falha: 'há ' + c.length + ' integrações "' + integ.nome + '" no destino (ambíguo)' };
      if (porCod) return { codIntegracao: cod, aviso: 'mantido o código ' + cod + ' (no destino: "' + (porCod.nome ?? '') + '") — confira se é a mesma integração' };
      return { falha: 'integração de código ' + cod + ' não existe no destino' };
    }

    // ID de campo origem → destino, para as tags "ID<campo>" embutidas em
    // configValorEnvio/regra dos parâmetros (raiz por nome; filhos já resolvidos)
    function mapaIdsIntegracao(nomesCampos, idPorNome, integracoes) {
      const mapa = {};
      if (!idPorNome) return mapa;
      const nk = s => String(s || '').trim().toUpperCase();
      Object.entries(nomesCampos || {}).forEach(([velho, nome]) => {
        const novo = idPorNome[nk(nome)];
        if (novo && String(novo) !== String(velho)) mapa[velho] = novo;
      });
      (integracoes || []).forEach(integ => (integ.parametros || []).forEach(pr => {
        if (pr.campoDestino && pr.codFormularioCampo && String(pr.campoDestino) !== String(pr.codFormularioCampo)) {
          mapa[String(pr.codFormularioCampo)] = pr.campoDestino;
        }
      }));
      return mapa;
    }

    // Recria integrações (com todos os parâmetros) em um formulário destino.
    // O 1º POST vai com codMapeamentoIntegracao=null: o ACTO cria o mapeamento
    // e devolve o código novo, que os demais parâmetros reaproveitam.
    // idPorNome: mapa NOME→codFormularioCampo do destino. Quando omitido, os
    // codFormularioCampo de origem são mantidos (clone dentro do mesmo form).
    // pr.campoDestino (já resolvido) prevalece; opcoes.mapaIds remapeia as
    // tags de campo dentro de configValorEnvio e regra.
    async function clonarIntegracoes(integracoes, codFormDestino, idPorNome, opcoes = {}) {
      const res = { integ: 0, integParams: 0, falhas: [] };
      const nk = s => String(s || '').trim().toUpperCase();
      const mapaIds = opcoes.mapaIds && Object.keys(opcoes.mapaIds).length ? opcoes.mapaIds : null;
      const remap = t => (mapaIds ? iaRemapIdsTexto(t, mapaIds) : t);
      for (const integ of integracoes || []) {
        let codMap = null;
        let criou = false;
        for (const pr of integ.parametros) {
          // invólucro de estrutura JSON sem conteúdo não é replicado (o
          // form-padrao.json da IA e formulários antigos ainda carregam um)
          if (paramEstruturaVazia(pr)) continue;
          let campoNovo = pr.codFormularioCampo || 0;
          if (campoNovo && pr.campoDestino !== undefined) {
            campoNovo = pr.campoDestino || 0;
            if (!campoNovo) { res.falhas.push('integração "' + integ.nome + '": campo de subformulário ' + (pr.campoNome || pr.codFormularioCampo) + ' não encontrado no destino'); continue; }
          } else if (campoNovo && idPorNome) {
            campoNovo = idPorNome[nk(pr.campoNome)] || 0;
            if (!campoNovo) { res.falhas.push('integração "' + integ.nome + '": campo ' + (pr.campoNome || pr.codFormularioCampo) + ' não encontrado'); continue; }
          }
          const payload = {
            codIntegracao: integ.codIntegracao,
            codFormularioCampo: String(campoNovo),
            parametroHttp: pr.parametroHttp || '',
            entrada: pr.entrada ? 1 : 0,
            saida: pr.saida ? 1 : 0,
            integracao: 1,
            codFormulario: String(codFormDestino),
            tipoArray: pr.tipoArray ? 1 : 0,
            parseValor: pr.parseValor ? 1 : 0,
            numerico: pr.numerico ? 1 : 0,
            obrigatorio: pr.obrigatorio ? 1 : 0,
            valorFixo: pr.valorFixo || '',
            codMapeamentoIntegracao: codMap,
            codMapeamentoParametro: null,
            nome: integ.nome,
            configValorEnvio: remap(pr.configValorEnvio || ''),
            tipoExecucao: integ.tipoExecucao ? 1 : 0,
            consultaLike: pr.consultaLike ? 1 : 0,
            gridVisivel: pr.gridVisivel ?? 1,
            vazioSobrescrever: pr.vazioSobrescrever ?? 0,
            ordem: pr.ordem || 1,
            tipoValor: pr.tipoValor ?? 1
          };
          if (pr.regra) payload.regra = remap(pr.regra);
          try {
            await pgItem('Integração ' + integ.nome + ' · ' + (pr.parametroHttp || '?'), async tentativa => {
              if (tentativa) {
                const gravado = await pgIntegracaoGravada(codFormDestino, integ, pr);
                if (gravado) codMap = codMap || gravado.codMap;
                if (gravado?.parametro) return;
              }
              const r = await fetchRetry(ACTO + '/api/Integracao/InserirMapeamentoParametro', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...payload, codMapeamentoIntegracao: codMap })
              });
              const d = await r.json().catch(() => ({}));
              if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
              if (!codMap && d?.data?.codMapeamentoIntegracao) codMap = d.data.codMapeamentoIntegracao;
            });
            res.integParams++;
            criou = true;
            await pausa(200);
          } catch (e) {
            if (e.pgParada) throw e;
            res.falhas.push('integração "' + integ.nome + '" [' + (pr.parametroHttp || '?') + ']: ' + e.message);
          }
        }
        if (criou) res.integ++;
      }
      return res;
    }

    // ── AÇÕES DA ETAPA + CONDIÇÕES (payloads do HAR acoes.har) ──────────────
    // Coleta as ações de cada etapa do fluxo ORIGEM (com regras embutidas) e
    // um mapa codEtapa→nome para remapear destinos por nome no destino.
    async function coletarAcoesOrigem(fluxoId) {
      const ets = (await etapasDoFluxo(fluxoId)).filter(e => e.codEtapa > 0);
      const nomePorCodEtapa = {};
      ets.forEach(e => { nomePorCodEtapa[String(e.codEtapa)] = e.nome; });
      const acoes = [];
      for (const et of ets) {
        const r = await fetchRetry(ACTO + '/api/Etapa/ObterEtapaAcoes?codEtapa=' + et.codEtapa + '&codFluxo=' + fluxoId);
        const linhas = r.ok ? extrairArray(await r.json()) : [];
        // multi-destino: uma linha por destino, agrupadas pelo mesmo codGrupoRegra
        const grupos = {};
        for (const ln of linhas) {
          const g = String(ln.codGrupoRegra || ('semgrupo-' + ln.codAcao + '-' + ln.ordem));
          if (!grupos[g]) {
            grupos[g] = { etapaNome: et.nome, acao: ln, destinos: [], regras: [], regrasVistas: new Set() };
          }
          if (ln.codEtapaDestino) grupos[g].destinos.push(ln.codEtapaDestino);
          (Array.isArray(ln.regras) ? ln.regras : []).forEach(rg => {
            const k = String(rg.codRegra || (rg.codFormularioCampo + '|' + rg.valor + '|' + rg.condicao));
            if (grupos[g].regrasVistas.has(k)) return;
            grupos[g].regrasVistas.add(k);
            grupos[g].regras.push({
              // etapa de ORIGEM do campo (o mesmo formulário pode estar em
              // várias etapas — o codEtapa da regra diz de onde vem o valor)
              etapaOrigemNome: nomePorCodEtapa[String(rg.codEtapa)] || '',
              codFormulario: rg.codFormulario,
              campoNome: rg.formularioCampo?.nome || rg.campo || '',
              valor: rg.valor,
              condicao: rg.condicao ?? 1   // seção OR (agrupamento lógico)
            });
          });
        }
        Object.values(grupos).forEach(g => {
          g.destinos = [...new Set(g.destinos)].map(cod => nomePorCodEtapa[String(cod)] || '').filter(Boolean);
          delete g.regrasVistas;
          acoes.push(g);
        });
        await pausa(120);
      }
      return { acoes, nomePorCodEtapa };
    }

    // Recria as ações no fluxo NOVO: PUT Etapa/AtualizarEtapaAcao (codGrupoRegra
    // 0 → servidor cria o grupo) e depois POST Etapa/InserirEtapaAcoesRegra
    // para cada condição, tudo remapeado por NOME (etapas, formulários, campos).
    async function clonarAcoesNoDestino(coleta, novoCodFluxo, mapFormCod) {
      const etsNovas = (await pgItem('Ações — ler etapas', () => etapasDoFluxo(novoCodFluxo), { peso: 0 })).filter(e => e.codEtapa > 0);
      const codPorNome = {};
      etsNovas.forEach(e => { codPorNome[String(e.nome).trim().toUpperCase()] = e.codEtapa; });
      const nk = s => String(s || '').trim().toUpperCase();
      const camposCache = {};
      const camposDe = async (codFormulario) => {
        if (!camposCache[codFormulario]) {
          const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + codFormulario);
          camposCache[codFormulario] = r.ok ? extrairArray(await r.json()) : [];
        }
        return camposCache[codFormulario];
      };
      const lerAcoes = async codEtapa => {
        const ro = await fetchRetry(ACTO + '/api/Etapa/ObterEtapaAcoes?codEtapa=' + codEtapa + '&codFluxo=' + novoCodFluxo);
        return ro.ok ? extrairArray(await ro.json()) : [];
      };
      const gruposVistos = new Set();
      const criadas = {};   // ações iguais já criadas (etapa|ação|nome), para a repetição não duplicar

      let okAcoes = 0, okRegras = 0;
      const falhas = [];
      for (const [iAcao, item] of coleta.acoes.entries()) {
        const codEtapaNova = codPorNome[nk(item.etapaNome)];
        if (!codEtapaNova) { falhas.push(item.acao.nome + ' (etapa ' + item.etapaNome + ')'); continue; }
        const rotulo = 'Ação ' + (iAcao + 1) + '/' + coleta.acoes.length + ' — ' + item.acao.nome;
        try {
          // destinos REAIS da ação (codEtapaDestino da origem), por nome
          const destinos = item.destinos.map(nome => codPorNome[nk(nome)]).filter(Boolean);
          if (item.destinos.length && destinos.length !== item.destinos.length) {
            falhas.push(item.acao.nome + ' (destino não mapeado: ' + item.destinos.join(', ') + ')');
          }
          const payload = {
            codFluxo: String(novoCodFluxo),
            codEtapa: String(codEtapaNova),
            seqReprovacao: item.acao.seqReprovacao || 0,
            codCliente: 0,
            codAcao: item.acao.codAcao,
            codEtapaSeguinte: 0,
            codGrupoRegra: 0,
            nome: item.acao.nome || '',
            etapaSeguinteFim: item.acao.etapaSeguinteFim || 0,
            regras: [],
            ordem: item.acao.ordem || 0,
            criterio: 0,
            nomeEtapaSeguinte: '',
            etapasDestino: destinos,
            confirmacao: item.acao.confirmacao || 0,
            textoConfirmacao: item.acao.textoConfirmacao || '',
            textoEtapaNaoEncontrada: item.acao.textoEtapaNaoEncontrada || '',
            etapaAcoesIntegracao: []
          };
          const chave = codEtapaNova + '|' + item.acao.codAcao + '|' + nk(item.acao.nome);
          const iguais = linhas => linhas.filter(a => a.codAcao === item.acao.codAcao && nk(a.nome) === nk(item.acao.nome) && a.codGrupoRegra);

          // grupo criado pelo servidor: relê as ações da etapa nova e localiza
          const alvo = await pgItem(rotulo, async tentativa => {
            const jaExiste = tentativa && iguais(await lerAcoes(codEtapaNova)).length > (criadas[chave] || 0);
            if (!jaExiste) {
              const ra = await fetchRetry(ACTO + '/api/Etapa/AtualizarEtapaAcao', {
                method: 'PUT', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
              });
              const da = await ra.json().catch(() => ({}));
              if (!ra.ok || da?.result === false) throw new Error(da?.message || 'HTTP ' + ra.status);
              await pausa(200);
            }
            if (!item.regras.length) return null;
            const candidatas = iguais(await lerAcoes(codEtapaNova));
            const achada = candidatas.find(a => !gruposVistos.has(a.codGrupoRegra)) || candidatas[candidatas.length - 1];
            if (!achada) throw new Error('grupo não localizado p/ condições');
            return achada;
          }, { peso: 2 });
          okAcoes++;
          criadas[chave] = (criadas[chave] || 0) + 1;
          if (!alvo) continue;
          gruposVistos.add(alvo.codGrupoRegra);

          for (const rg of item.regras) {
            // formulário: cod origem → cod novo; campo: por nome no form novo;
            // etapa de ORIGEM do campo: por nome
            const novoForm = mapFormCod[String(rg.codFormulario)];
            const etapaOrigemNova = codPorNome[nk(rg.etapaOrigemNome)];
            if (!novoForm || !etapaOrigemNova) { falhas.push('condição ' + (rg.campoNome || '?') + ' (mapeamento)'); continue; }
            try {
              await pgItem(rotulo + ' · condição ' + (rg.campoNome || '?'), async tentativa => {
                const campoNovo = (await camposDe(novoForm)).find(c => nk(c.nome) === nk(rg.campoNome));
                if (!campoNovo) throw new Error('campo não encontrado');
                if (tentativa) {
                  const gravada = (await lerAcoes(codEtapaNova)).filter(a => a.codGrupoRegra === alvo.codGrupoRegra)
                    .flatMap(a => a.regras || []).some(r => r.codFormularioCampo === campoNovo.codFormularioCampo
                      && String(r.valor) === String(rg.valor) && String(r.condicao) === String(rg.condicao));
                  if (gravada) return;
                }
                const rr = await fetchRetry(ACTO + '/api/Etapa/InserirEtapaAcoesRegra', {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    codRegra: 0,
                    codGrupoRegra: alvo.codGrupoRegra,
                    codFluxo: 0,
                    codEtapa: etapaOrigemNova,
                    codCliente: 0,
                    codAcao: 0,
                    codFormularioCampo: campoNovo.codFormularioCampo,
                    codFormulario: novoForm,
                    valor: rg.valor,
                    codEtapaSeguinte: 0,
                    condicao: rg.condicao   // preserva a seção OR original
                  })
                });
                const dr = await rr.json().catch(() => ({}));
                if (!rr.ok || dr?.result === false) throw new Error(dr?.message || 'HTTP ' + rr.status);
              }, { peso: 0 });
              okRegras++;
              await pausa(200);
            } catch (e) {
              if (e.pgParada) throw e;
              falhas.push('condição ' + (rg.campoNome || '?') + ' (' + e.message + ')');
            }
          }
        } catch (e) {
          if (e.pgParada) throw e;
          falhas.push(item.acao.nome + ' (' + e.message + ')');
        }
      }
      return { okAcoes, okRegras, total: coleta.acoes.length, falhas };
    }

    // cria um formulário via Inserir no cliente ATUAL, retorna codFormulario novo
    // Campo Entidade de Negócio (21) sem codEntidadeNegocio e Subformulário (24)
    // sem codFormularioSub: o Formulario/Inserir recusa o formulário inteiro.
    // O montarPayloadInserir omite o 0 (falsy), então o parâmetro nem vai.
    function campoSemVinculo(c) {
      const t = parseInt(c && c.codCampo, 10);
      if (t === 21) return !(parseInt(c.codEntidadeNegocio, 10) > 0);
      if (t === 24) return !(parseInt(c.codFormularioSub, 10) > 0);
      return false;
    }
    // Escolhas já feitas nesta aba, por cliente: o mesmo campo do cabeçalho
    // se repete em todo formulário do fluxo e não deve perguntar de novo.
    const vinculosEscolhidos = new Map();
    const chaveVinculo = c => [activeEnvKey || '', activeClientIdx, parseInt(c.codCampo, 10),
      String(c.nome || '').trim().toUpperCase()].join('|');
    const propVinculo = c => parseInt(c.codCampo, 10) === 21 ? 'codEntidadeNegocio' : 'codFormularioSub';

    // Reaplica vínculos já escolhidos.
    function aplicarVinculosLembrados(lista) {
      let n = 0;
      for (const c of lista) {
        if (!campoSemVinculo(c)) continue;
        const cod = vinculosEscolhidos.get(chaveVinculo(c));
        if (cod) { c[propVinculo(c)] = cod; n++; }
      }
      return n;
    }

    let _vincResolve = null;
    // Conclui a janela de vínculos.
    function vinculoResolver(ok) {
      if (ok) {
        const sels = Array.from(document.querySelectorAll('#vincLista select'));
        if (sels.some(s => !s.value)) { $('vincStatus').textContent = 'Escolha uma opção para cada campo.'; return; }
      }
      const valores = ok ? Array.from(document.querySelectorAll('#vincLista select')).map(s => parseInt(s.value, 10)) : null;
      $('vinculoModal').classList.remove('on');
      if (_vincResolve) { _vincResolve(valores); _vincResolve = null; }
    }

    // Carrega entidades e subformulários para vínculo.
    async function listarOpcoesVinculo(precisaEnt, precisaSub) {
      const ler = async (url, rotulo) => {
        const r = await fetchRetry(ACTO + url);
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(rotulo + ': ' + (d?.message || 'HTTP ' + r.status));
        return extrairArray(d);
      };
      const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' });
      const [ents, subs] = await Promise.all([
        precisaEnt ? ler('/api/EntidadeNegocio/Obter?ativo=1&filtro=', 'Listar entidades de negócio') : [],
        precisaSub ? ler('/api/Formulario/carregarSubFormularios', 'Listar subformulários') : []
      ]);
      // mesmo filtro do modal de subformulário do editor: só os habilitados
      const flagKey = subs.length ? Object.keys(subs[0]).find(k => /permiteSub|subForm|flgSub/i.test(k)) : null;
      return {
        ents: ents.map(e => ({ cod: parseInt(e.codEntidadeNegocio, 10), nome: String(e.entidadeCmb || e.nome || '') }))
          .filter(e => e.cod > 0).sort(porNome),
        subs: (flagKey ? subs.filter(f => Number(f[flagKey]) > 0) : subs)
          .map(f => ({ cod: parseInt(f.codFormulario, 10), nome: String(f.nome || f.descricao || '') }))
          .filter(f => f.cod > 0).sort(porNome)
      };
    }

    // Abre o combo para cada campo pendente e grava a escolha no próprio
    // campo. Devolve false se o usuário cancelar.
    async function escolherVinculosCampos(nomeForm, pendentes, erroActo) {
      const precisaEnt = pendentes.some(c => parseInt(c.codCampo, 10) === 21);
      const precisaSub = pendentes.some(c => parseInt(c.codCampo, 10) === 24);
      const ops = await listarOpcoesVinculo(precisaEnt, precisaSub);
      if (precisaEnt && !ops.ents.length) throw new Error('nenhuma entidade de negócio ativa neste cliente para vincular ao campo.');
      if (precisaSub && !ops.subs.length) throw new Error('nenhum formulário habilitado como subformulário neste cliente.');
      $('vincMsg').textContent = 'O ACTO recusou o formulário "' + nomeForm + '"'
        + (erroActo ? ' (' + erroActo + ')' : '')
        + '.\nOs campos abaixo precisam saber qual ' + (precisaEnt && precisaSub ? 'entidade de negócio ou subformulário'
          : precisaEnt ? 'entidade de negócio' : 'subformulário') + ' usar. Escolha e a implantação continua.';
      $('vincStatus').textContent = '';
      $('vincLista').innerHTML = pendentes.map((c, i) => {
        const ent = parseInt(c.codCampo, 10) === 21;
        const lista = ent ? ops.ents : ops.subs;
        return `<div>
          <label class="prop-label" for="vincSel${i}">${esc(c.legenda || c.nome || 'Campo')}
            <span style="color:var(--t3);font-weight:400">— ${ent ? 'Entidade de Negócio' : 'Subformulário'}${c.nome ? ' · ' + esc(c.nome) : ''}</span></label>
          <select id="vincSel${i}" class="prop-input" style="width:100%">
            <option value="">Selecione ${ent ? 'a entidade de negócio' : 'o subformulário'}...</option>
            ${lista.map(o => `<option value="${o.cod}">${esc(o.nome || ('#' + o.cod))}</option>`).join('')}
          </select>
        </div>`;
      }).join('');
      $('vinculoModal').classList.add('on');
      const valores = await new Promise(res => { _vincResolve = res; });
      if (!valores) return false;
      pendentes.forEach((c, i) => {
        c[propVinculo(c)] = valores[i];
        vinculosEscolhidos.set(chaveVinculo(c), valores[i]);
      });
      return true;
    }

    // Uma tentativa, incluindo leitura do corpo. Timeout não prova rejeição:
    // o cadastro pode ter sido aceito antes da conexão cair.
    async function iaRequisicaoUnica(url, opts = {}, timeoutMs = 30000) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const r = await fetch(url, { ...opts, signal: ctrl.signal });
        const txt = await r.text();
        return { r, txt };
      } catch (e) {
        throw new Error(ctrl.signal.aborted
          ? 'O ACTO não concluiu a resposta no prazo. Confira o resultado no cadastro antes de retomar.'
          : 'A conexão com o ACTO foi interrompida. Confira o resultado no cadastro antes de retomar.');
      } finally { clearTimeout(timer); }
    }

    // Código numérico válido devolvido pelo ACTO.
    function iaCodigoCadastro(valor) {
      if (!['string', 'number'].includes(typeof valor) || !/^\d+$/.test(String(valor))) return null;
      const cod = Number(valor);
      return Number.isSafeInteger(cod) && cod > 0 ? cod : null;
    }

    // Interpreta a resposta de gravação do ACTO.
    function iaRespostaCadastro(r, txt) {
      let d;
      try { d = JSON.parse(txt); } catch (_) { /* HTML do gateway não é confirmação */ }
      // 408 e 5xx podem vir do gateway depois de o ACTO aceitar a escrita.
      const rejeitado = r.status !== 408 && r.status < 500 && d?.result === false;
      if (rejeitado) throw Object.assign(new Error('O ACTO recusou o cadastro' +
        (r.status >= 400 ? ' (HTTP ' + r.status + ')' : '') + (d.message ? ': ' + String(d.message).slice(0, 200) : '') +
        '. Revise os dados antes de tentar novamente.'), { actoRejeitou: true });
      if (!r.ok || !d || typeof d !== 'object') throw new Error(
        'Não foi possível confirmar o cadastro: a resposta do ACTO está incompleta ou inválida. Consulte o cadastro antes de retomar.');
      return d;
    }

    // Lê dados de cadastro tratando falhas.
    async function iaLerDadosCadastro(url, nome) {
      const acao = 'Use o botão de atualizar/recarregar a consulta para tentar novamente. Suas escolhas foram mantidas.';
      let r, txt;
      try {
        ({ r, txt } = await iaRequisicaoUnica(url, {
          method: 'GET', headers: { Accept: 'application/json', Authorization: 'Bearer ' + sessionStorage.getItem('acto_tok') }
        }));
      } catch (_) { throw Object.assign(new Error('Não foi possível consultar ' + nome + ': falha de conexão ou tempo excedido. ' + acao), { leituraTipo: 'transporte' }); }
      return iaInterpretarLeituraCadastro(r, txt, nome);
    }

    // Valida a resposta de leitura de cadastro.
    function iaInterpretarLeituraCadastro(r, txt, nome) {
      const acao = 'Use o botão de atualizar/recarregar a consulta para tentar novamente. Suas escolhas foram mantidas.';
      if (!r.ok) throw Object.assign(new Error('Não foi possível consultar ' + nome + ' (HTTP ' + r.status + '). ' + acao), { leituraTipo: 'http', status: r.status });
      let d;
      try { d = JSON.parse(txt); } catch (_) { throw Object.assign(new Error('A consulta de ' + nome + ' recebeu uma resposta inválida do ACTO/gateway. ' + acao), { leituraTipo: 'resposta' }); }
      if (!d || typeof d !== 'object' || d.result === false) throw Object.assign(new Error('O ACTO não confirmou a consulta de ' + nome + '. ' + acao), { leituraTipo: 'resposta' });
      return d;
    }

    // Lê uma lista de cadastro.
    async function iaLerListaCadastro(url, nome) {
      const d = await iaLerDadosCadastro(url, nome);
      const lista = Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : null;
      if (!lista) throw new Error('O ACTO não confirmou a lista de ' + nome +
        '. Use o botão de atualizar/recarregar a consulta para tentar novamente. Suas escolhas foram mantidas.');
      return lista;
    }

    // Impede nova criação enquanto há execução pendente.
    function iaRetomadaObrigatoria() {
      if (!iaExecLedger || (!iaExecLedger.executando && iaExecLedger.codFluxo == null && !iaExecLedger.fluxoIncerto)) return false;
      $('iaFluxoModal').classList.add('on');
      $('iaPasso1').style.display = 'none'; $('iaPasso2').style.display = '';
      iaExecutarPlano(true);
      return true;
    }

    // opcoes.timeoutMs (opcional): requisição única com prazo e resposta
    // conferida por iaRespostaCadastro (escritas que não podem repetir às cegas).
    async function inserirFormularioNoDestino(f, opcoes) {
      const semVinculo = c => typeof campoSemVinculo === 'function' && campoSemVinculo(c);
      // Cópia dos campos sem vínculo: a escolha vale para o DESTINO e não pode
      // vazar para o editor/plano de origem (outro cliente, outros códigos).
      const lista = (f.campos || []).map(c => semVinculo(c) ? { ...c } : c);
      const logAtivo = () => typeof $ === 'function' && $('ovLog') && $('ovLog').style.display !== 'none';
      // escolha já feita para o mesmo campo em outro formulário deste fluxo
      if (typeof aplicarVinculosLembrados === 'function') aplicarVinculosLembrados(lista);
      for (let tentativa = 0; ; tentativa++) {
        const payload = montarPayloadInserir(f.nome, f.descricao, lista);
        // form-gen.view.html usa ng-true-value="1": o ACTO exige número, não booleano.
        if (f.permiteSubFormulario === true) payload.formulario.permiteSubFormulario = 1;
        const pedido = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        };
        let r, txt, resp;
        if (opcoes?.timeoutMs) {
          ({ r, txt } = await iaRequisicaoUnica(ACTO + '/api/Formulario/Inserir', pedido, opcoes.timeoutMs));
          try {
            resp = iaRespostaCadastro(r, txt);
            return resp?.data?.codFormulario;
          } catch (e) {
            if (!e.actoRejeitou || !lista.some(semVinculo) || tentativa > 0) throw e;
            try { resp = JSON.parse(txt); } catch { resp = { message: e.message }; }
          }
        } else {
          r = await fetch(ACTO + '/api/Formulario/Inserir', pedido);
          txt = await r.text();
          try { resp = JSON.parse(txt); } catch { resp = { message: txt }; }
          if (r.ok && resp?.result !== false) return resp?.data?.codFormulario || 0;
        }
        const erroActo = String(resp?.message || resp?.error || 'HTTP ' + r.status);
        const pendentes = lista.filter(semVinculo);
        // só pergunta quando há campo sem vínculo; uma rodada por formulário
        // (se recusar de novo com tudo vinculado, a causa é outra)
        if (!pendentes.length || tentativa > 0 || typeof escolherVinculosCampos !== 'function') {
          const erro = new Error('"' + f.nome + '": ' + erroActo);
          erro.actoRejeitou = resp?.result === false || (r.status >= 400 && r.status < 500);
          throw erro;
        }
        if (logAtivo()) iaLog('"' + f.nome + '": ' + pendentes.length + ' campo(s) sem entidade/subformulário — aguardando escolha.', 'aviso');
        let escolheu;
        try { escolheu = await escolherVinculosCampos(f.nome, pendentes, erroActo); }
        catch (e) { throw new Error('"' + f.nome + '": ' + erroActo + ' — ' + e.message); }
        if (!escolheu) throw new Error('"' + f.nome + '": implantação cancelada na escolha de entidade/subformulário (' + erroActo + ').');
        if (logAtivo()) iaLog('Vínculos escolhidos. Tentando "' + f.nome + '" de novo...');
      }
    }

    // ── cópia simples de formulário ──
    async function copiarFormularioParaCliente() {
      let destino, destEnvKey = null;
      if (copCrossEnv) {
        const val = $('copCliente').value;
        const [ek, ci] = val.split(':');
        destEnvKey = ek;
        destino = (envSessions[ek] || {}).clientes?.[parseInt(ci, 10)];
      } else {
        const idx = parseInt($('copCliente').value, 10);
        destino = paramClientes[idx];
      }
      if (!destino) { alert('Selecione o cliente de destino.'); return; }
      const origem = paramClientes[activeClientIdx];
      const origemEnvKey = activeEnvKey;
      const origemToken = localStorage.getItem(SIGA_TOKEN_KEY);
      const nome = $('copNome').value.trim() || formRaw.nome || 'FORMULARIO';
      const copiarEntNeg = !!($('copOptEntNeg') && $('copOptEntNeg').checked);
      $('btnConfirmarCopiar').disabled = true;
      fecharCopiarModal(true);
      let trocouCliente = false;
      let trocouEnv = false;
      try {
        // opções internas e extras precisam ser lidos AINDA no cliente origem
        showOv('Lendo opções de combos/radios...');
        const camposEnvio = JSON.parse(JSON.stringify(campos));
        const hidr = await embutirOpcoesInternas(camposEnvio, { lerJson: iaLerDadosCadastro, interromperFalha: true });
        if (hidr.falhas.length) throw copErroLeitura('as opções do formulário "' + nome +
          '" (campos: ' + hidr.camposFalhos.join(', ') + ')');
        showOv('Lendo invisibilidades/integrações...');
        const extras = formRaw.codFormulario ? await coletarExtrasFormulario(formRaw.codFormulario, campos, { estrito: true, lerJson: iaLerDadosCadastro }) : null;
        // A escolha vale para ambos os destinos, sempre numa cópia do editor.
        let avisosSan = [];
        let subformsColeta = {};
        let entNegRemovidos = [];
        {
          showOv('Preparando campos e subformulários para o destino...');
          const coleta = await sanitizarCamposCrossEnv(camposEnvio, null, {
            crossEnv: !!destEnvKey,
            extras: { estrito: true },
            copiarEntidadeNegocio: copiarEntNeg,
            subformMode: $('copOptSubform') ? $('copOptSubform').value : 'migrar',
            entNegRemovidos,
            formNome: formRaw?.nome || nome,
            etapas: []
          });
          avisosSan = coleta.avisos;
          subformsColeta = coleta.subforms;
        }
        // A seleção pode ser aplicada no servidor mesmo se perdermos a resposta.
        await capturarEntidadesOrigemClone([camposEnvio, ...Object.values(subformsColeta).map(s => s.campos)]);
        trocouCliente = true;
        // Se cross-env, troca o ambiente antes de trocar o cliente
        if (destEnvKey) {
          showOv('Trocando para ambiente ' + (ACTO_ENVS[destEnvKey] || {}).label + '...');
          const sess = envSessions[destEnvKey];
          activeEnvKey = destEnvKey;
          ACTO = getBackend(); FLUXOS_URL = getFluxosUrl();
          localStorage.setItem(SIGA_TOKEN_KEY, sess.token);
          sessionStorage.setItem('acto_tok', sess.token);
          sessionStorage.setItem('acto_envKey', destEnvKey);
          trocouEnv = true;
          if (!sess.preScoped) {
            showOv('Trocando para o cliente "' + destino.chave + '"...');
            await selecionarClientePorId(destino.id || destino.valor);
          }
        } else {
          showOv('Trocando para o cliente "' + destino.chave + '"...');
          await selecionarClientePorId(destino.id || destino.valor);
        }
        // Entidades de negócio: uma modal por campo, já com o catálogo do DESTINO
        avisosSan.push(...await resolverEntidadesNegocioClone([
          { formulario: formRaw?.nome || nome, campos: camposEnvio },
          ...Object.values(subformsColeta).map(s => ({ formulario: (s.nome || 'subformulário') + ' (subformulário)', campos: s.campos }))
        ]));
        showOv('Verificando nomes no destino...');
        const nomesUsados = await nomesFormulariosExistentes();
        // Cria os subformulários coletados e remapeia os vínculos
        const opcoesInteg = { resolverIntegracao: true, crossEnv: !!destEnvKey };
        let mapaSubForm = {};
        if (Object.keys(subformsColeta).length) {
          const mapaSub = await criarSubformsNoDestino(subformsColeta, nomesUsados, avisosSan, opcoesInteg);
          remapearSubforms(camposEnvio, mapaSub);
          mapaSubForm = mapaSub;
        }
        const nomeFinal = nomeDisponivel(nome, nomesUsados);
        showOv('Criando "' + nomeFinal + '" em "' + destino.chave + '"...');
        const cod = await inserirFormularioNoDestino({ nome: nomeFinal, descricao: formRaw.descricao, campos: camposEnvio });
        let extrasMsg = '';
        if (avisosSan.length) extrasMsg += '\n\nAjustes para o destino:\n· ' + avisosSan.join('\n· ');
        extrasMsg += formatarMsgEntNegRemovidos(entNegRemovidos);
        if (extras && (extras.regras.length || extras.integracoes.length)) {
          showOv('Copiando invisibilidades/integrações...');
          const ex = await aplicarExtrasFormulario(extras, cod, { ...opcoesInteg, mapaSub: mapaSubForm });
          extrasMsg += msgExtrasClone(ex);
        }
        // Consumos: o Inserir criou o campo vazio; troca os IDs do próprio
        // formulário (as tags de outros formulários dependem do fluxo destino)
        let consumosItens = [];
        const consumosForms = [{ formulario: nomeFinal, campos: camposEnvio }];
        const paresIds = [{ campos: camposEnvio, cod }];
        Object.entries(subformsColeta).forEach(([codSub, sf]) => {
          consumosForms.push({ formulario: sf.nomeDestino || sf.nome, campos: sf.campos });
          paresIds.push({ campos: sf.campos, cod: mapaSubForm[codSub] });
        });
        if (csConsumosComConteudo(consumosForms).length) {
          showOv('Preparando conteúdo dos campos Consumos...');
          try { consumosItens = await csPrepararConsumosClone(consumosForms, paresIds); }
          catch (_) { consumosItens = csConsumosComConteudo(consumosForms).map(it => ({ ...it, semPar: [] })); }
          extrasMsg += csMsgClone(consumosItens);
        }
        hideOv();
        alert('✓ Formulário "' + nomeFinal + '" criado em "' + destino.chave + '" (cod ' + cod + ').' + extrasMsg);
        abrirConsumosPendentesModal(consumosItens, 'Formulário copiado sem fluxo: cole o conteúdo depois de vinculá-lo a um fluxo em "'
          + destino.chave + '"; tags de campos de outros formulários precisam ser refeitas nesse fluxo.');
      } catch (e) {
        hideOv();
        alert((e.copCancelada ? '' : 'Erro ao copiar: ') + e.message);
        if (!trocouCliente && !trocouEnv) $('copiarModal').classList.add('on');
      } finally {
        if (trocouEnv) {
          activeEnvKey = origemEnvKey;
          ACTO = getBackend(); FLUXOS_URL = getFluxosUrl();
          localStorage.setItem(SIGA_TOKEN_KEY, origemToken);
          sessionStorage.setItem('acto_tok', origemToken);
          sessionStorage.setItem('acto_envKey', origemEnvKey);
        }
        if (trocouCliente && !trocouEnv) await voltarClienteOrigem(origem);
        $('btnConfirmarCopiar').disabled = false;
      }
    }

    // Volta ao cliente de origem após a cópia.
    async function voltarClienteOrigem(origem) {
      try {
        showOv('Voltando ao cliente "' + origem.chave + '"...');
        await selecionarClientePorId(origem.id || origem.valor);
      } catch (_) {
        alert('Atenção: não foi possível voltar ao cliente original — selecione-o novamente pelo botão de clientes.');
      }
      hideOv();
    }

    // ── clone de fluxo, passo 1: coleta na origem, troca e lista serviços ──
    let copDestEnvKey = null;
    let copOrigemEnvKey = null;
    let copOrigemToken = null;

    // Passo 1 do clone: coleta na origem e troca para o destino.
    async function avancarCopiaFluxo() {
      let destEnvKey = null;
      if (copCrossEnv) {
        const val = $('copCliente').value;
        const [ek, ci] = val.split(':');
        destEnvKey = ek;
        copDestino = (envSessions[ek] || {}).clientes?.[parseInt(ci, 10)];
      } else {
        const idx = parseInt($('copCliente').value, 10);
        copDestino = paramClientes[idx];
      }
      if (!copDestino) { alert('Selecione o cliente de destino.'); return; }
      if (!$('copNomeFluxo').value.trim()) { alert('Informe o nome do fluxo no destino.'); return; }
      const fluxoId = selFluxo?.codFluxo || selFluxo?.codigo;
      if (!fluxoId) { alert('Fluxo de origem não identificado.'); return; }
      copDestEnvKey = destEnvKey;
      copRelatorio = rcNovo();
      copOrigemEnvKey = activeEnvKey;
      copOrigemToken = localStorage.getItem(SIGA_TOKEN_KEY);
      // o que clonar (lido no passo 1, aplicado no passo 2 já no destino)
      copOpts = {
        forms: $('copOptForms').checked,
        invis: $('copOptInvis').checked,
        integ: $('copOptInteg').checked,
        copias: $('copOptCopias').checked,
        acoes: $('copOptAcoes').checked,
        alertas: $('copOptAlertas').checked,
        eventos: $('copOptEventos').checked,
        pdf: $('copOptPdf').checked,
        entNeg: !!($('copOptEntNeg') && $('copOptEntNeg').checked),
        subformMode: $('copOptSubform') ? $('copOptSubform').value : 'migrar'
      };

      $('btnConfirmarCopiar').disabled = true;
      let tentouTrocarCliente = false;
      try {
        // etapas OFICIAIS do fluxo de origem (Fluxo/Pesquisar — o fluxograma
        // pode omitir etapas)
        const nForms = copOpts.forms ? new Set(etapas.filter(e => e.codFormulario > 0).map(e => e.codFormulario)).size : 0;
        ckInicio([
          { id: 'r-etapas', rotulo: 'Ler as etapas do fluxo de origem' },
          { id: 'r-forms', rotulo: 'Ler os formulários (' + nForms + ')' },
          { id: 'r-prep', rotulo: 'Preparar campos e subformulários' },
          { id: 'r-config', rotulo: 'Ler ações, cópias, alertas e PDF' },
          { id: 'r-retrato', rotulo: 'Guardar a origem para conferir no final' },
          { id: 'r-destino', rotulo: 'Acessar o destino e listar os serviços' }
        ], 'Leitura da origem iniciada');
        pgIniciar({ 'r-etapas': 1, 'r-forms': 2 * nForms || 1, 'r-prep': 3, 'r-config': 4, 'r-retrato': 4, 'r-destino': 2 });
        ckPasso('r-etapas', 'atual');
        showOv('Lendo etapas do fluxo de origem...');
        const etapasOrigem = await pgItem('Leitura das etapas', () => etapasDoFluxo(fluxoId), { obrigatorio: true });
        copEtapasOrigem = etapasOrigem.map(e => e.nome);
        if (!copEtapasOrigem.length) copEtapasOrigem = ['ABERTURA'];
        ckPasso('r-forms', 'atual');

        // formulários da origem (com a etapa a que pertencem)
        copFormsOrigem = [];
        const copPorCodOrigem = {};
        const copSnapshots = new Map();
        if (copOpts.forms) {
          for (const e of etapas) {
            if (!(e.codFormulario > 0)) continue;
            if (copPorCodOrigem[e.codFormulario]) {
              if (e.nomeEtapa) copPorCodOrigem[e.codFormulario].etapas.push(e.nomeEtapa);
              continue;
            }
            showOv('Lendo formulário ' + e.codFormulario + ' na origem...');
            const f = await pgItem('Leitura ' + (copFormsOrigem.length + 1) + '/' + nForms + ' — formulário ' + (e.nome || e.codFormulario),
              () => copLerFormularioOrigem(e.codFormulario, e.nome, copOpts, copSnapshots), { peso: 2, obrigatorio: true });
            f.etapas = e.nomeEtapa ? [e.nomeEtapa] : [];
            f.codOrigem = e.codFormulario;
            copPorCodOrigem[e.codFormulario] = f;
            copFormsOrigem.push(f);
          }
          copJuntarEtapas(copFormsOrigem, etapasOrigem);
        }

        // Mesmas opções nos dois caminhos; domínio compartilhado é preservado
        // quando apenas o cliente muda.
        ckPasso('r-prep', 'atual');
        copAvisosSan = [];
        copSubformsOrigem = {};
        copEntNegRemovidos = [];
        if (copFormsOrigem.length) {
          showOv('Preparando campos e subformulários para o destino...');
          await pgItem('Preparar campos e subformulários', async tentativa => {
            // na repetição, parte de novo da leitura original (os campos são alterados abaixo)
            if (tentativa) for (const f of copFormsOrigem) f.campos = (await copLerFormularioOrigem(f.codOrigem, f.nome, copOpts, copSnapshots)).campos;
            const coleta = { avisos: [], subforms: {}, formulariosOrigem: copSnapshots };
            copEntNegRemovidos = [];
            for (const f of copFormsOrigem) {
              const antes = coleta.avisos.length;
              await sanitizarCamposCrossEnv(f.campos, coleta, {
                crossEnv: !!copDestEnvKey,
                extras: { ...copOpts, estrito: true },
                copiarEntidadeNegocio: copOpts.entNeg,
                subformMode: copOpts.subformMode || 'migrar',
                entNegRemovidos: copEntNegRemovidos,
                formNome: f.nome,
                etapas: f.etapas || []
              });
              for (let i = antes; i < coleta.avisos.length; i++) coleta.avisos[i] = f.nome + ' — ' + coleta.avisos[i];
            }
            copAvisosSan = coleta.avisos;
            copSubformsOrigem = coleta.subforms;
          }, { peso: 3, obrigatorio: true });
        }

        // ações das etapas (com condições) — coletadas antes de trocar de cliente
        ckPasso('r-config', 'atual');
        copAcoesColeta = null;
        if (copOpts.acoes) {
          showOv('Lendo ações das etapas da origem...');
          try { copAcoesColeta = await pgItem('Leitura das ações', () => coletarAcoesOrigem(fluxoId)); }
          catch (e) {
            if (e.pgParada) throw e;
            rcFalha(copRelatorio, 'Ações', 'leitura das ações na origem', e.message, 'Configure as ações manualmente no ACTO.');
          }
        }

        // cópias de campo do fluxo origem (apenas as internas ao fluxo)
        copCopiasOrigem = [];
        if (copOpts.forms && copOpts.copias) {
          showOv('Lendo cópias de campo da origem...');
          try {
            const todas = await pgItem('Leitura das cópias de campo',
              () => jsonArr(ACTO + '/api/Fluxo/ObterCopiaCampo?codFluxo=' + fluxoId));
            copCopiasOrigem = todas.filter(c =>
              String(c.codFluxoFonte) === String(fluxoId) && String(c.codFluxoDestino) === String(fluxoId));
          } catch (e) {
            if (e.pgParada) throw e;
            copCopiasOrigem = [];
            rcFalha(copRelatorio, 'Cópias de campo', 'leitura das cópias na origem', e.message, 'Configure as cópias de campo no destino.');
          }
        }

        // alertas e eventos (coletados na origem, recriados no destino com os IDs novos)
        copAlertasOrigem = { alertas: [], eventos: [], falhas: [] };
        if (copOpts.alertas || copOpts.eventos) {
          showOv('Lendo alertas e eventos do fluxo de origem...');
          copAlertasOrigem = await coletarAlertasEventos(fluxoId, copOpts);
        }

        // Etapa PDF (layout por etapa + caixas de texto), coletada na origem
        copPdfOrigem = { layouts: [], caixas: [], campos: [] };
        if (copOpts.pdf) {
          showOv('Lendo Etapa PDF do fluxo de origem...');
          try {
            copPdfOrigem = await pgItem('Leitura da Etapa PDF', () => coletarEtapaPdfFluxo(fluxoId));
            rcFalhas(copRelatorio, 'Etapa PDF', copPdfOrigem.falhas);
          } catch (e) {
            if (e.pgParada) throw e;
            copPdfOrigem = { layouts: [], caixas: [], campos: [] };
            rcFalha(copRelatorio, 'Etapa PDF', 'leitura da Etapa PDF na origem', e.message, 'Configure pelo botão PDF da etapa.');
          }
        }

        await capturarEntidadesOrigemClone([...copFormsOrigem.map(f => f.campos), ...Object.values(copSubformsOrigem).map(s => s.campos)]);
        ckPasso('r-retrato', 'atual');
        showOv('Guardando os dados da origem para conferir no final...');
        copOrigemRetrato = await rcLerOrigem(fluxoId, copSnapshots, copOpts, copRelatorio);
        // troca para o destino e busca os serviços disponíveis LÁ
        // Se cross-env, troca o ambiente antes de selecionar o cliente
        ckPasso('r-destino', 'atual');
        tentouTrocarCliente = true;
        if (copDestEnvKey) {
          showOv('Trocando para ambiente ' + (ACTO_ENVS[copDestEnvKey] || {}).label + '...');
          const sess = envSessions[copDestEnvKey];
          activeEnvKey = copDestEnvKey;
          ACTO = getBackend(); FLUXOS_URL = getFluxosUrl();
          localStorage.setItem(SIGA_TOKEN_KEY, sess.token);
          sessionStorage.setItem('acto_tok', sess.token);
          sessionStorage.setItem('acto_envKey', copDestEnvKey);
        }
        showOv('Trocando para "' + copDestino.chave + '"...');
        await pgItem('Acesso ao cliente de destino', pgRetomarCliente(copDestino, copDestEnvKey || activeEnvKey), { obrigatorio: true });
        showOv('Buscando serviços em "' + copDestino.chave + '"...');
        catPastasCtx = 'destino:' + (copDestEnvKey || activeEnvKey || '') + ':' + String(copDestino.id || copDestino.valor || '');
        const atuais = await pgItem('Serviços do destino', () => carregarServicosLivres(), { obrigatorio: true });
        const selecao = mesclarServicosRecarregados(copServicosDestino, atuais);
        copServicosDestino = selecao.lista;
        if (selecao.sumiram.length) {
          throw new Error('o serviço escolhido não está mais livre no destino: ' + selecao.sumiram.join(', ') + '. Escolha outro.');
        }
        pgChecarCancelamento();
        hideOv();
        return true;
      } catch (e) {
        hideOv();
        catPastasCtx = '';
        alert(e.pgParada ? e.message + ' Nada foi gravado.' : (e.copCancelada ? '' : 'Erro: ') + e.message);
        if (tentouTrocarCliente) {
          await copVoltarOrigem();
          if (!e.pgParada) fecharCopiarModal(true);
        }
      } finally {
        pgFim();
        ckFim();
        $('btnConfirmarCopiar').disabled = false;
      }
    }

    // Lista os serviços do destino.
    function renderServicosDestino(filtro) {
      const q = norm(filtro || '');
      // os selecionados continuam visíveis, para nada ficar escolhido sem aparecer
      const lista = copServicosDestino.filter(s => s.checked || !q || norm(s.nome || s.descricao || '').includes(q));
      $('copServLista').innerHTML = lista.slice(0, 300).map(s =>
        `<option value="${esc(String(s.codCatalogo))}"${s.checked ? ' selected' : ''}>${esc(s.nome || '?')} (${esc(String(s.codCatalogo))})</option>`).join('')
        || '<option value="" disabled>Nenhum serviço livre encontrado</option>';
    }

    // Guarda na lista o que está selecionado na tela.
    function copMarcarServicos() {
      for (const o of $('copServLista').options) {
        const s = copServicosDestino.find(x => String(x.codCatalogo) === o.value);
        if (s) s.checked = o.selected;
      }
    }

    // Filtra os serviços do destino.
    function filtrarServicosDestino() { renderServicosDestino($('copServBusca').value); }

    // ── clone de fluxo, passo 2: Cadastrar + Inserir formulários + vincular ──
    // Passos da checklist do véu, na ordem em que os executores os percorrem.
    function passosCloneFluxo(o) {
      const p = [{ id: 'fluxo', rotulo: 'Criar fluxo "' + o.nomeFluxo + '" (' + o.nEtapas + ' etapa(s)) vinculado a ' + o.nServicos + ' serviço(s)' }];
      if (o.forms.length || o.subforms) p.push({ id: 'nomes', rotulo: 'Verificar nomes de formulários existentes' });
      if (o.subforms) p.push({ id: 'subs', rotulo: 'Criar subformulários (' + o.subforms + ') com invisibilidades/integrações' });
      o.forms.forEach((f, i) => {
        p.push({ id: 'form' + i, rotulo: 'Formulário "' + f.nome + '": criar com campos' });
        const n = (o.opts.invis ? (f.extras?.regras?.length || 0) : 0) + (o.opts.integ ? (f.extras?.integracoes?.length || 0) : 0);
        if (n) p.push({ id: 'extras' + i, rotulo: 'Formulário "' + f.nome + '": invisibilidades e integrações' });
      });
      if (o.forms.some(f => (f.etapas || []).length)) p.push({ id: 'vinc', rotulo: 'Vincular formulários às etapas' });
      if (o.copias) p.push({ id: 'copias', rotulo: 'Cópias de campo (' + o.copias + ')' });
      if (o.acoes) p.push({ id: 'acoes', rotulo: 'Ações das etapas com condições (' + o.acoes + ')' });
      if (o.alertas) p.push({ id: 'alertas', rotulo: 'Alertas (' + o.alertas + ')' });
      if (o.eventos) p.push({ id: 'eventos', rotulo: 'Eventos (' + o.eventos + ')' });
      if (o.pdf) p.push({ id: 'pdf', rotulo: 'Etapa PDF (' + o.pdf + ' item(ns): layouts e caixas de texto)' });
      if (o.estruturas) p.push({ id: 'estrut', rotulo: 'Estruturas das etapas (' + o.estruturas + ')' });
      if (o.consumos) p.push({ id: 'consumos', rotulo: 'Consumos: preparar conteúdo com os IDs do fluxo novo (' + o.consumos + ')' });
      if (o.conferir) p.push({ id: 'conferir', rotulo: 'Conferir o clone: comparar o destino com a origem' });
      return p;
    }
    // estado final de um passo que pode terminar com falhas parciais
    function ckResultado(id, falhas, detalheOk) {
      const n = (falhas || []).length;
      ckPasso(id, n ? 'aviso' : 'ok', n ? n + ' falha(s) — veja o relatório final' : (detalheOk || ''));
    }

    // Passo 2 do clone: cria fluxo e formulários no destino.
    async function criarFluxoNoDestino() {
      const nomeFluxo = $('copNomeFluxo').value.trim();
      let servicos, servicoCriadoAgora = null;
      if (catModoNovo('cpd')) {
        let dadosSv;
        try { dadosSv = catLerNovoServico('cpd'); } catch (e) { $('cpdStatus').textContent = e.message; return; }
        if (!(await confirmarAsync('Criar no catálogo de "' + copDestino.chave + '" o serviço "' + dadosSv.nome + '" (entidade "'
          + dadosSv.entidade + '", pasta "' + dadosSv.pasta + '") e, em seguida, o fluxo "' + nomeFluxo + '"?', 'Criar serviço e fluxo no destino'))) return;
        $('btnConfirmarCopiar').disabled = true;
        $('cpdStatus').textContent = 'Criando serviço no catálogo de "' + copDestino.chave + '"...';
        showOv('Criando serviço "' + dadosSv.nome + '" em "' + copDestino.chave + '"...');
        let sv;
        try {
          sv = await criarServicoCatalogo(dadosSv);
        } catch (e) {
          $('cpdStatus').textContent = e.message;
          return;
        } finally {
          hideOv();
          $('btnConfirmarCopiar').disabled = false;
        }
        // Adota o serviço criado: se o fluxo falhar, ele reaparece como
        // "existente" (sem fluxo) e não é recriado numa nova tentativa.
        copServicosDestino.forEach(s => delete s.checked);
        let adotado = copServicosDestino.find(s => String(s.codCatalogo) === String(sv.codCatalogo));
        if (!adotado) { adotado = sv; copServicosDestino.unshift(sv); }
        adotado.checked = true;
        servicoCriadoAgora = adotado;
        $('copServBusca').value = '';
        renderServicosDestino('');
        catModoServico('cpd', 'existente');
        $('cpdStatus').textContent = '✓ Serviço criado (cód ' + sv.codCatalogo + '). Criando o fluxo...';
      }
      servicos = copServicosDestino.filter(s => s.checked);
      if (!servicos.length) { $('cpdStatus').textContent = 'Selecione pelo menos um serviço do cliente destino ou crie um novo.'; return; }
      const origem = paramClientes[activeClientIdx];
      const nomesForms = copNomesEscolhidos('cop');
      $('btnConfirmarCopiar').disabled = true;
      fecharCopiarModal(true);
      const rel = copRelatorio || rcNovo();
      const titulo = 'Clonagem de "' + nomeFluxo + '" para "' + copDestino.chave + '"'
        + (copDestEnvKey ? ' (' + ((ACTO_ENVS[copDestEnvKey] || {}).label || copDestEnvKey) + ')' : '');
      let mostrarRelatorio = false, consumosItens = [];
      try {
        // Entidades de negócio: uma modal por campo, ANTES de gravar qualquer coisa no destino
        copAvisosSan.push(...await resolverEntidadesNegocioClone([
          ...copFormsOrigem.map(f => ({ formulario: f.nome, campos: f.campos })),
          ...Object.values(copSubformsOrigem).map(s => ({ formulario: (s.nome || 'subformulário') + ' (subformulário)', campos: s.campos }))
        ]));
        ckInicio(passosCloneFluxo({
          nomeFluxo, nEtapas: copEtapasOrigem.length, nServicos: servicos.length,
          subforms: Object.keys(copSubformsOrigem).length, forms: copFormsOrigem, opts: copOpts,
          copias: copCopiasOrigem.length, acoes: copAcoesColeta?.acoes?.length || 0,
          alertas: copAlertasOrigem.alertas.length, eventos: copAlertasOrigem.eventos.length,
          pdf: copPdfOrigem.layouts.length + copPdfOrigem.caixas.length,
          consumos: csConsumosComConteudo([...copFormsOrigem, ...Object.values(copSubformsOrigem)]
            .map(f => ({ formulario: f.nome, campos: f.campos }))).length,
          conferir: !!copOrigemRetrato
        }), 'Clonagem do fluxo iniciada');
        pgIniciar(pgPesosClone({
          forms: copFormsOrigem, subforms: Object.keys(copSubformsOrigem).length, nEtapas: copEtapasOrigem.length,
          copias: copCopiasOrigem.length, acoes: copAcoesColeta?.acoes?.length || 0,
          alertas: copAlertasOrigem.alertas.length, eventos: copAlertasOrigem.eventos.length,
          pdf: copPdfOrigem.layouts.length + copPdfOrigem.caixas.length
        }), pgRetomarCliente(copDestino, copDestEnvKey || activeEnvKey));
        // 1) cria o fluxo com as etapas da origem (payload do HAR NOVO FLUXO)
        ckPasso('fluxo', 'atual');
        showOv('Criando fluxo "' + nomeFluxo + '" em "' + copDestino.chave + '"...');
        const payloadFluxo = {
          codFluxo: 0,
          codServico: 0,
          ativo: 0,
          etapas: copEtapasOrigem.map((nome, i) => ({
            nome, nomeGrupo: '', codFormulario: '', codFluxoEtapa: '', tipo: 0,
            flgCancSolic: '', flgObrigDefLocal: '', flgEtapaAntUsuario: 0,
            sequencia: i + 1, invisivel: 0, tempo: '',
            GruposAdm: [], GruposExe: [], EtapaAcoes: [],
            estruturasAdm: [], estruturasExe: [], ok: false, id: -(i + 1)
          })),
          servicos: servicos.map(s => ({ ...s, checked: true })),
          campoCopia: [],
          nome: nomeFluxo,
          descricao: selFluxo?.descricao || nomeFluxo
        };
        const fluxosAntes = await pgListarFluxos().then(l => new Set(l.map(f => f.codFluxo ?? f.codigo)), () => null);
        const novoCodFluxo = await pgItem('Fluxo — ' + nomeFluxo,
          tentativa => pgCriarFluxo(payloadFluxo, fluxosAntes, tentativa), { peso: 2, obrigatorio: true });
        ckPasso('fluxo', 'ok', 'cod ' + novoCodFluxo);
        rel.resumo.push('Fluxo "' + nomeFluxo + '" (cód ' + novoCodFluxo + ') com ' + copEtapasOrigem.length + ' etapa(s)');

        // 2) cria os formulários no destino — se o nome já existir lá,
        // ganha sufixo ' - COPIA', ' - COPIA 2', 3…
        ckPasso('nomes', 'atual');
        showOv('Verificando nomes de formulários no destino...');
        const nomesUsados = await pgItem('Nomes de formulários no destino', () => nomesFormulariosExistentes(), { obrigatorio: true });
        // Cria os subformulários coletados na origem e remapeia os vínculos
        let mapaSub = {};
        const opcoesInteg = { resolverIntegracao: true, crossEnv: !!copDestEnvKey, relatorio: rel };
        const consumosForms = [], paresIds = [];   // Consumos: conteúdo e mapa de IDs (passo 8)
        if (Object.keys(copSubformsOrigem).length) {
          ckPasso('subs', 'atual');
          mapaSub = await criarSubformsNoDestino(copSubformsOrigem, nomesUsados, copAvisosSan, opcoesInteg);
          for (const f of copFormsOrigem) remapearSubforms(f.campos, mapaSub);
          Object.entries(copSubformsOrigem).forEach(([codSub, sf]) => {
            if (!mapaSub[codSub]) return;
            consumosForms.push({ formulario: sf.nomeDestino || sf.nome, campos: sf.campos });
            paresIds.push({ campos: sf.campos, cod: mapaSub[codSub] });
          });
        }
        const criados = [];
        const formPorEtapa = {};
        const mapFormCod = {};   // cod origem → cod novo (p/ ações/condições)
        const exTotais = { regras: 0, integ: 0, integParams: 0, falhas: [], avisos: [] };
        for (const [iForm, f] of copFormsOrigem.entries()) {
          // Um formulário pode também ser dependência de outra etapa: não o
          // inserir nem copiar seus extras uma segunda vez.
          const jaCriadoSub = mapaSub[f.codOrigem];
          const nomeNovo = jaCriadoSub ? copSubformsOrigem[f.codOrigem].nomeDestino : copNomeNovoFormulario(f, nomesForms, nomeFluxo, nomesUsados);
          ckPasso('form' + iForm, 'atual');
          showOv('Criando formulário "' + nomeNovo + '"...');
          let cod = jaCriadoSub;
          if (!cod) {
            try {
              cod = await pgItem('Formulário ' + (iForm + 1) + '/' + copFormsOrigem.length + ' — ' + nomeNovo,
                tentativa => pgCriarFormulario({ nome: nomeNovo, descricao: f.descricao, campos: f.campos }, tentativa), { peso: 4 });
            } catch (e) {
              if (e.pgParada || e.copCancelada) throw e;
              rcFalha(rel, 'Formulários', f.nome, e.message);
              ckPasso('form' + iForm, 'falha', e.message);
              ckPasso('extras' + iForm, 'falha', 'formulário não criado');
              continue;
            }
          }
          ckPasso('form' + iForm, 'ok', (jaCriadoSub ? 'já criado como subformulário' : nomeNovo) + ' (cod ' + cod + ')');
          criados.push(f.nome + (nomeNovo !== f.nome ? ' → ' + nomeNovo : '') + ' (cod ' + cod + ')');
          rel.resumo.push('Formulário: ' + criados[criados.length - 1]);
          if (!jaCriadoSub) {
            consumosForms.push({ formulario: nomeNovo, campos: f.campos });
            paresIds.push({ campos: f.campos, cod });
          }
          if (f.codOrigem) mapFormCod[String(f.codOrigem)] = cod;
          (f.etapas || []).forEach(nomeEt => { if (!formPorEtapa[nomeEt]) formPorEtapa[nomeEt] = cod; });
          // invisibilidades/integrações filtradas conforme as opções do passo 1
          const extrasSel = f.extras ? {
            regras: copOpts.invis ? f.extras.regras : [],
            integracoes: copOpts.integ ? f.extras.integracoes : [],
            nomesCampos: f.extras.nomesCampos
          } : null;
          if (!jaCriadoSub && extrasSel && (extrasSel.regras.length || extrasSel.integracoes.length)) {
            ckPasso('extras' + iForm, 'atual');
            showOv('Copiando invisibilidades/integrações de "' + nomeNovo + '"...');
            const ex = await aplicarExtrasFormulario(extrasSel, cod, { ...opcoesInteg, mapaSub, nomeForm: nomeNovo });
            exTotais.regras += ex.regras; exTotais.integ += ex.integ;
            exTotais.integParams += ex.integParams; exTotais.falhas.push(...ex.falhas);
            exTotais.avisos.push(...ex.avisos);
            ckResultado('extras' + iForm, ex.falhas, ex.regras + ' invisibilidade(s), ' + ex.integ + ' integração(ões)');
          } else ckPasso('extras' + iForm, 'ok', jaCriadoSub ? 'copiadas com o subformulário' : '');
          await pausa(200);
        }

        rcFalhas(rel, 'Invisibilidades e integrações', exTotais.falhas);
        rel.avisos.push(...exTotais.avisos);
        if (exTotais.regras || exTotais.integ) {
          rel.resumo.push('Invisibilidades: ' + exTotais.regras + ' · Integrações: ' + exTotais.integ + ' (' + exTotais.integParams + ' parâmetros)');
        }

        // 3) vincula formulários às etapas (Etapa/Carregar → PUT Etapa/Atualizar,
        // o fluxo que o ACTO realmente usa; Fluxo/Atualizar ignora codFormulario)
        if (novoCodFluxo && Object.keys(formPorEtapa).length) {
          ckPasso('vinc', 'atual');
          try {
            showOv('Vinculando formulários às etapas...');
            const vr = await vincularFormulariosNasEtapas(novoCodFluxo, formPorEtapa);
            rel.resumo.push('Formulários vinculados às etapas: ' + vr.ok + '/' + vr.total);
            rcFalhas(rel, 'Vínculo etapa ↔ formulário', vr.falhas);
            ckResultado('vinc', vr.falhas, vr.ok + '/' + vr.total);
          } catch (e2) {
            if (e2.pgParada) throw e2;
            ckPasso('vinc', 'falha', e2.message);
            rcFalha(rel, 'Vínculo etapa ↔ formulário', 'todas as etapas', e2.message, 'Vincule os formulários manualmente no ACTO.');
          }
        }

        // 4) recria as cópias de campo (casadas por NOME de etapa e de campo)
        if (novoCodFluxo && copCopiasOrigem.length) {
          ckPasso('copias', 'atual');
          try {
            showOv('Recriando cópias de campo (' + copCopiasOrigem.length + ')...');
            const estruturaNova = await pgItem('Cópias — ler o fluxo novo', () => carregarEstruturaCopia(novoCodFluxo), { peso: 0 });
            const servEscolhido = servicos[0] || {};
            const infoNovo = {
              codFluxo: novoCodFluxo,
              codCatalogo: servEscolhido.codCatalogo || 0,
              nomeCatalogo: servEscolhido.nome || '',
              codCliente: parseInt(copDestino.valor, 10) || 0
            };
            const camposCache = {};
            const camposDe = async (codFormulario) => {
              if (!camposCache[codFormulario]) {
                camposCache[codFormulario] = await pgItem('Cópias — ler campos',
                  () => jsonArr(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + codFormulario), { peso: 0 });
              }
              return camposCache[codFormulario];
            };
            let ok = 0, falhas = [];
            for (const [iCp, cp] of copCopiasOrigem.entries()) {
              const eF = estruturaNova.find(e => e.nomeEtapa === cp.etapaFonte);
              const eD = estruturaNova.find(e => e.nomeEtapa === cp.etapaDestino);
              if (!eF || !eD) { falhas.push((cp.nomeFonte || '?') + ' (etapa não encontrada)'); continue; }
              const cF = (await camposDe(eF.codFormulario)).find(x => String(x.nome || '').toUpperCase() === String(cp.nomeFonte || '').toUpperCase());
              const cD = (await camposDe(eD.codFormulario)).find(x => String(x.nome || '').toUpperCase() === String(cp.nomeDestino || '').toUpperCase());
              if (!cF || !cD) { falhas.push((cp.nomeFonte || '?') + '→' + (cp.nomeDestino || '?') + ' (campo não encontrado)'); continue; }
              try {
                await pgItem('Cópia ' + (iCp + 1) + '/' + copCopiasOrigem.length + ' — ' + (cp.nomeFonte || '?'), async tentativa => {
                  if (tentativa && await pgCopiaGravada(novoCodFluxo, cp)) return;
                  await postCopiaCampo(montarObjCopia(eF, cF, eD, cD, infoNovo));
                });
                ok++;
                await pausa(200);
              } catch (e3) {
                if (e3.pgParada) throw e3;
                falhas.push((cp.nomeFonte || '?') + ' (' + e3.message + ')');
              }
            }
            rel.resumo.push('Cópias de campo: ' + ok + '/' + copCopiasOrigem.length);
            rcFalhas(rel, 'Cópias de campo', falhas);
            ckResultado('copias', falhas, ok + '/' + copCopiasOrigem.length);
          } catch (e4) {
            if (e4.pgParada) throw e4;
            ckPasso('copias', 'falha', e4.message);
            rcFalha(rel, 'Cópias de campo', 'todas as cópias', e4.message, 'Configure no ACTO ou pelo botão "Cópias de Campo".');
          }
        }

        // 5) recria as ações das etapas com suas condições
        if (novoCodFluxo && copAcoesColeta && copAcoesColeta.acoes.length) {
          ckPasso('acoes', 'atual');
          try {
            showOv('Recriando ações das etapas (' + copAcoesColeta.acoes.length + ')...');
            const ar = await clonarAcoesNoDestino(copAcoesColeta, novoCodFluxo, mapFormCod);
            rel.resumo.push('Ações: ' + ar.okAcoes + '/' + ar.total + ', ' + ar.okRegras + ' condição(ões)');
            rcFalhas(rel, 'Ações', ar.falhas);
            ckResultado('acoes', ar.falhas, ar.okAcoes + '/' + ar.total);
          } catch (e5) {
            if (e5.pgParada) throw e5;
            ckPasso('acoes', 'falha', e5.message);
            rcFalha(rel, 'Ações', 'todas as ações', e5.message, 'Configure as ações manualmente no ACTO.');
          }
        }

        // 6) recria alertas e eventos com os IDs do fluxo novo (etapa e campo casados pelo nome)
        await cnClonarComPassos(copAlertasOrigem, novoCodFluxo, { servicos, outroCliente: true, relatorio: rel });

        // 7) Etapa PDF: layout por etapa e caixas de texto (tags conferidas no destino)
        if (novoCodFluxo && (copPdfOrigem.layouts.length || copPdfOrigem.caixas.length)) {
          ckPasso('pdf', 'atual');
          try {
            showOv('Recriando Etapa PDF (' + copPdfOrigem.layouts.length + ' layout(s), ' + copPdfOrigem.caixas.length + ' caixa(s))...');
            const pr = await clonarEtapaPdfNoDestino(copPdfOrigem, novoCodFluxo);
            rel.resumo.push('Etapa PDF: ' + pr.layoutsOk + '/' + pr.layoutsTotal + ' layout(s), ' + pr.caixasOk + '/' + pr.caixasTotal + ' caixa(s)');
            rcFalhas(rel, 'Etapa PDF', pr.falhas);
            pr.tagsFaltantes.forEach(t => rcFalha(rel, 'Etapa PDF', t, 'tag sem correspondente no fluxo novo (sairia escrita no PDF)',
              'Revise a caixa de texto pelo botão PDF da etapa.'));
            ckResultado('pdf', pr.falhas.concat(pr.tagsFaltantes), pr.layoutsOk + ' layout(s), ' + pr.caixasOk + ' caixa(s)');
          } catch (e7) {
            if (e7.pgParada) throw e7;
            ckPasso('pdf', 'falha', e7.message);
            rcFalha(rel, 'Etapa PDF', 'layouts e caixas de texto', e7.message, 'Configure pelo botão PDF da etapa.');
          }
        }

        // 8) Consumos: o Inserir criou o campo vazio; prepara o HTML com os
        // IDs dos campos novos (ainda no destino) para colar no botão "Dados"
        if (csConsumosComConteudo(consumosForms).length) {
          ckPasso('consumos', 'atual');
          try {
            showOv('Preparando conteúdo dos campos Consumos...');
            consumosItens = await pgItem('Consumos — preparar conteúdo', () => csPrepararConsumosClone(consumosForms, paresIds), { peso: 2 });
            consumosItens.forEach(it => rcFalha(rel, 'Consumos', it.formulario + ' › ' + it.campo,
              'o ACTO não grava o conteúdo na criação do formulário' + (it.semPar?.length ? '; IDs sem correspondente: ' + it.semPar.join(', ') : ''),
              'Cole o conteúdo no botão "Dados" do campo (a janela abre ao fechar este relatório).'));
            ckResultado('consumos', consumosItens.flatMap(it => it.semPar), consumosItens.length + ' campo(s)');
          } catch (e9) {
            if (e9.pgParada) throw e9;
            ckPasso('consumos', 'falha', e9.message);
            rcFalha(rel, 'Consumos', 'conteúdo dos campos', e9.message, 'Copie o conteúdo do formulário de origem.');
          }
        }

        rel.avisos.push(...copAvisosSan);
        for (const r of copEntNegRemovidos) {
          rcFalha(rel, 'Entidade de Negócio', r.formulario + ' › ' + r.campo, 'removido pela opção escolhida (valor na origem: ' + r.valorOriginal + ')',
            'Crie o campo no destino com a entidade correta, se for necessário.');
        }

        // 9) relê o fluxo criado e compara com a origem
        pgChecarCancelamento();
        if (copOrigemRetrato) {
          ckPasso('conferir', 'atual');
          showOv('Conferindo o clone: comparando o destino com a origem...');
          await rcTentar(rel, 'comparação final', () => rcCompararDestino(rel, copOrigemRetrato, {
            codFluxo: novoCodFluxo, mapaForms: { ...mapFormCod, ...mapaSub }, opts: copOpts,
            acoes: copAcoesColeta, alertas: copAlertasOrigem, removidos: copEntNegRemovidos
          }));
        }

        ckConcluirAtual('ok');
        hideOv();
        mostrarRelatorio = true;
      } catch (e) {
        ckConcluirAtual('falha', e.message);
        hideOv();
        if (e.copCancelada) alert(e.message);
        else {
          rel.erro = e.message + (servicoCriadoAgora
            ? ' O serviço "' + servicoCriadoAgora.nome + '" (cód ' + servicoCriadoAgora.codCatalogo + ') já foi criado no destino e está sem fluxo: '
              + 'numa nova tentativa, escolha-o em "Serviço existente" — não crie outro.' : '');
          rel.avisos.push(...copAvisosSan, ckResumo().trim());
          if (e.pgParada && rel.resumo.length) rel.avisos.push('O que já foi criado continua no destino; para desfazer, exclua pelo ACTO.');
          mostrarRelatorio = true;
        }
      } finally {
        pgFim();
        ckFim();
        catPastasCtx = '';
        // Restaura ambiente original se cross-env
        if (copDestEnvKey) {
          activeEnvKey = copOrigemEnvKey;
          ACTO = getBackend(); FLUXOS_URL = getFluxosUrl();
          localStorage.setItem(SIGA_TOKEN_KEY, copOrigemToken);
          sessionStorage.setItem('acto_tok', copOrigemToken);
          sessionStorage.setItem('acto_envKey', copOrigemEnvKey);
        } else {
          await voltarClienteOrigem(origem);
        }
        copServicosDestino.forEach(s => delete s.checked);
        $('btnConfirmarCopiar').disabled = false;
        // o relatório só aparece no fim, já de volta à origem
        if (mostrarRelatorio) {
          rcMostrar(rel, titulo, () => abrirConsumosPendentesModal(consumosItens,
            'Fluxo criado em "' + copDestino.chave + '": faça a colagem nesse cliente/ambiente.'));
        }
      }
      return true;
    }

    // ── NOVO FLUXO (Fluxo/Cadastrar, payload do HAR NOVO FLUXO) ──
    let nfServicosLivres = [];
    let nfEtapas = ['ABERTURA', 'ANÁLISE', 'ENCERRAMENTO'];

    // opts (opcional): {codServico} pré-seleciona um serviço existente;
    // {novoServico:{nome,entidade,descricao,pasta}, fluxo:{nome,descricao,etapas}}
    // abre em "criar novo serviço" já preenchido (ação da Ísis).
    async function abrirNovoFluxoModal(opts) {
      if (activeClientIdx < 0) { alert('Selecione um cliente primeiro.'); return; }
      opts = opts && typeof opts === 'object' && !(opts instanceof Event) ? opts : {};
      const fl = opts.fluxo || {};
      $('nfNome').value = String(fl.nome || '').slice(0, 200);
      $('nfDescricao').value = String(fl.descricao || '').slice(0, 2000);
      $('nfServBusca').value = '';
      $('nfNovaEtapa').value = '';
      $('nfStatus').textContent = '';
      const ets = Array.isArray(fl.etapas) ? fl.etapas.map(e => String(e || '').trim().toUpperCase().slice(0, 100)).filter(Boolean) : [];
      nfEtapas = ets.length ? ets.slice(0, 40) : ['ABERTURA', 'ANÁLISE', 'ENCERRAMENTO'];
      renderNfEtapas();
      catModoServico('nf', opts.novoServico ? 'novo' : 'existente');
      $('nfServico').innerHTML = '<option value="">Carregando serviços livres...</option>';
      $('novoFluxoModal').classList.add('on');
      if (opts.novoServico) catPrepararNovoServico('nf', opts.novoServico);
      try {
        nfServicosLivres = await carregarServicosLivres();
        renderServicosNovoFluxo('');
        if (opts.codServico) $('nfServico').value = String(opts.codServico);
      } catch (e) {
        $('nfServico').innerHTML = '<option value="">Erro: ' + esc(e.message) + '</option>';
      }
    }
    // Fecha a janela de novo fluxo.
    function fecharNovoFluxoModal() { $('novoFluxoModal').classList.remove('on'); }

    // Lista serviços livres para o novo fluxo.
    function renderServicosNovoFluxo(filtro) {
      const q = norm(filtro || '');
      const lista = nfServicosLivres.filter(sv => !q || norm(sv.nome || sv.descricao || '').includes(q));
      $('nfServico').innerHTML = lista.slice(0, 300).map(sv =>
        `<option value="${esc(String(sv.codCatalogo))}">${esc(sv.nome || '?')} (${esc(String(sv.codCatalogo))})</option>`).join('')
        || '<option value="">Nenhum serviço livre encontrado</option>';
    }
    // Filtra os serviços do novo fluxo.
    function filtrarServicosNovoFluxo() { renderServicosNovoFluxo($('nfServBusca').value); }

    // Desenha as etapas do novo fluxo.
    function renderNfEtapas() {
      $('nfEtapas').innerHTML = nfEtapas.map((nome, i) => `
        <div style="display:flex;align-items:center;gap:8px;padding:5px 8px;border-bottom:1px solid var(--bd)">
          <span style="font-size:11px;color:var(--t3);width:18px;text-align:right">${i + 1}.</span>
          <input class="prop-input" type="text" value="${esc(nome)}" maxlength="100" style="flex:1"
            oninput="nfEtapas[${i}] = this.value">
          <button type="button" class="cols-move-btn" title="Mover para cima" ${i === 0 ? 'disabled' : ''}
            onclick="nfMoverEtapa(${i}, -1)">▲</button>
          <button type="button" class="cols-move-btn" title="Mover para baixo" ${i === nfEtapas.length - 1 ? 'disabled' : ''}
            onclick="nfMoverEtapa(${i}, 1)">▼</button>
          <button type="button" class="cols-move-btn" title="Remover" style="color:var(--danger)"
            onclick="nfRemoverEtapa(${i})">✕</button>
        </div>`).join('') || '<div style="padding:8px;font-size:12px;color:var(--t3)">Adicione ao menos uma etapa.</div>';
    }
    // Adiciona etapa ao novo fluxo.
    function nfAddEtapa() {
      const nome = $('nfNovaEtapa').value.trim();
      if (!nome) return;
      nfEtapas.push(nome.toUpperCase());
      $('nfNovaEtapa').value = '';
      renderNfEtapas();
    }
    // Reordena etapa do novo fluxo.
    function nfMoverEtapa(i, dir) {
      const j = i + dir;
      if (j < 0 || j >= nfEtapas.length) return;
      [nfEtapas[i], nfEtapas[j]] = [nfEtapas[j], nfEtapas[i]];
      renderNfEtapas();
    }
    // Remove etapa do novo fluxo.
    function nfRemoverEtapa(i) { nfEtapas.splice(i, 1); renderNfEtapas(); }

    // Cadastra um fluxo novo com as etapas informadas.
    async function criarFluxoDoZero() {
      const nome = $('nfNome').value.trim();
      if (!nome) { alert('Informe o nome do fluxo.'); return; }
      const novoSv = catModoNovo('nf');
      let dadosSv = null, servico = null;
      if (novoSv) {
        try { dadosSv = catLerNovoServico('nf'); } catch (e) { $('nfStatus').textContent = e.message; return; }
      } else {
        const codServ = parseInt($('nfServico').value, 10);
        servico = nfServicosLivres.find(sv => String(sv.codCatalogo) === String(codServ));
        if (!servico) { $('nfStatus').textContent = 'Selecione o serviço que será relacionado ao fluxo.'; return; }
      }
      const etapas = nfEtapas.map(e => String(e).trim()).filter(Boolean);
      if (!etapas.length) { alert('Adicione ao menos uma etapa.'); return; }
      if (novoSv && !(await confirmarAsync(`Criar no catálogo o serviço "${dadosSv.nome}" (entidade "${dadosSv.entidade}", pasta "${dadosSv.pasta}") e, em seguida, o fluxo "${nome}"?`, 'Criar serviço e fluxo'))) return;

      $('btnCriarFluxo').disabled = true;
      try {
        if (novoSv) {
          $('nfStatus').textContent = 'Criando serviço no catálogo...';
          try {
            servico = await criarServicoCatalogo(dadosSv);
          } catch (e) {
            $('nfStatus').textContent = e.message;
            return;
          }
          catAdotarServico('nf', nfServicosLivres, servico, renderServicosNovoFluxo);
        }
        $('nfStatus').textContent = (novoSv ? '✓ Serviço criado (cód ' + servico.codCatalogo + '). ' : '') + 'Criando fluxo...';
        // payload do HAR NOVO FLUXO (ids de etapa temporários negativos)
        const payloadFluxo = {
          codFluxo: 0, codServico: 0, ativo: 0,
          etapas: etapas.map((nomeEt, i) => ({
            nome: nomeEt, nomeGrupo: '', codFormulario: '', codFluxoEtapa: '', tipo: 0,
            flgCancSolic: '', flgObrigDefLocal: '', flgEtapaAntUsuario: 0,
            sequencia: i + 1, invisivel: 0, tempo: '',
            GruposAdm: [], GruposExe: [], EtapaAcoes: [],
            estruturasAdm: [], estruturasExe: [], ok: false, id: -(i + 1)
          })),
          servicos: [{ ...servico, checked: true }],
          campoCopia: [],
          nome,
          descricao: $('nfDescricao').value.trim() || nome
        };
        const r = await fetchRetry(ACTO + '/api/Fluxo/Cadastrar', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payloadFluxo)
        });
        const resp = await r.json().catch(() => ({}));
        if (!r.ok || resp?.result === false) throw new Error(resp?.message || 'HTTP ' + r.status);
        const novoCod = resp?.data?.codFluxo;
        $('nfStatus').textContent = '✓ Fluxo criado (cod ' + novoCod + ').';
        fecharNovoFluxoModal();
        // recarrega a lista e abre o fluxo novo para configurar etapas/formulários
        await selectClient(activeClientIdx);
        const idx = allFluxos.findIndex(f => String(f.codFluxo || f.codigo) === String(novoCod));
        if (idx >= 0) selectFluxo(idx);
        else alert('✓ Fluxo "' + nome + '" criado (cod ' + novoCod + '). Use "Etapas do Fluxo" para vincular os formulários.');
      } catch (e) {
        $('nfStatus').textContent = 'Erro ao criar fluxo: ' + e.message;
      } finally {
        $('btnCriarFluxo').disabled = false;
      }
    }

