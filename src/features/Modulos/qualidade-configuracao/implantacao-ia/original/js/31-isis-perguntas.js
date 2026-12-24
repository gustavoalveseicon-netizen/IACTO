    // Dúvida da Ísis num quadro com título e respostas (como a pergunta do Copilot no VS Code).
    // Contrato: {"perguntas":[{"titulo","pergunta","opcoes":[{"rotulo","descricao"}],"multipla"}]}
    function copLerPerguntas(obj) {
      const lista = Array.isArray(obj?.perguntas) ? obj.perguntas
        : obj?.pergunta && typeof obj.pergunta === 'object' ? [obj.pergunta] : [];
      return lista.slice(0, 4).map(p => ({
        titulo: String(p?.titulo || '').slice(0, 80),
        pergunta: String(p?.pergunta || p?.texto || '').slice(0, 400),
        multipla: !!p?.multipla,
        opcoes: (Array.isArray(p?.opcoes) ? p.opcoes : []).slice(0, 8)
          .map(o => (typeof o === 'string' ? { rotulo: o, descricao: '' }
            : { rotulo: String(o?.rotulo || ''), descricao: String(o?.descricao || '') }))
          .filter(o => o.rotulo)
      })).filter(p => p.pergunta || p.titulo);
    }

    let copPerguntaSeq = 0;

    // Monta o quadro na conversa e chama `aoResponder(texto)` uma única vez.
    function copPerguntar(perguntas, aoResponder = copResponderPergunta) {
      const el = (tag, classe, texto) => {
        const e = document.createElement(tag);
        if (classe) e.className = classe;
        if (texto) e.textContent = texto;
        return e;
      };
      const caixa = el('form', 'cop-pergunta');
      const seq = ++copPerguntaSeq;
      const grupos = perguntas.map((p, i) => {
        const grupo = el('fieldset', 'cop-pergunta-grupo');
        grupo.appendChild(el('legend', 'cop-pergunta-titulo', p.titulo || 'Pergunta ' + (i + 1)));
        if (p.pergunta) grupo.appendChild(el('p', 'cop-pergunta-texto', p.pergunta));
        const marcas = p.opcoes.map(o => {
          const linha = el('label', 'cop-pergunta-opcao');
          const marca = el('input');
          marca.type = p.multipla ? 'checkbox' : 'radio';
          marca.name = 'cop-pergunta-' + seq + '-' + i;
          marca.value = o.rotulo;
          const corpo = el('span');
          corpo.appendChild(el('b', '', o.rotulo));
          if (o.descricao) corpo.appendChild(el('small', '', o.descricao));
          linha.appendChild(marca);
          linha.appendChild(corpo);
          grupo.appendChild(linha);
          return marca;
        });
        const outra = el('input', 'cop-pergunta-outra');
        outra.type = 'text';
        outra.placeholder = p.opcoes.length ? 'Outra resposta…' : 'Sua resposta…';
        outra.setAttribute('aria-label', 'Outra resposta: ' + (p.titulo || p.pergunta));
        // escrever numa caixa de escolha única tira a marcação da opção
        outra.oninput = () => { if (!p.multipla && outra.value) marcas.forEach(m => { m.checked = false; }); };
        marcas.forEach(m => { m.onchange = () => { if (!p.multipla && m.checked) outra.value = ''; }; });
        grupo.appendChild(outra);
        caixa.appendChild(grupo);
        return { p, marcas, outra };
      });
      const aviso = el('p', 'cop-pergunta-aviso');
      aviso.setAttribute('role', 'alert');
      const acoes = el('div', 'cop-pergunta-acoes');
      const pular = el('button', 'btn-s', 'Pular');
      pular.type = 'button';
      const enviar = el('button', 'btn-a', 'Enviar resposta');
      enviar.type = 'submit';
      acoes.appendChild(pular);
      acoes.appendChild(enviar);
      caixa.appendChild(aviso);
      caixa.appendChild(acoes);

      const concluir = respostas => {
        if (cop.ocupado) { aviso.textContent = 'Espere a resposta anterior terminar.'; return; }
        aviso.textContent = '';
        caixa.classList.add('respondida');
        caixa.querySelectorAll('input, button').forEach(c => { c.disabled = true; });
        aoResponder(grupos.map((g, i) => (g.p.titulo || g.p.pergunta) + ': ' + respostas[i]).join('\n'));
      };
      caixa.onsubmit = e => {
        e.preventDefault();
        const respostas = grupos.map(g => [...g.marcas.filter(m => m.checked).map(m => m.value), g.outra.value.trim()]
          .filter(Boolean).join(', '));
        if (respostas.some(r => !r)) { aviso.textContent = 'Escolha uma opção ou escreva a resposta.'; return; }
        concluir(respostas);
      };
      pular.onclick = () => concluir(grupos.map(() => 'sem preferência, decida o mais razoável e siga'));

      const bolha = copBolha('Ísis', '', 'cop-msg-pergunta');
      bolha.appendChild(caixa);
      $('copMsgs').scrollTop = $('copMsgs').scrollHeight;
      return caixa;
    }

    // A resposta segue a conversa, no mesmo destino do pedido que gerou a dúvida.
    function copResponderPergunta(texto) {
      copConsultasSeguidas = 0;
      copConsultasFeitas.clear();
      if (cop.modo !== 'auto') { copPrepararManual(copMontarPedido(texto), texto); copAbrirChat(); return; }
      copMandar(texto, texto);
    }
