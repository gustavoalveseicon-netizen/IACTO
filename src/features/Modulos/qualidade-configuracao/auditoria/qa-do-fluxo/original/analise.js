const normTxt = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const QA_TIPO_CAMPO = {
      1: 'Label', 2: 'Caixa de Texto', 3: '\u00c1rea de Texto', 4: 'Checkbox', 5: 'Radio',
      6: 'Fieldset', 7: 'Combobox', 8: 'Imagem', 9: 'Data', 10: 'Hiperlink', 11: 'Arquivo',
      16: 'Espa\u00e7o', 17: 'Linha', 18: 'Mapa', 21: 'Entidade de Neg\u00f3cio', 22: 'Foto',
      23: 'Planta', 24: 'Subformul\u00e1rio', 25: 'Editor de Texto', 26: 'M\u00faltiplo',
      27: 'Campos Integrados', 28: 'Grid', 29: 'Classifica\u00e7\u00e3o', 30: 'Consumos',
      31: 'Agendamento', 32: 'Bot\u00e3o Integra\u00e7\u00e3o',
    };

const qaTipoCampo = cod => QA_TIPO_CAMPO[cod] || (cod ? ('Tipo ' + cod) : '');

const qaFlagOn = v => v === 1 || v === '1' || v === true;

function qaObrigatorio(c) {
      if (!c) return { acto: false, portal: false };
      if (c.mandatoryActo !== undefined || c.mandatoryPortal !== undefined) {
        return { acto: qaFlagOn(c.mandatoryActo), portal: qaFlagOn(c.mandatoryPortal) };
      }
      const bruto = c.mandatory ?? c.Mandatory;
      if (bruto !== undefined && bruto !== null && bruto !== '') {
        const m = parseInt(bruto, 10) || 0;
        return { acto: !!(m & 1), portal: !!((m & 2) >> 1) };
      }
      const ob = Number(c.obrigatorio) > 0;
      return { acto: ob, portal: false };
    }

const QA_CR_IGUAL_A = 5;

function qaCriterioDataIgualA(c) {
      let prop = c && c.propriedade;
      if (typeof prop === 'string') { try { prop = JSON.parse(prop); } catch (_) { return false; } }
      if (!Array.isArray(prop)) return false;
      return prop.some(cr => cr && cr.idx && Number(cr.codTipoValidacao) === QA_CR_IGUAL_A
        && cr.codTipoCriterio !== undefined && cr.codTipoCriterio !== null && cr.codTipoCriterio !== '');
    }

const qaTemPreenchimentoAutomatico = c => {
      if (!c) return false;
      if (Number(c.tipoObterValor) > 0) return true;            // obtém valor de uma fonte
      if (String(c.valorInicial ?? '').trim()) return true;     // valor inicial configurado
      if (String(c.valorPadrao ?? '').trim()) return true;      // valor padrão (fallback)
      if (qaCriterioDataIgualA(c)) return true;                 // critério de data "Igual a"
      return false;
    };

// Textbox "ID" / "ID do serviço": ao ser informado, o ACTO preenche os demais campos do
// formulário, então eles não precisam de cópia de campo.
const qaCampoId = c => {
      const tipo = Number(c?.codCampo);
      if (tipo && tipo !== 2) return false;
      if (!tipo && c?.tipo && !/text|caixa/.test(normTxt(c.tipo))) return false;
      return [c?.nome, c?.legenda].some(v => /^(id|idservico|iddoservico)$/.test(
        normTxt(v).replace(/^(txt|tb)[_\s-]+/, '').replace(/[^a-z0-9]/g, '')));
    };

// Saída de uma integração que tem outra entrada (ex.: o ID) para ser disparada.
const qaPreenchidoPorIntegracao = (etapa, chave) => Object.values(etapa.integracoes || {}).some(ig => {
      const parametros = ig.parametros || [];
      return parametros.some(p => qaFlagOn(p.saida) && normTxt(p.campoNome) === chave) &&
        parametros.some(p => qaFlagOn(p.entrada) && normTxt(p.campoNome) !== chave);
    });

