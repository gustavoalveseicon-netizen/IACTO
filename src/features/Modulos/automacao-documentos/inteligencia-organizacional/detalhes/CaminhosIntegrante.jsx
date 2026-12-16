import DialogoModal from './DialogoModal.jsx';
import { estruturasDoIntegrante } from '../lib/vinculos.js';

// "Saber mais": todas as estruturas (com o caminho completo) em que o integrante aparece no índice.
export default function CaminhosIntegrante({ chave, indice, retrato, onFechar }) {
  const dados = chave && indice ? estruturasDoIntegrante(indice, chave) : null;
  const notas = [];
  if (dados) {
    if (retrato && !retrato.concluido) notas.push('A indexação ainda está em andamento; esta lista pode estar incompleta.');
    if (!indice.caminhos.hierarquiaInformada && indice.estruturas.length > 1) notas.push('O ACTO não informou a estrutura superior; cada caminho mostra só o nome da estrutura.');
  }
  return (
    <DialogoModal aberto={!!dados} onFechar={onFechar} titulo="Estruturas do integrante">
      {dados && (
        <div className="io-detalhes-dialogo-form">
          <header className="io-detalhes-dialogo-cabecalho">
            <h2>{dados.nome || 'Integrante'}</h2>
            <p>{dados.estruturas.length === 1 ? 'Aparece em 1 estrutura. Caminho completo:' : `Aparece em ${dados.estruturas.length.toLocaleString('pt-BR')} estruturas. Caminhos completos:`}</p>
          </header>
          <div className="io-detalhes-dialogo-corpo">
            {notas.length > 0 && <p className="io-detalhes-dialogo-alerta">{notas.join(' ')}</p>}
            <ol className="io-detalhes-caminhos">
              {dados.estruturas.map(estrutura => (
                <li key={estrutura.codigo} aria-label={'Caminho completo: ' + estrutura.caminho.join(' > ')}>
                  {estrutura.caminho.map((passo, posicao) => (
                    <span key={posicao}>
                      {posicao > 0 && <span className="io-detalhes-caminho-separador" aria-hidden="true">›</span>}
                      <span className="io-detalhes-caminho-no">{passo}</span>
                    </span>
                  ))}
                </li>
              ))}
            </ol>
          </div>
          <footer className="io-detalhes-dialogo-acoes">
            <button type="button" className="io-detalhes-botao-cinza" data-foco-inicial onClick={onFechar}>Fechar</button>
          </footer>
        </div>
      )}
    </DialogoModal>
  );
}
