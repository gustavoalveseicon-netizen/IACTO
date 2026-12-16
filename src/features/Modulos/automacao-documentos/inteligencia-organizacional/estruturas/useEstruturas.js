import { useCallback, useEffect, useRef, useState } from 'react';
import { ErroHttp } from '../services/actoEstruturas.js';
import { calcularTotais, contarLinhas, listarEstruturas } from '../services/estruturasService.js';

// Lê a lista das estruturas pai e os totais direto do ACTO. Tudo é cancelado ao desmontar
// (ou ao recarregar) e nenhum estado é alterado depois disso.
export default function useEstruturas({ sessao, cliente, onExpirou }) {
  const [carga, setCarga] = useState({ n: 0, forcar: false });
  const [lista, setLista] = useState({ status: 'carregando', itens: [], erro: '' });
  const [totais, setTotais] = useState(null);
  const [contagens, setContagens] = useState({});
  const ctlRef = useRef(null);
  const sessaoRef = useRef(sessao);
  const clienteRef = useRef(cliente);
  const expirouRef = useRef(onExpirou);
  useEffect(() => {
    sessaoRef.current = sessao;
    clienteRef.current = cliente;
    expirouRef.current = onExpirou;
  });

  const idCliente = cliente.id ?? cliente.valor;
  useEffect(() => {
    const ctl = { cancelado: false, contando: new Set(), feitas: new Set() };
    ctl.expirar = () => {
      if (ctl.cancelado) return;
      ctl.cancelado = true;
      expirouRef.current?.();
    };
    ctlRef.current = ctl;
    const s = sessaoRef.current, c = clienteRef.current;
    setLista({ status: 'carregando', itens: [], erro: '' });
    setTotais(null);
    setContagens({});

    const falhou = (e, aoFalhar) => {
      if (ctl.cancelado) return;
      if (e instanceof ErroHttp && e.status === 401) return ctl.expirar();
      aoFalhar(e.message || 'erro desconhecido');
    };

    calcularTotais(s, c, { cancelado: () => ctl.cancelado, aoProgresso: r => { if (!ctl.cancelado) setTotais(r); } })
      .catch(e => falhou(e, erro => setTotais({ erro })));

    listarEstruturas(s, c, { forcar: carga.forcar })
      .then(({ itens }) => { if (!ctl.cancelado) setLista({ status: 'ok', itens, erro: '' }); })
      .catch(e => falhou(e, erro => {
        setLista({ status: 'erro', itens: [], erro });
        setTotais(atual => atual || { erro });
      }));

    return () => { ctl.cancelado = true; };
  }, [sessao.token, sessao.ambiente, idCliente, carga]);

  // Conta integrantes e serviços das linhas (até 5 em paralelo, no serviço). As linhas visíveis furam a fila
  // (a consulta repetida reaproveita a que já está em andamento); o restante é contado uma vez por carga.
  const contar = useCallback(async (linhas, { visiveis = false } = {}) => {
    const ctl = ctlRef.current;
    if (!ctl || ctl.cancelado) return;
    const novas = linhas.filter(l => l.codigo != null && !ctl.feitas.has(l.codigo) && (visiveis || !ctl.contando.has(l.codigo)));
    if (!novas.length) return;
    novas.forEach(l => ctl.contando.add(l.codigo));
    try {
      await contarLinhas(sessaoRef.current, clienteRef.current, novas.map(l => ({ codigo: l.codigo, integrantes: null, servicos: null })),
        linha => {
          if (ctl.cancelado) return;
          ctl.feitas.add(linha.codigo);
          setContagens(atual => ({ ...atual, [linha.codigo]: { integrantes: linha.integrantes, servicos: linha.servicos } }));
        }, () => ctl.cancelado);
    } catch (e) {
      if (e instanceof ErroHttp && e.status === 401) ctl.expirar();
    }
  }, []);

  const recarregar = useCallback((forcar = true) => setCarga(atual => ({ n: atual.n + 1, forcar })), []);

  return { lista, totais, contagens, contar, recarregar };
}