function qaAnalisar(etapas, copias, camposIgnorados) {
      const achados = [];
      const ignorados = camposIgnorados instanceof Set ? camposIgnorados : new Set(camposIgnorados || []);
      const ref = et => ({ nome: et.nome, codEtapa: et.codEtapa });
      // Cada achado ganha um ID estável (COP-01, INT-02...) — usado para o
      // encadeamento explícito entre achados relacionados (ex.: cópia × integração)
      // e para a Tabela de Rastreio de Falhas linkar direto para o achado.
      const contadorId = {};
      const add = (tipo, severidade, refsEtapas, mensagem, extra) => {
        const n = (contadorId[tipo] = (contadorId[tipo] || 0) + 1);
        const achado = {
          id: `${tipo.slice(0, 3).toUpperCase()}-${String(n).padStart(2, '0')}`,
          tipo, severidade, etapas: [].concat(refsEtapas || []), mensagem, ...(extra || {}),
        };
        achados.push(achado);
        return achado;
      };

      const primeiraSeq = Math.min(...etapas.map(e => e.sequencia));
      const destinoDeAlgumaEtapa = new Set();
      etapas.forEach(et => et.acoes.forEach(a => a.destinos.forEach(d => destinoDeAlgumaEtapa.add(d))));

      // Campo que RECEBE cópia de campo (é destino de uma cópia configurada) chega
      // preenchido pela etapa anterior — conta como preenchimento garantido para a
      // checagem de obrigatoriedade do parâmetro de entrada de integração.
      // Chave: etapaDestino normalizada | nomeDestino normalizado.
      const recebeCopiaCampo = new Set();
      (copias || []).forEach(cp => {
        const ed = normTxt(cp.etapaDestino), nd = normTxt(cp.nomeDestino);
        if (ed && nd) recebeCopiaCampo.add(ed + '|' + nd);
      });

      etapas.forEach(et => {
        // 1) etapas sem ações
        if (!et.acoes.length) {
          add('acoes', 'critica', ref(et), `A etapa "${et.nome}" não tem nenhuma ação configurada.`);
        }

        // 2) duas (ou mais) ações com o MESMO NOME mas destinos DISTINTOS, sem
        // nenhuma condição entre elas — o ACTO não tem como decidir qual delas
        // disparar, então isso é erro (não apenas recomendação).
        if (et.acoes.length > 1) {
          const gruposPorNome = {};
          et.acoes.forEach(a => (gruposPorNome[a.nome] = gruposPorNome[a.nome] || []).push(a));
          Object.values(gruposPorNome).forEach(grupo => {
            if (grupo.length < 2) return;
            const sigDestino = a => (a.etapaSeguinteFim ? 'FIM' : '') + '|' + [...a.destinos].sort((x, y) => x - y).join(',');
            const destinosDistintos = new Set(grupo.map(sigDestino)).size > 1;
            if (destinosDistintos && !grupo.some(a => a.regras.length)) {
              add('condicoes', 'alta', ref(et),
                `A etapa "${et.nome}" tem ${grupo.length} ações "${grupo[0].nome}" com destinos diferentes e sem condição — o ACTO não sabe qual disparar.`);
            }
          });
        }

        // 3) estruturas de Administração / Execução — só acusa "faltando" quando a
        // chave foi encontrada na resposta do ACTO e veio vazia; se a chave nem existe
        // na resposta (nome de campo incerto), não vira achado.
        const partesEstrutura = [
          ['Administração', et.estruturaAdm],
          ['Execução', et.estruturaExe],
        ];
        const faltando = partesEstrutura.filter(([, info]) => info.encontrada && info.vazia).map(([label]) => label);
        if (faltando.length) {
          add('estruturas', 'alta', ref(et), `A etapa "${et.nome}" está sem estrutura de ${faltando.join(', ')}.`);
        }

        // 4) integrações sem entrada e saída; e (8) integração cujo parâmetro de
        // entrada depende de um campo sem obrigatoriedade em ACTO nem Portal — se o
        // campo pode chegar vazio, a integração quebra em runtime ao ser acionada.
        // Campo com preenchimento automático (valorPadrao) fica de fora: ele sempre
        // chega com valor, mesmo sem ser obrigatório.
        const camposPorNome = {};
        et.campos.forEach(c => { camposPorNome[normTxt(c.nome)] = c; });
        // Integração em cascata: um campo que é SAÍDA de uma integração chega
        // preenchido em runtime por ela, então usá-lo como ENTRADA de outra
        // integração — mesmo sem ser obrigatório — não é achado de obrigatoriedade
        // (o valor vem da integração anterior, não do preenchimento do usuário).
        // Mapa: campo normalizado -> conjunto das integrações que o produzem como saída.
        const saidaPorCampo = {};
        Object.entries(et.integracoes).forEach(([nomeInt, ig]) => {
          ig.parametros.filter(p => p.saida && p.campoNome).forEach(p => {
            const k = normTxt(p.campoNome);
            (saidaPorCampo[k] = saidaPorCampo[k] || new Set()).add(nomeInt);
          });
        });
        const vistosObrig = new Set();
        Object.entries(et.integracoes).forEach(([nomeInt, ig]) => {
          const temEntrada = ig.parametros.some(p => p.entrada);
          const temSaida   = ig.parametros.some(p => p.saida);
          if (!temEntrada || !temSaida) {
            const falta = [!temEntrada && 'entrada', !temSaida && 'saída'].filter(Boolean).join(' e ');
            add('integracoes', 'media', ref(et), `A integração "${nomeInt}" (etapa "${et.nome}") não tem parâmetro de ${falta}.`);
          }
          // "Ambos" verdadeiro = a MESMA linha de parâmetro é entrada E saída (mesma
          // origem e mesmo destino: entrada=1 e saida=1 na mesma linha).
          // Já um campo que é entrada numa linha e saída em OUTRA linha da integração NÃO
          // é ambos: a própria integração o produz como saída, então ele chega preenchido
          // → desconsidera esse apontamento de obrigatoriedade.
          const ambosCampos = new Set();     // campos com uma linha entrada=1 E saida=1
          const saidaNestaInt = new Set();   // campos que são saída em qualquer linha desta integração
          const entradaCampos = new Map();   // campo normalizado -> nome original (1º visto) das linhas de entrada
          ig.parametros.forEach(p => {
            if (!p.campoNome) return;
            const kn = normTxt(p.campoNome);
            if (p.entrada && p.saida) ambosCampos.add(kn);
            if (p.saida) saidaNestaInt.add(kn);
            if (p.entrada && !entradaCampos.has(kn)) entradaCampos.set(kn, p.campoNome);
          });
          entradaCampos.forEach((campoNomeOrig, kn) => {
            const c = camposPorNome[kn];
            if (!c) return;
            const dedup = nomeInt + '|' + kn;
            if (vistosObrig.has(dedup)) return;
            vistosObrig.add(dedup);
            const ob = qaObrigatorio(c);
            // A configuração bidirecional, por si só, merece revisão, mas não prova erro.
            if (ambosCampos.has(kn)) {
              const nota = (ob.acto || ob.portal)
                ? 'campo obrigatório, risco baixo'
                : 'campo não obrigatório — a integração o preenche, mas convém torná-lo obrigatório';
              add('ambos', 'informativa', ref(et),
                `Integração "${nomeInt}" (etapa "${et.nome}"): "${c.nome}" é entrada e saída na mesma linha (ambos) — ${nota}.`,
                { obrig: { codEtapa: et.codEtapa, campo: c.nome, integracao: nomeInt },
                  correcao: (ob.acto || ob.portal) ? null : { tipo: 'obrig', rotulo: `Tornar "${c.nome}" obrigatório`, codFormulario: et.codFormulario, codFormularioCampo: c.codFormularioCampo, campoNome: c.nome, etapaNome: et.nome } });
              return;
            }
            // Campo de entrada que também é saída em OUTRA linha desta integração: a própria
            // integração o produz → chega preenchido → desconsidera.
            if (saidaNestaInt.has(kn)) return;
            // Só entrada de verdade: obrigatório não pode chegar vazio → sem achado. Senão é
            // um risco situacional, a menos que haja preenchimento configurado por outra via.
            if (ob.acto || ob.portal) return;
            if (qaTemPreenchimentoAutomatico(c)) return;   // autopreenchimento (tipoObterValor/valor inicial)
            if (recebeCopiaCampo.has(normTxt(et.nome) + '|' + kn)) return;   // recebe cópia de campo
            const produtoras = saidaPorCampo[kn];
            if (produtoras && [...produtoras].some(n => n !== nomeInt)) return;   // saída de outra integração (cascata)
            add('obrigatoriedade', 'media', ref(et),
              `Integração "${nomeInt}" (etapa "${et.nome}"): "${c.nome}" é entrada mas não é obrigatório em ACTO nem Portal — pode falhar se chegar vazio.`,
              { obrig: { codEtapa: et.codEtapa, campo: c.nome, integracao: nomeInt },
                correcao: { tipo: 'obrig', rotulo: `Tornar "${c.nome}" obrigatório`, codFormulario: et.codFormulario, codFormularioCampo: c.codFormularioCampo, campoNome: c.nome, etapaNome: et.nome } });
          });
        });

        // 6) direcionamento — toda etapa, menos a primeira, precisa ser destino de alguma ação
        if (et.sequencia !== primeiraSeq && !destinoDeAlgumaEtapa.has(et.codEtapa)) {
          add('direcionamento', 'alta', ref(et), `Nenhuma ação de outra etapa aponta para "${et.nome}" — ela pode ficar inalcançável.`);
        }
      });

      // 5) nomes de campo inconsistentes entre etapas (mesmo nome normalizado,
      // mas grafia ou tipo diferente — sinal de que não é o mesmo dado)
      const porNomeNorm = {};
      etapas.forEach(et => et.campos.forEach(c => {
        const chave = normTxt(c.nome);
        if (!chave) return;
        (porNomeNorm[chave] = porNomeNorm[chave] || []).push({ etapa: et.nome, codEtapa: et.codEtapa, nome: c.nome, tipo: c.tipo || qaTipoCampo(c.codCampo) });
      }));
      Object.values(porNomeNorm).forEach(ocorrencias => {
        if (ocorrencias.length < 2) return;
        const grafias = new Set(ocorrencias.map(o => o.nome));
        const tipos   = new Set(ocorrencias.map(o => o.tipo));
        if (grafias.size > 1 || tipos.size > 1) {
          add('campos', tipos.size > 1 ? 'media' : 'baixa', ocorrencias.map(o => ({ nome: o.etapa, codEtapa: o.codEtapa })),
            `O campo "${ocorrencias[0].nome}" aparece com ${grafias.size > 1 ? 'grafias' : 'tipos'} diferentes entre as etapas: ` +
            ocorrencias.map(o => `${o.etapa} (${o.nome}${o.tipo ? ', ' + o.tipo : ''})`).join(', ') + '.');
        }
      });

      // 7) cópias de campo — heurística: a cópia é validada SEGUNDO O DESTINO DAS AÇÕES.
      // Para cada ação que leva de uma etapa a outra (de → para), a ausência de cópia
      // direta de um campo repetido é um indício a investigar. Se nenhuma ação leva a um
      // destino, aquele par não é validado. A última etapa (sem ação para outra etapa)
      // naturalmente não gera cobrança de cópia para frente.
      // O "sentido do fluxo" vem da topologia das ações (não do campo "sequencia", que nem
      // sempre reflete a ordem real): uma ação que volta para uma etapa já alcançada antes
      // é retorno/reprovação e não é cobrada.
      const porEtapa = {}; etapas.forEach(et => { porEtapa[et.codEtapa] = et; });
      const copiaExiste = (etapaFonte, campoFonte, etapaDestino, campoDestino) => copias.some(c =>
        normTxt(c.etapaFonte) === normTxt(etapaFonte) && normTxt(c.nomeFonte) === normTxt(campoFonte) &&
        normTxt(c.etapaDestino) === normTxt(etapaDestino) && normTxt(c.nomeDestino) === normTxt(campoDestino));

      // Ordem do fluxo por BFS a partir da 1ª etapa, seguindo os destinos das ações.
      const ordemFluxo = {};
      (function () {
        const inicio = etapas.find(e => e.sequencia === primeiraSeq) || etapas[0];
        if (!inicio) return;
        ordemFluxo[inicio.codEtapa] = 0;
        const fila = [inicio.codEtapa];
        while (fila.length) {
          const cod = fila.shift();
          const et = porEtapa[cod];
          if (!et) continue;
          et.acoes.forEach(a => a.destinos.forEach(d => {
            if (porEtapa[d] && ordemFluxo[d] === undefined) { ordemFluxo[d] = ordemFluxo[cod] + 1; fila.push(d); }
          }));
        }
      })();

      const vistos = new Set();
      etapas.forEach(de => de.acoes.forEach(a => a.destinos.forEach(codDestino => {
        const para = porEtapa[codDestino];
        if (!para || para.codEtapa === de.codEtapa) return;
        const od = ordemFluxo[de.codEtapa], op = ordemFluxo[para.codEtapa];
        if (od === undefined || op === undefined || op <= od) return;   // só valida avanço no fluxo (ignora retorno/reprovação)
        const camposDe = new Set(de.campos.map(c => normTxt(c.nome)));
        para.campos.forEach(c => {
          const chave = normTxt(c.nome);
          if (!chave || chave.startsWith('lbl_') || !camposDe.has(chave)) return;   // LBL_ é rótulo/exibição, não dado a copiar
          if (ignorados.has(chave)) return;   // campo que o usuário mandou ignorar na checagem de cópia
          const k = de.nome + '|' + para.nome + '|' + chave;
          if (vistos.has(k) || copiaExiste(de.nome, c.nome, para.nome, c.nome)) return;
          vistos.add(k);
          // Preenchimento garantido no destino: não é apontado, nem como informativo.
          if (qaTemPreenchimentoAutomatico(c)) return;
          if (!qaCampoId(c) && para.campos.some(x => x !== c && qaCampoId(x))) return;
          if (qaPreenchidoPorIntegracao(para, chave)) return;
          const campoFonte = de.campos.find(x => normTxt(x.nome) === chave);
          const alternativas = [];
          (copias || []).filter(cp => normTxt(cp.etapaDestino) === normTxt(para.nome) &&
            normTxt(cp.nomeDestino) === chave).forEach(cp => {
            alternativas.push(`cópia configurada de "${cp.nomeFonte || '?'}" em "${cp.etapaFonte || '?'}"`);
          });
          const contexto = alternativas.length
            ? ` Possíveis origens no destino: ${alternativas.join('; ')}.`
            : '';
          add('copias', 'informativa', [ref(de), ref(para)],
            `O campo "${c.nome}" existe em "${de.nome}" e "${para.nome}", mas não há cópia direta entre elas.${contexto} ` +
            'A necessidade da cópia é inconclusiva: verifique regras, fórmulas e se alterações da etapa anterior chegam ao destino antes de corrigir.',
            { copia: { deNome: de.nome, deCod: de.codEtapa, paraNome: para.nome, paraCod: para.codEtapa, campo: c.nome, alternativas },
              correcao: { tipo: 'copia', rotulo: `Criar cópia de "${c.nome}" (${de.nome} → ${para.nome}) após validação`, deCod: de.codEtapa, deNome: de.nome, paraCod: para.codEtapa, paraNome: para.nome, campo: c.nome, idFonte: campoFonte && campoFonte.codFormularioCampo, idDestino: c.codFormularioCampo } });
        });
      })));

      // Encadeamento explícito cópia × integração/obrigatoriedade: um campo usado
      // como parâmetro de entrada de integração sem obrigatoriedade garantida é
      // ainda mais arriscado quando esse mesmo campo/etapa também é destino de uma
      // cópia de campo ausente — o valor pode nunca chegar, por nenhum dos dois
      // caminhos. Linka os dois achados nos dois sentidos (texto + a.relacionados),
      // usando os IDs que o add() já atribuiu.
      const copiaPorDestino = {};
      achados.filter(a => a.tipo === 'copias').forEach(a => {
        const chave = a.copia.paraCod + '|' + normTxt(a.copia.campo);
        (copiaPorDestino[chave] = copiaPorDestino[chave] || []).push(a);
      });
      achados.filter(a => a.tipo === 'obrigatoriedade').forEach(a => {
        const chave = a.obrig.codEtapa + '|' + normTxt(a.obrig.campo);
        const relacionadas = copiaPorDestino[chave];
        if (!relacionadas || !relacionadas.length) return;
        const ids = relacionadas.map(r => r.id);
        a.relacionados = ids;
        a.mensagem += ` Encadeamento: também está entre as cópias ausentes (${ids.join(', ')}) — o valor pode nunca chegar.`;
        relacionadas.forEach(r => {
          r.relacionados = (r.relacionados || []).concat(a.id);
          r.mensagem += ` Encadeamento: também é entrada de integração sem obrigatoriedade garantida (${a.id}).`;
        });
      });

      return achados;
    }
export { normTxt, QA_TIPO_CAMPO, qaTipoCampo, qaFlagOn, qaObrigatorio, QA_CR_IGUAL_A, qaCriterioDataIgualA, qaTemPreenchimentoAutomatico, qaCampoId, qaAnalisar };

export function fluxoAchatarServicos(bruto) {
  return (Array.isArray(bruto) ? bruto : []).map(f => ({
    codFluxo: parseInt(f.codFluxo, 10) || 0,
    nome: f.nome || '',
    descricao: f.descricao || '',
    servicos: Array.isArray(f.servicos)
      ? f.servicos.filter(s => s && s.codCatalogo != null)
        .map(s => ({ catalogo: s.codCatalogo, nome: s.nome || '' }))
      : [],
  })).filter(f => f.codFluxo > 0);
}
