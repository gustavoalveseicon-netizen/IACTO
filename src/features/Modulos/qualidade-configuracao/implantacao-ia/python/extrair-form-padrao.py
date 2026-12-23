#!/usr/bin/env python3
"""
Extrai o FORMULÁRIO PADRÃO (cabeçalho "Identificação do Interessado" + rodapé
"Registro") de um HAR capturado ao abrir o formulário no ACTO, e grava um JSON
que o editor (Criar fluxo com IA) usa como base — cada formulário gerado parte
de um clone deste, e as integrações abaixo são reaplicadas por nome.

Gerar o HAR: abra o serviço/formulário padrão no ACTO com o DevTools na aba
Network, salve como HAR ("Export HAR"). O script lê:
  - api/atividade/GetFormularioInicialParam .......... campos do formulário
  - api/Integracao/PesquisarIntegracoes ............. lista de integrações
  - api/Integracao/pesquisarMapeamentosParametroArray  parâmetros das integrações

Uso:
    python3 extrair-form-padrao.py "form padrao.har" [codFormulario] [saida.json]

Sem codFormulario, usa o codFormulario dos campos encontrados.
Padrão de saída: ../original/form-padrao.json (o arquivo que a tela usa).
"""
import json
import sys
import os


def carregar_har(caminho):
    with open(caminho, encoding='utf-8') as f:
        return json.load(f)['log']['entries']


def resposta_json(entry):
    txt = entry['response'].get('content', {}).get('text', '') or ''
    txt = txt.strip()
    if not txt.startswith('{') and not txt.startswith('['):
        return None
    try:
        return json.loads(txt)
    except json.JSONDecodeError:
        return None


def achar_campos(entries, cod_alvo):
    """Campos do formulário: procura o array formularioCampos do codFormulario alvo."""
    melhor = None
    for e in entries:
        if 'GetFormularioInicialParam' not in e['request']['url']:
            continue
        d = resposta_json(e)
        if not d:
            continue
        data = d.get('data', d)
        etapas = (data or {}).get('fluxoEtapaAtual') or []
        for et in etapas:
            campos = et.get('formularioCampos') or []
            if not campos:
                continue
            cods = {c.get('codFormulario') for c in campos}
            if cod_alvo and cod_alvo not in cods:
                continue
            # o maior conjunto de campos vence (formulário completo)
            if melhor is None or len(campos) > len(melhor):
                melhor = campos
    return melhor or []


def achar_integracoes(entries, cod_form):
    """Integrações do formulário + parâmetros, agrupados por codMapeamentoIntegracao."""
    lista = []
    params_por_map = {}

    for e in entries:
        u = e['request']['url']
        if 'Integracao/PesquisarIntegracoes' in u:
            d = resposta_json(e)
            for it in (d or {}).get('data', []) or []:
                lista.append(it)
        elif 'pesquisarMapeamentosParametroArray' in u:
            d = resposta_json(e)
            for p in (d or {}).get('data', []) or []:
                params_por_map.setdefault(p.get('codMapeamentoIntegracao'), []).append(p)

    # dedup das integrações por codMapeamentoIntegracao
    vistos = {}
    for it in lista:
        cm = it.get('codMapeamentoIntegracao')
        if cm and cm not in vistos:
            vistos[cm] = it
    return vistos, params_por_map


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)

    har = sys.argv[1]
    cod_arg = int(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2].isdigit() else None
    saida = sys.argv[3] if len(sys.argv) > 3 else os.path.join(
        os.path.dirname(os.path.abspath(__file__)), '..', 'original', 'form-padrao.json')

    entries = carregar_har(har)
    campos = achar_campos(entries, cod_arg)
    if not campos:
        print('ERRO: nenhum campo de formulário encontrado no HAR '
              '(GetFormularioInicialParam ausente ou sem formularioCampos).')
        sys.exit(2)

    cod_form = cod_arg or next((c.get('codFormulario') for c in campos if c.get('codFormulario')), 0)
    nome_por_id = {c.get('codFormularioCampo'): c.get('nome', '') for c in campos}

    integs, params_por_map = achar_integracoes(entries, cod_form)
    integracoes = []
    for cm, it in integs.items():
        params = sorted(params_por_map.get(cm, []), key=lambda p: p.get('ordem') or 0)
        # campoNome permite reaplicar a integração por NOME no formulário clonado
        for p in params:
            p['campoNome'] = nome_por_id.get(p.get('codFormularioCampo'), '') if p.get('codFormularioCampo') else ''
        integracoes.append({
            'codMapeamentoIntegracao': cm,
            'nome': it.get('nome', ''),
            'codIntegracao': it.get('codIntegracao'),
            'tipoExecucao': it.get('tipoExecucao', 0),
            'parametros': params,
        })

    out = {
        'codFormulario': cod_form,
        'totalCampos': len(campos),
        'campos': campos,
        'integracoes': integracoes,
    }
    with open(saida, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)

    tipos = sorted({c.get('codCampo') for c in campos})
    print(f'✓ Formulário {cod_form}: {len(campos)} campos, '
          f'{len(integracoes)} integração(ões) '
          f'({sum(len(i["parametros"]) for i in integracoes)} parâmetros).')
    print(f'  Tipos de campo (codCampo): {tipos}')
    print(f'  Gravado em: {saida}')


if __name__ == '__main__':
    main()
