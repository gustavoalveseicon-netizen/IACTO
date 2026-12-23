// Implantação IA · clonar-alertas-eventos
// Clona os alertas e eventos de um fluxo trocando todo ID (campo, etapa, formulário,
// serviço, SLA) pelo do fluxo novo, casado pelo NOME. Endpoints do app do ACTO:
// ConfiguracaoAlerta/{Pesquisar,InserirAlerta,InserirEvento,IncluirCondicaoAlerta}.

    // ids do registro de origem que não podem seguir para o novo
    const CN_DESCARTAR = new Set(['codConfigAlerta', 'codCondicao']);
    // arquivos e imagens não passam pela troca de IDs
    const CN_BINARIOS = /^(base64|imagem|imagemEmail|valoresAnexo)$/i;

    const cnNk = s => String(s ?? '').trim().toUpperCase();
    const cnTroca = (v, mapa) => (mapa[v] === undefined ? v : typeof v === 'string' ? String(mapa[v]) : mapa[v]);
    const cnEhEvento = a => Number(a.qtdEventoEtapa) > 0 || Number(a.qtdEventoFluxo) > 0;
    const cnEhAlerta = a => Number(a.qtdAlertaEtapa) > 0 || Number(a.qtdAlertaFluxo) > 0;

    // Lê um JSON do ACTO.
    async function cnJson(caminho, opcoes) {
      const r = await fetchRetry(ACTO + caminho, opcoes);
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
      return d;
    }
    const cnPost = (caminho, corpo) => cnJson(caminho, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo)
    });
    const cnListar = codFluxo => jsonArr(ACTO + '/api/ConfiguracaoAlerta/ObterAlertaEventoPorFluxo?ativo=1&codFluxo=' + codFluxo);
    const cnSlas = (codEtapa, codFluxo) => jsonArr(ACTO + '/api/SLA/PesquisarPorEtapa?codEtapa=' + codEtapa + '&codFluxo=' + codFluxo);
    const cnServicosComFluxo = () => jsonArr(ACTO + '/api/Fluxo/PesquisarServicosFluxoPrimeiros');

    // Etapas e campos do fluxo, incluindo os de dentro de subformulários ("PAI/FILHO").
    async function cnCampos(codFluxo) {
      const etapas = (await etapasDoFluxo(codFluxo)).filter(e => e.codEtapa > 0);
      const campos = [], lidos = {}, vistos = new Set();
      const ler = async cod => lidos[cod] || (lidos[cod] = await jsonArr(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + cod));
      for (const e of etapas) {
        if (!(e.codFormulario > 0) || vistos.has(e.codFormulario)) continue;
        vistos.add(e.codFormulario);
        for (const c of await ler(e.codFormulario)) {
          if (!c.codFormularioCampo) continue;
          campos.push({ etapa: e.nome, nome: c.nome || '', id: c.codFormularioCampo });
          if (!(c.codFormularioSub > 0)) continue;
          for (const s of await ler(c.codFormularioSub)) {
            if (s.codFormularioCampo) campos.push({ etapa: e.nome, nome: (c.nome || '') + '/' + (s.nome || ''), id: s.codFormularioCampo });
          }
        }
      }
      return { etapas, campos };
    }

    // Formulário de um evento (valores preenchidos quando codConfigAlertaDetalhe > 0).
    async function cnFormEvento(codFluxo, codEtapa, codDetalhe) {
      const d = (await cnJson('/api/Atividade/ObterEtapaEvento?codFluxo=' + codFluxo + '&codEtapa=' + codEtapa
        + '&codConfigAlertaDetalhe=' + (codDetalhe || 0))).data || {};
      return { form: d.fluxoEtapaAtual?.[0] || null, codCatalogo: d.codCatalogo };
    }

    // Lê na ORIGEM tudo o que é preciso para recriar (antes de trocar de cliente).
    async function coletarAlertasEventos(codFluxo, opcoes = {}) {
      const coleta = { codFluxo, alertas: [], eventos: [], falhas: [], etapas: [], campos: [], servicos: [], camposAnexo: [], nomesServicos: {} };
      let lista;
      try {
        lista = (await cnListar(codFluxo)).filter(a => (opcoes.alertas && cnEhAlerta(a)) || (opcoes.eventos && cnEhEvento(a)));
        if (!lista.length) return coleta;
        Object.assign(coleta, await cnCampos(codFluxo));
        coleta.servicos = (await cnJson('/api/Fluxo/Pesquisar?codFluxo=' + codFluxo)).data?.servicos || [];
      } catch (e) { coleta.falhas.push('alertas/eventos do fluxo (' + e.message + ')'); return coleta; }
      try { coleta.camposAnexo = await jsonArr(ACTO + '/api/ConfiguracaoAlerta/ObterCamposAnexoAlerta?codFluxo=' + codFluxo); }
      catch (e) { coleta.falhas.push('campos anexados aos alertas (' + e.message + ')'); }

      for (const a of lista) {
        const evento = cnEhEvento(a);
        try {
          const dados = (await cnJson('/api/ConfiguracaoAlerta/Pesquisar?codConfigAlerta=' + a.codConfigAlerta)).data || {};
          const item = { nome: dados.nome || a.nome || '?', codConfigAlerta: a.codConfigAlerta, dados, condicoes: [], valores: [], slas: {},
            codEtapa: Number(a.codEtapa || dados.codEtapa) || coleta.etapas[0]?.codEtapa };
          for (const d of dados.detalhesEnvio || []) {
            if (Number(d.codSla) > 0) {
              item.slas[d.codSla] = (await cnSlas(item.codEtapa, codFluxo)).find(s => String(s.codSLA) === String(d.codSla))?.nome || '';
            }
            if (evento && Number(d.preencherValores) > 0) {
              const { form } = await cnFormEvento(codFluxo, item.codEtapa, d.codConfigAlertaDetalhe);
              item.valores = (form?.formularioCampos || []).filter(c => c.valor !== undefined && c.valor !== null && c.valor !== ''
                && !(Array.isArray(c.valor) && !c.valor.length));
            }
          }
          coleta[evento ? 'eventos' : 'alertas'].push(item);
          await pausa(120);
        } catch (e) { coleta.falhas.push((a.nome || a.codConfigAlerta) + ' (' + e.message + ')'); }
      }

      const itens = [...coleta.alertas, ...coleta.eventos];
      for (const codEtapa of new Set(itens.map(i => i.codEtapa))) {
        try {
          const condicoes = await jsonArr(ACTO + '/api/ConfiguracaoAlerta/ObterCondicoesAlerta?codEtapa=' + codEtapa);
          for (const i of itens.filter(x => x.codEtapa === codEtapa)) {
            i.condicoes = condicoes.filter(c => c.codConfigAlerta === i.codConfigAlerta);
          }
        } catch (_) { itens.filter(x => x.codEtapa === codEtapa).forEach(i => { i.semCondicoes = true; }); }
      }
      // evento em outro serviço: guarda o nome para achá-lo no outro cliente
      if (coleta.eventos.some(i => (i.dados.detalhesEnvio || []).some(d => d.codCatalogoDestino))) {
        try { (await cnServicosComFluxo()).forEach(s => { coleta.nomesServicos[s.codCatalogo] = s.nome || s.descricao || ''; }); }
        catch (_) { /* sem nomes: só o mesmo cliente funciona */ }
      }
      return coleta;
    }

    // Mapas origem → destino, por nome de etapa e de campo.
    function cnMapas(coleta, destino, novoCodFluxo, ctx) {
      const etapa = {}, form = {}, campo = {}, semPar = {};
      const etapaNova = new Map(destino.etapas.map(e => [cnNk(e.nome), e]));
      for (const e of coleta.etapas) {
        const nova = etapaNova.get(cnNk(e.nome));
        if (!nova) continue;
        etapa[e.codEtapa] = nova.codEtapa;
        if (e.codFormulario > 0 && nova.codFormulario > 0) form[e.codFormulario] = nova.codFormulario;
      }
      const porChave = new Map(), porNome = new Map();
      for (const c of destino.campos) {
        porChave.set(cnNk(c.etapa) + '|' + cnNk(c.nome), c.id);
        porNome.set(cnNk(c.nome), [...(porNome.get(cnNk(c.nome)) || []), c.id]);
      }
      for (const c of coleta.campos) {
        const mesmoNome = porNome.get(cnNk(c.nome)) || [];
        const novo = porChave.get(cnNk(c.etapa) + '|' + cnNk(c.nome)) || (mesmoNome.length === 1 ? mesmoNome[0] : undefined);
        if (novo) campo[c.id] = novo;
        else semPar[c.id] = c.etapa + '.' + c.nome;
      }
      const escolhidos = ctx.servicos || [];
      const catalogo = {};
      for (const s of coleta.servicos) {
        const novo = escolhidos.find(x => cnNk(x.nome) === cnNk(s.nome)) || escolhidos[0];
        if (novo?.codCatalogo) catalogo[s.codCatalogo] = novo.codCatalogo;
      }
      return { etapa, form, campo, semPar, catalogo, fluxo: { [coleta.codFluxo]: Number(novoCodFluxo) } };
    }

    // Troca os IDs em qualquer nível do registro (chaves de código, tags "ID123" e JSON em texto).
    function cnRemapear(valor, mapa, chave = '') {
      if (CN_BINARIOS.test(chave)) return valor;
      if (Array.isArray(valor)) return valor.map(v => cnRemapear(v, mapa, chave));
      if (valor && typeof valor === 'object') {
        const saida = {};
        for (const [k, v] of Object.entries(valor)) if (!CN_DESCARTAR.has(k)) saida[k] = cnRemapear(v, mapa, k);
        return saida;
      }
      if (valor === null || valor === undefined || valor === '') return valor;
      if (chave === 'codConfigAlertaDetalhe') return 0;
      if (/^codFormularioCampo/i.test(chave)) return cnTroca(valor, mapa.campo);
      if (chave === 'codEtapa') return cnTroca(valor, mapa.etapa);
      if (chave === 'codFormulario' || chave === 'codFormularioSub') return cnTroca(valor, mapa.form);
      if (chave === 'codFluxo') return cnTroca(valor, mapa.fluxo);
      if (chave === 'codCatalogo') return cnTroca(valor, mapa.catalogo);
      if (typeof valor !== 'string') return valor;
      if (/^\s*[[{]/.test(valor)) {
        try { return JSON.stringify(cnRemapear(JSON.parse(valor), mapa, chave)); } catch (_) { /* texto comum */ }
      }
      return iaRemapIdsTexto(valor, mapa.campo);
    }

    // Campos da origem citados no registro e sem correspondente no destino.
    function cnCitadosSemPar(registro, mapa) {
      const texto = JSON.stringify(registro, (k, v) => (CN_BINARIOS.test(k) ? undefined : v));
      return Object.entries(mapa.semPar)
        .filter(([id]) => new RegExp('(ID|-|codFormularioCampo\\w*\\\\?":\\\\?"?)' + id + '(?![0-9])').test(texto))
        .map(([, nome]) => nome);
    }

    // Detalhes de envio no formato que as telas do ACTO gravam.
    function cnDetalhes(item, coleta) {
      return (item.dados.detalhesEnvio || []).map(original => {
        const ch = { ...original };
        if (ch.propriedade && typeof ch.propriedade !== 'string') ch.propriedade = JSON.stringify(ch.propriedade);
        if (ch.horaEncerramento && String(ch.horaEncerramento).length > 5) ch.horaEncerramento = String(ch.horaEncerramento).substring(11, 16);
        if (ch.imagem) {
          try {
            const im = JSON.parse(ch.imagem);
            if (im?.base64) { ch.imagemEmail = { base64: im.base64, nome: im.nome || 'imagem' }; ch.imagem = ''; }
          } catch (_) { /* mantém como veio */ }
        }
        const anexados = coleta.camposAnexo.filter(c => (c.alertasVinculados || [])
          .some(v => v.codConfigAlertaDetalhe === original.codConfigAlertaDetalhe));
        if (original.codConfigAlertaDetalhe && anexados.length) {
          ch.anexosEtapa = anexados.flatMap(c => (c.camposVinculados?.length ? c.camposVinculados : [c])
            .map(v => ({ codEtapa: v.codEtapa, codFormularioCampo: v.codFormularioCampo, codFormularioCampoPai: v.codFormularioCampoPai })));
        }
        return ch;
      });
    }

    // Anexos do alerta: arquivos enviados e PDF das etapas.
    function cnAnexo(dados, mapa) {
      const anexo = {};
      if (dados.alertaAnexo && dados.anexo?.valor) {
        anexo.valoresAnexo = JSON.parse(dados.anexo.valor).map(v => {
          const extensao = String(v.tipo || '').replace(/^\./, '').toLowerCase();
          return { extensao, base64: v.base64, nome: v.nome, imagem: /^(gif|jpe?g|tiff|png|bmp)$/.test(extensao) };
        });
      }
      if (dados.alertaPdf && dados.anexo?.etapas?.length) {
        anexo.etapas = dados.anexo.etapas.map(cod => cnTroca(cod, mapa.etapa));
        if (dados.anexo.todasEtapas) anexo.todasEtapas = true;
      }
      return anexo;
    }

    // Valores que o evento preenche, com os IDs do formulário novo.
    async function cnValoresEvento(item, codFluxo, codEtapa, codAcao, mapa) {
      const { form, codCatalogo } = await cnFormEvento(codFluxo, codEtapa, 0);
      if (!form) throw new Error('a etapa do fluxo novo não permite preencher valores (campo único da entidade)');
      const porNome = new Map((form.formularioCampos || []).map(c => [cnNk(c.nome), c]));
      const valores = item.valores.map(v => {
        const alvo = porNome.get(cnNk(v.nome));
        if (!alvo) throw new Error('o campo preenchido "' + v.nome + '" não existe no fluxo novo');
        if (Number(v.codCampo) === 11) throw new Error('o evento preenche um anexo ("' + v.nome + '"); inclua o arquivo no ACTO');
        let valor = v.valor;
        if (Number(v.codCampo) === 24) {
          const linhas = typeof valor === 'string' ? JSON.parse(valor) : valor;
          valor = JSON.stringify(linhas.map(linha => linha.map(f => ({
            chave: cnTroca(f.chave ?? f.codFormularioCampo, mapa.campo), valor: f.valor ?? ''
          }))));
        } else if (typeof valor === 'string') valor = iaRemapIdsTexto(valor, mapa.campo);
        return { valor, mask: alvo.mask, chave: alvo.codFormularioCampo, nomeCampo: alvo.nome, codCampo: alvo.codCampo,
          pesqMult: alvo.pesqMult, datatype: alvo.datatype };
      });
      return { Anexos: [], CodAcao: codAcao, Origem: 0, CodCatalogo: codCatalogo,
        CodFormulario: form.codFormulario || form.formularioCampos?.[0]?.codFormulario,
        SeqEtapa: form.seqEtapa || 0, SeqFluxo: 0, ValoresFormulario: valores };
    }

    // Monta o registro novo (InserirAlerta / InserirEvento) já com os IDs do destino.
    async function cnMontar(item, tipo, coleta, mapa, novoCodFluxo, ctx) {
      const codEtapa = mapa.etapa[item.codEtapa];
      if (!codEtapa) throw new Error('a etapa de origem não existe no fluxo novo');
      const d = item.dados;
      const original = tipo === 'alerta'
        ? { detalhesEnvio: cnDetalhes(item, coleta), emailDestinatarios: d.emailDestinatarios || [],
          camposFormulario: d.camposFormulario || [], alertaCriterio: d.alertaCriterio || [] }
        : { detalhesEnvio: cnDetalhes(item, coleta).slice(0, 1), alertaCriterio: d.alertaCriterio || [] };
      const faltam = cnCitadosSemPar(original, mapa);
      if (faltam.length) throw new Error('campo(s) sem correspondente no fluxo novo: ' + [...new Set(faltam)].join(', '));
      const corpo = cnRemapear(original, mapa);

      // SLA é cadastro da etapa: casa pelo nome
      for (const ch of corpo.detalhesEnvio) {
        if (!(Number(ch.codSla) > 0)) continue;
        const nome = item.slas[ch.codSla];
        const sla = nome && (await cnSlas(codEtapa, novoCodFluxo)).find(s => cnNk(s.nome) === cnNk(nome));
        if (!sla) throw new Error('o SLA "' + (nome || ch.codSla) + '" não existe na etapa do fluxo novo; cadastre-o e crie o ' + tipo);
        ch.codSla = sla.codSLA;
      }

      if (tipo === 'alerta') {
        if (!corpo.alertaCriterio.length) delete corpo.alertaCriterio;
        return { codEtapa: String(codEtapa), codFluxo: String(novoCodFluxo), nome: item.nome, detalhesForm: [], ...corpo, anexo: cnAnexo(d, mapa) };
      }

      const detalhe = corpo.detalhesEnvio[0] || {};
      if (detalhe.codCatalogoDestino && ctx.outroCliente) {
        const nome = coleta.nomesServicos[detalhe.codCatalogoDestino];
        const alvo = nome && (await cnServicosComFluxo()).find(s => cnNk(s.nome || s.descricao) === cnNk(nome));
        if (!alvo) throw new Error('o serviço de destino "' + (nome || detalhe.codCatalogoDestino) + '" não existe no cliente do fluxo novo');
        detalhe.codCatalogoDestino = alvo.codCatalogo;
      }
      let detalhesForm = [];
      if (Number(detalhe.preencherValores) > 0) {
        if (item.valores.length) detalhesForm = await cnValoresEvento(item, novoCodFluxo, codEtapa, detalhe.codAcao, mapa);
        else detalhe.preencherValores = 0;
      }
      return { codEtapa: String(codEtapa), codFluxo: String(novoCodFluxo), nome: item.nome,
        detalhesEnvio: corpo.detalhesEnvio, detalhesForm, alertaCriterio: corpo.alertaCriterio, ativo: 1 };
    }

    // Condição de um alerta/evento com os IDs do destino.
    function cnCondicao(c, mapa) {
      if (mapa.semPar[c.codFormularioCampo]) throw new Error('a condição usa o campo "' + mapa.semPar[c.codFormularioCampo] + '", que não existe no fluxo novo');
      return cnRemapear({ codEtapa: c.codEtapa, codFormulario: c.codFormulario, codFormularioCampo: c.codFormularioCampo,
        valor: c.valor, nomeCampo: c.nomeCampo, condicao: c.condicao, valorDescricao: c.valorDescricao }, mapa);
    }

    // Código do registro recém-criado (a resposta do ACTO nem sempre traz).
    async function cnNovoCodigo(codFluxo, conhecidos, resposta, nome) {
      let novo = Number(resposta?.data?.codConfigAlerta) || 0;
      if (!novo) {
        novo = (await cnListar(codFluxo)).filter(a => !conhecidos.has(a.codConfigAlerta) && cnNk(a.nome) === cnNk(nome))
          .reduce((max, a) => Math.max(max, a.codConfigAlerta), 0);
      }
      if (novo) conhecidos.add(novo);
      return novo;
    }

    // Na repetição, remove o que uma tentativa sem resposta pode ter gravado (recria completo).
    async function cnRemoverSobras(codFluxo, conhecidos, nome) {
      for (const a of (await cnListar(codFluxo)).filter(a => !conhecidos.has(a.codConfigAlerta) && cnNk(a.nome) === cnNk(nome))) {
        await cnExcluir(a.codConfigAlerta);
      }
    }
    const cnExcluir = cod => cnJson('/api/ConfiguracaoAlerta/Excluir?codConfigAlerta=' + cod + '&comentario=',
      { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });

    // Recria alertas e eventos no fluxo novo. Nenhum fica sem condição ou com ID da origem.
    async function clonarAlertasEventos(coleta, novoCodFluxo, ctx = {}) {
      const res = {
        alertas: { ok: 0, total: coleta.alertas.length, falhas: [] },
        eventos: { ok: 0, total: coleta.eventos.length, falhas: [] }
      };
      if (!res.alertas.total && !res.eventos.total) return res;
      const lerMapa = async () => cnMapas(coleta, await cnCampos(novoCodFluxo), novoCodFluxo, ctx);
      let mapa = await pgItem('Alertas e eventos — ler o fluxo novo', lerMapa, { peso: 0 });
      const conhecidos = await pgItem('Alertas e eventos — ler os existentes',
        async () => new Set((await cnListar(novoCodFluxo)).map(a => a.codConfigAlerta)), { peso: 0 });
      for (const [grupo, tipo] of [['alertas', 'alerta'], ['eventos', 'evento']]) {
        if (!coleta[grupo].length) continue;
        ckPasso(grupo, 'atual');
        for (const [i, item] of coleta[grupo].entries()) {
          const rotulo = (tipo === 'alerta' ? 'Alerta ' : 'Evento ') + (i + 1) + '/' + coleta[grupo].length + ' — ' + item.nome;
          try {
            await pgItem(rotulo, async tentativa => {
              if (tentativa) {
                mapa = await lerMapa();
                await cnRemoverSobras(novoCodFluxo, conhecidos, item.nome);
              }
              if (item.semCondicoes) throw new Error('as condições não puderam ser lidas na origem; sem elas o ' + tipo + ' dispararia sempre');
              const condicoes = item.condicoes.map(c => cnCondicao(c, mapa));
              const registro = await cnMontar(item, tipo, coleta, mapa, novoCodFluxo, ctx);
              const resposta = await cnPost('/api/ConfiguracaoAlerta/' + (tipo === 'alerta' ? 'InserirAlerta' : 'InserirEvento'), registro);
              const novo = await cnNovoCodigo(novoCodFluxo, conhecidos, resposta, item.nome);
              if (!condicoes.length) return;
              if (!novo) throw new Error('ATENÇÃO: criado sem as condições (código não localizado); inative-o no ACTO');
              try {
                for (const c of condicoes) await cnPost('/api/ConfiguracaoAlerta/IncluirCondicaoAlerta', { codConfigAlerta: novo, ...c });
              } catch (e) {
                try { await cnExcluir(novo); }
                catch (_) {
                  conhecidos.delete(novo);   // a repetição remove antes de recriar
                  throw new Error('ATENÇÃO: condição recusada (' + e.message + ') e não foi possível inativar; inative-o no ACTO');
                }
                throw new Error('condição recusada (' + e.message + '); inativado para não disparar sem condição');
              }
            }, { peso: 3 });
            res[grupo].ok++;
          } catch (e) {
            if (e.pgParada) throw e;
            res[grupo].falhas.push(item.nome + ': ' + e.message);
          }
          await pausa(200);
        }
      }
      return res;
    }

    // Passo da checklist usado pelos dois caminhos de clonagem; devolve o trecho do relatório.
    async function cnClonarComPassos(coleta, novoCodFluxo, ctx) {
      const grupos = [['alertas', 'Alertas'], ['eventos', 'Eventos']].filter(([g]) => coleta[g].length);
      let msg = '';
      if (novoCodFluxo && grupos.length) {
        try {
          showOv('Recriando alertas e eventos...');
          const res = await clonarAlertasEventos(coleta, novoCodFluxo, ctx);
          for (const [g, rotulo] of grupos) {
            const r = res[g];
            ckResultado(g, r.falhas, r.ok + '/' + r.total);
            msg += '\n\n' + rotulo + ': ' + r.ok + '/' + r.total + ' recriados' +
              (r.falhas.length ? '\nFalhas:\n· ' + r.falhas.join('\n· ') : ' ✓');
            if (ctx.relatorio) {
              ctx.relatorio.resumo.push(rotulo + ': ' + r.ok + '/' + r.total);
              rcFalhas(ctx.relatorio, rotulo, r.falhas);
            }
          }
        } catch (e) {
          if (e.pgParada) throw e;
          grupos.forEach(([g]) => ckPasso(g, 'falha', e.message));
          msg = '\n\nAtenção: alertas/eventos não recriados (' + e.message + ').';
          if (ctx.relatorio) grupos.forEach(([, rotulo]) => rcFalha(ctx.relatorio, rotulo, 'todos', e.message));
        }
      }
      if (coleta.falhas.length) msg += '\n\nNão lidos na origem:\n· ' + coleta.falhas.join('\n· ');
      if (ctx.relatorio) rcFalhas(ctx.relatorio, 'Alertas e eventos não lidos na origem', coleta.falhas);
      return msg;
    }
