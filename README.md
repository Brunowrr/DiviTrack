# DiviTrack

Controle pessoal de ações e acompanhamento de dividendos, JCP e demais proventos.

O sistema trabalha com quantidade de ações e valores anunciados. Não há cadastro de preço de compra, preço médio ou valor investido.

## Como executar

```bash
npm install
npm run dev
```

A carteira sincroniza entre celular e navegador depois do login. Os tokens das APIs continuam só no aparelho.

Site: https://brunowrr.github.io/DiviTrack/

## Testes

```bash
npm test
```

## Regras principais

- A quantidade elegível é a posição na data com.
- Compras depois da data com entram apenas nos próximos pagamentos.
- Um provento anunciado só conta como recebido depois da confirmação.
- Excluir uma ação da carteira não apaga o histórico de recebimentos.
