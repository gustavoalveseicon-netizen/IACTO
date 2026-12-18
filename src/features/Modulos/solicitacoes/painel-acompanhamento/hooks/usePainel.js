import { useCallback, useEffect, useRef, useState } from 'react';
import { apiPainel, carregarSolicitacoes } from '../services/painelService.js';

export default function usePainel(sessao, onExpirar) {
  const [servicos, setServicos] = useState([]);
  const [codigos, setCodigos] = useState([]);
  const [consulta, setConsulta] = useState(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [progresso, setProgresso] = useState(null);
  const [repeticao, setRepeticao] = useState(0);
  const [minutos, setMinutos] = useState(5);
  const [ativo, setAtivo] = useState(false);
  const [restante, setRestante] = useState(300);
  const controller = useRef(null);
  const emCurso = useRef(false);
  const interromper = useCallback(() => {
    controller.current?.abort();
    emCurso.current = false;
    setOcupado(false); setAtivo(false); setProgresso(null);
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    interromper(); setCodigos([]); setConsulta(null); setServicos([]); setErro('');
    if (!sessao) return () => abort.abort();
    setCarregando(true);
    apiPainel(sessao, '/servicos', { signal: abort.signal }).then(d => {
      if (!Array.isArray(d?.servicos)) throw new Error('O servidor não devolveu o catálogo.');
      if (!abort.signal.aborted) setServicos(d.servicos);
    }).catch(e => {
      if (abort.signal.aborted) return;
      if (e.status === 401) onExpirar();
      else setErro(`Não foi possível carregar serviços: ${e.message}`);
    }).finally(() => { if (!abort.signal.aborted) setCarregando(false); });
    return () => { abort.abort(); controller.current?.abort(); };
  }, [sessao, repeticao, interromper, onExpirar]);

  const selecionar = useCallback(novos => {
    interromper(); setCodigos([...new Set(novos)]); setConsulta(null); setErro('');
  }, [interromper]);
  const buscar = useCallback(async () => {
    if (!sessao || !codigos.length || emCurso.current) return;
    const abort = new AbortController();
    controller.current = abort; emCurso.current = true;
    setOcupado(true); setErro(''); setProgresso({ feitos: 0, total: Math.ceil(codigos.length / 3) });
    try {
      const dados = await carregarSolicitacoes(sessao, codigos, { signal: abort.signal,
        onProgresso: p => { if (!abort.signal.aborted) setProgresso(p); } });
      if (!abort.signal.aborted) setConsulta(dados);
    } catch (e) {
      if (!abort.signal.aborted) {
        if (e.status === 401) onExpirar();
        else setErro(`${e.message}${consulta ? ' A última leitura permanece desatualizada.' : ''}`);
      }
    } finally {
      if (!abort.signal.aborted) { emCurso.current = false; setOcupado(false); setProgresso(null); }
    }
  }, [sessao, codigos, consulta, onExpirar]);
  const ultimaBusca = useRef(buscar);
  useEffect(() => { ultimaBusca.current = buscar; }, [buscar]);
  useEffect(() => {
    if (!ativo) { setRestante(minutos * 60); return undefined; }
    let vivo = true;
    let prazo = Date.now() + minutos * 60000;
    const timer = setInterval(() => {
      setRestante(Math.max(0, Math.ceil((prazo - Date.now()) / 1000)));
      if (Date.now() >= prazo && !emCurso.current) {
        prazo = Infinity;
        ultimaBusca.current().finally(() => { if (vivo) prazo = Date.now() + minutos * 60000; });
      }
    }, 1000);
    return () => { vivo = false; clearInterval(timer); };
  }, [ativo, minutos]);
  function definirMinutos(valor) {
    if (!Number.isInteger(valor) || valor < 1 || valor > 60) { setErro('O intervalo deve ser de 1 a 60 minutos.'); return; }
    setMinutos(valor); setErro('');
  }
  return { servicos, codigos, selecionar, consulta, erro, carregando, ocupado, progresso,
    buscar, interromper, repetir: () => setRepeticao(v => v + 1), minutos, definirMinutos,
    ativo, alternarTimer: () => setAtivo(v => !v), restante };
}
