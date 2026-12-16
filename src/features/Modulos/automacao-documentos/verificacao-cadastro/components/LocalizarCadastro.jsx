import { useState } from 'react';
import { ArrowRight, UserMinus } from 'lucide-react';
import { TIPOS_BUSCA, formatarCpf, validarCriterio } from '../lib/validacao.js';

// Tela 02 · Localizar cadastro. O valor digitado fica só no estado desta tela.
export default function LocalizarCadastro({ aoContinuar, aoDesligamento, inicial }) {
  const [tipo, setTipo] = useState(inicial?.tipo || 'cpf');
  const [valor, setValor] = useState(inicial?.valorDigitado || '');
  const [estruturas, setEstruturas] = useState(Boolean(inicial?.incluirEstruturas));
  const [grupos, setGrupos] = useState(Boolean(inicial?.incluirGrupos));
  const [tocado, setTocado] = useState(false);
  const definicao = TIPOS_BUSCA.find((item) => item.id === tipo);
  const validacao = validarCriterio({ tipo, valor });
  const mostrarErro = tocado && valor.trim() && !validacao.ok;

  function mudarTipo(novo) {
    setTipo(novo);
    setValor('');
    setTocado(false);
  }

  function limpar() {
    setValor('');
    setEstruturas(false);
    setGrupos(false);
    setTocado(false);
  }

  function enviar(event) {
    event.preventDefault();
    setTocado(true);
    if (!validacao.ok) return;
    aoContinuar({ tipo, valor: validacao.valor, valorDigitado: valor, incluirEstruturas: estruturas, incluirGrupos: grupos });
  }

  return (
    <form className="aos-box vc-form" onSubmit={enviar} noValidate>
      <span className="eyebrow">CONSULTA EM MÚLTIPLOS AMBIENTES</span>
      <h2>Localizar cadastro</h2>
      <p className="aos-muted">Informe um dado para pesquisar e depois escolha onde consultar. A pessoa pesquisada não precisa informar senha.</p>

      <fieldset className="vc-tipos">
        <legend>Buscar por</legend>
        {TIPOS_BUSCA.map((item) => (
          <label key={item.id} className={tipo === item.id ? 'vc-tipo vc-tipo--ativo' : 'vc-tipo'}>
            <input type="radio" name="tipo-busca" value={item.id} checked={tipo === item.id} onChange={() => mudarTipo(item.id)} />
            {item.rotulo}
          </label>
        ))}
      </fieldset>

      <label className="vc-campo">{definicao.rotulo}
        <input
          value={valor}
          onChange={(event) => setValor(tipo === 'cpf' ? formatarCpf(event.target.value) : event.target.value)}
          onBlur={() => setTocado(true)}
          placeholder={definicao.placeholder}
          type={tipo === 'email' ? 'email' : 'text'}
          inputMode={tipo === 'cpf' ? 'numeric' : tipo === 'email' ? 'email' : 'text'}
          autoComplete="off" spellCheck="false" maxLength={tipo === 'nome' ? 120 : 254}
          aria-invalid={mostrarErro || undefined} aria-describedby="vc-erro-valor"
        />
      </label>
      <p id="vc-erro-valor" className="vc-erro-campo" role={mostrarErro ? 'alert' : undefined}>{mostrarErro ? validacao.erro : ''}</p>

      <fieldset className="vc-incluir">
        <legend>Incluir na pesquisa</legend>
        <label><input type="checkbox" checked={estruturas} onChange={(event) => setEstruturas(event.target.checked)} /> Estruturas organizacionais</label>
        <label><input type="checkbox" checked={grupos} onChange={(event) => setGrupos(event.target.checked)} /> Grupos e permissões do usuário</label>
        <p className="aos-muted">Estruturas exigem varrer todas as estruturas do ambiente, o que demora mais. Grupos e permissões aparecem como “não consultado” enquanto não houver API autorizada para isso.</p>
      </fieldset>

      {tipo === 'nome' && <p className="aos-muted">O nome pode trazer mais de uma pessoa. Para reduzir ambiguidades, prefira CPF ou e-mail quando disponíveis.</p>}

      <div className="vc-acoes">
        <button type="submit" className="aos-primary" disabled={!validacao.ok}>Continuar para ambientes <ArrowRight size={15} /></button>
        <button type="button" className="aos-secondary" onClick={limpar}>Limpar</button>
        <button type="button" className="aos-secondary vc-acao-lateral" onClick={aoDesligamento}><UserMinus size={15} /> Desligamento de colaborador</button>
      </div>
    </form>
  );
}
