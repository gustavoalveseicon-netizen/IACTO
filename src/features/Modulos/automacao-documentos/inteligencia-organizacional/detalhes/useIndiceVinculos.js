import { useCallback, useEffect, useRef, useState } from 'react';
import { ErroHttp } from '../services/actoEstruturas.js';
import { limparCacheVinculos } from '../services/estruturasService.js';
import { montarIndice } from '../services/vinculosService.js';
import { mensagemCurta } from '../lib/edicaoEstrutura.js';

const ESPERA_PROGRESSO_MS = 300;

// Índice de vínculos de toda a organização para as Ferramentas adicionais da Tela 2 (pesquisa e ações). Só lê o ACTO.
// O índice só é montado quando o usuário abre um dos cartões (`ativar`). Durante a indexação os resultados são
// redesenhados no máximo a cada 300 ms. `versaoAlteracoes` muda quando a tela grava algo no ACTO: o índice mostrado
// pode estar velho, então só avisa (não refaz sozinho: são muitas consultas) e deixa o "Atualizar índice" ao usuário.
export default function useIndiceVinculos({ sessao, cliente, versaoAlteracoes, onExpirou }) {
  const [estado, setEstado] = useState({ indice: null, retrato: null, indexando: false, erro: '', desatualizado: false });
  const geracao = useRef(0);
  const atual = useRef(estado);
  const espera = useRef(null);
  const expirou = useRef(onExpirou);
  expirou.current = onExpirou;

  const definir = useCallback(mudanca => {
    atual.current = { ...atual.current, ...mudanca };
    setEstado(atual.current);
  }, []);

  const indexar = useCallback(async () => {
    const minha = ++geracao.current;
    definir({ indexando: true, desatualizado: false, erro: '', indice: null, retrato: null });
    const cancelado = () => minha !== geracao.current;
    let final = null;
    try {
      final = await montarIndice(sessao, cliente, {
        cancelado,
        aoProgresso: parcial => {
          if (cancelado()) return;
          atual.current = { ...atual.current, retrato: parcial, indice: parcial.indice };
          if (espera.current) return;
          espera.current = setTimeout(() => { espera.current = null; if (!cancelado()) setEstado(atual.current); }, ESPERA_PROGRESSO_MS);
        }
      });
    } catch (erro) {
      if (cancelado()) return;
      clearTimeout(espera.current);
      espera.current = null;
      if (erro instanceof ErroHttp && erro.status === 401) { expirou.current(); return; }
      definir({ indexando: false, erro: mensagemCurta(erro) });
      return;
    }
    if (cancelado() || !final) return;
    clearTimeout(espera.current);
    espera.current = null;
    definir({ indexando: false, retrato: final, indice: final.indice });
  }, [sessao, cliente, definir]);

  const ativar = useCallback(() => {
    if (!atual.current.indice && !atual.current.indexando) indexar();
  }, [indexar]);

  const atualizar = useCallback(() => {
    if (atual.current.indexando) return;
    limparCacheVinculos(sessao, cliente);
    indexar();
  }, [sessao, cliente, indexar]);

  useEffect(() => {
    if (!versaoAlteracoes) return;
    limparCacheVinculos(sessao, cliente);
    definir({ desatualizado: true });
  }, [versaoAlteracoes, sessao, cliente, definir]);

  useEffect(() => () => { geracao.current++; clearTimeout(espera.current); espera.current = null; }, []);

  return { ...estado, ativar, atualizar };
}
