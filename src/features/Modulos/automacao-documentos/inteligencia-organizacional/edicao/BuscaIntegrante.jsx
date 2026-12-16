import { useEffect, useRef, useState } from 'react';
import { ErroHttp } from '../services/actoEstruturas.js';
import { pesquisarUsuarios } from '../services/edicaoService.js';
import { MIN_BUSCA, lerUsuariosDisponiveis, mensagemCurta } from '../lib/edicaoEstrutura.js';

const ESPERA_MS = 300;

// Pesquisa de integrantes para adicionar à estrutura (a partir de 3 letras; o ACTO só pesquisa em minúsculas). Quem já
// é integrante não é sugerido. Respostas atrasadas de uma pesquisa anterior (ou de outra estrutura) são descartadas.
// O pai usa `key` = estrutura selecionada: trocar de estrutura limpa a busca.
export default function BuscaIntegrante({ sessao, codEstrutura, desabilitada, vinculados, onAdicionar, onExpirou }) {
  const [valor, setValor] = useState('');
  const [aviso, setAviso] = useState('');
  const [sugestoes, setSugestoes] = useState([]);
  const sequencia = useRef(0);
  const espera = useRef(null);
  const lista = useRef(null);
  const campo = useRef(null);
  const vinculadosRef = useRef(vinculados);
  vinculadosRef.current = vinculados;

  useEffect(() => () => { clearTimeout(espera.current); sequencia.current++; }, []);

  const limpar = () => {
    clearTimeout(espera.current);
    sequencia.current++;
    setValor('');
    setAviso('');
    setSugestoes([]);
  };

  async function pesquisar(termo) {
    const minha = ++sequencia.current;
    setAviso('Pesquisando…');
    let itens;
    try {
      itens = await pesquisarUsuarios(sessao, { codEstrutura, termo });
    } catch (erro) {
      if (minha !== sequencia.current) return;
      if (erro instanceof ErroHttp && erro.status === 401) { onExpirou(); return; }
      setSugestoes([]);
      setAviso(`Não foi possível pesquisar: ${mensagemCurta(erro)}.`);
      return;
    }
    if (minha !== sequencia.current) return;
    const disponiveis = lerUsuariosDisponiveis(itens, vinculadosRef.current());
    setSugestoes(disponiveis);
    if (!disponiveis.length) {
      setAviso(itens.length ? 'Todos os integrantes encontrados já fazem parte desta estrutura.' : 'Nenhum integrante encontrado.');
    } else {
      setAviso(`${disponiveis.length.toLocaleString('pt-BR')} integrante(s) encontrado(s). Escolha um para adicionar.`);
    }
  }

  function aoDigitar(evento) {
    const texto = evento.target.value;
    setValor(texto);
    clearTimeout(espera.current);
    sequencia.current++;
    setSugestoes([]);
    const termo = texto.trim();
    if (termo.length < MIN_BUSCA) { setAviso(termo ? `Digite ao menos ${MIN_BUSCA} letras para pesquisar.` : ''); return; }
    setAviso('');
    espera.current = setTimeout(() => pesquisar(termo), ESPERA_MS);
  }

  const botoes = () => [...(lista.current?.querySelectorAll('button') || [])];

  function teclaNoCampo(evento) {
    if (evento.key === 'ArrowDown') { botoes()[0]?.focus(); evento.preventDefault(); }
    else if (evento.key === 'Escape') setSugestoes([]);
  }

  function teclaNaLista(evento) {
    const itens = botoes();
    const indice = itens.indexOf(document.activeElement);
    if (evento.key === 'ArrowDown') { itens[Math.min(indice + 1, itens.length - 1)]?.focus(); evento.preventDefault(); }
    else if (evento.key === 'ArrowUp') { (indice > 0 ? itens[indice - 1] : campo.current).focus(); evento.preventDefault(); }
    else if (evento.key === 'Escape') { setSugestoes([]); campo.current.focus(); }
  }

  function escolher(item) {
    limpar();
    onAdicionar(item.codUsuario, item.nome);
  }

  return (
    <>
      <label className="io-detalhes-label" htmlFor="io-detalhes-adicionar-integrante">Pesquisar Integrantes</label>
      <div className="io-detalhes-busca-integrante">
        <input ref={campo} className="io-detalhes-input" id="io-detalhes-adicionar-integrante" type="text" autoComplete="off" role="combobox"
          aria-expanded={sugestoes.length > 0} aria-controls="io-detalhes-sugestoes" aria-autocomplete="list"
          placeholder="Escreva nome ou sobrenome de um integrante para buscar e adicionar" disabled={desabilitada}
          value={valor} onChange={aoDigitar} onKeyDown={teclaNoCampo} />
        <ul ref={lista} className="io-detalhes-sugestoes" id="io-detalhes-sugestoes" role="listbox" aria-label="Integrantes encontrados"
          hidden={!sugestoes.length} onKeyDown={teclaNaLista}>
          {sugestoes.map(item => (
            <li key={item.codUsuario} role="none">
              <button type="button" role="option" aria-selected="false" onClick={() => escolher(item)}>{item.titulo}</button>
            </li>
          ))}
        </ul>
      </div>
      {aviso && <p className="io-detalhes-busca-estado" role="status">{aviso}</p>}
    </>
  );
}
