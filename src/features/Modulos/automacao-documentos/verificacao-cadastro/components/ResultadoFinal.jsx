import { ESTADOS } from '../lib/validacao.js';

// Conteúdo do resultado final: indicadores + um bloco por ambiente com o resultado de cada cliente.
// Usado no popup (ao concluir) e no fim da página, para mostrarem sempre a mesma coisa.
export default function ResultadoFinal({ resumo, resultado }) {
  const { contagem, ambientes, totalPessoas } = resultado;
  return (
    <div className="vc-final">
      <p className="vc-criterio">{resumo}</p>
      <dl className="vc-indicadores" aria-label="Resultado da verificação">
        <div className="vc-indicador vc-indicador--ok"><dt>Cadastro encontrado</dt><dd>{contagem.encontrados}</dd></div>
        <div className="vc-indicador vc-indicador--neutro"><dt>Não encontrado</dt><dd>{contagem.naoEncontrados}</dd></div>
        {contagem.revisar > 0 && <div className="vc-indicador vc-indicador--aviso"><dt>Revisar</dt><dd>{contagem.revisar}</dd></div>}
        <div className="vc-indicador vc-indicador--erro"><dt>Não verificado</dt><dd>{contagem.naoVerificados}</dd></div>
      </dl>
      <p className="aos-muted">{totalPessoas ? `${totalPessoas} cadastro(s) localizado(s) no total.` : 'Nenhum cadastro foi localizado.'}</p>

      <ul className="vc-final-ambientes">
        {ambientes.map((ambiente) => (
          <li key={ambiente.chave} className={`vc-final-ambiente vc-final-ambiente--${ambiente.tom}`}>
            <div className="vc-final-topo">
              <strong>{ambiente.rotulo}</strong>
              <span className={`vc-estado vc-estado--${ambiente.tom}`}>{ambiente.rotuloEstado}</span>
            </div>
            {ambiente.motivo && <small className="vc-final-motivo">{ambiente.motivo}</small>}
            {ambiente.clientes.length > 0 && (
              <ul className="vc-final-clientes">
                {ambiente.clientes.map((cliente) => (
                  <li key={cliente.id}>
                    <span className="vc-final-cliente">{cliente.nome}</span>
                    <span className={`vc-estado vc-estado--${cliente.tom}`}>{ESTADOS[cliente.estado]?.rotulo || cliente.rotuloEstado}</span>
                    {cliente.pessoas.map((pessoa, indice) => (
                      <span key={`${pessoa.cpf}-${indice}`} className="vc-final-pessoa">
                        {pessoa.nome} · CPF {pessoa.cpf} · {pessoa.email}
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
