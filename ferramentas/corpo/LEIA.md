# Altura e nascimento

`node ferramentas/corpo/gerar.js` consulta a [Wikidata](https://www.wikidata.org) (CC0, domínio público) e regrava `corpo.js`, que o jogo carrega.

- `pessoas.json`: quem é cada jogador, pelo item da Wikidata. `null` é quem não foi achado.
- `correcoes.json`: altura ou ano que valem no lugar do que está na Wikidata.

Conferência de 26/12/2026: todas as alturas com página na Wikipédia comparadas com o quadro da Wikipédia em português ou inglês. Diferença de 4 cm ou mais: vale a da Wikipédia, com quatro exceções mantidas. Faltam altura ou ano em 26 dos 2.256 registros.

A lista `HOMONIMOS` de `dados.js` tem de bater com `pessoas.json`; o teste `homônimos` avisa.

Ao somar jogadores em `dados.js`, some também em `pessoas.json` e rode o comando. Cuidado com homônimos: confira clube, posição e idade de cada pessoa. O teste `corpo` avisa se algo ficou fora ou implausível.
