# Temas das maletas

```
node ferramentas/temas/gerar.js   # quem entra em cada tema: regrava temas.js
node ferramentas/temas/fama.js    # o quanto cada um é conhecido: regrava conhecidos.js
```

Nesta ordem. O que já foi baixado fica na pasta `BRUTO` e não é pedido de novo; os pedidos vão devagar, no limite da Wikimedia, e a primeira vez leva uns 15 minutos.

## Quem é companheiro de quem

Duas fontes precisam concordar que os dois passaram **uma temporada inteira no mesmo clube, ao mesmo tempo**:

- a ficha do jogador na Wikipédia em inglês (só os anos, os clubes, os empréstimos e o número de jogos);
- a [Wikidata](https://www.wikidata.org) (CC0), quando tem as datas de entrada e de saída dos dois.

Fica de fora:

- quem estava emprestado a outro time naquela temporada, ou ainda não tinha 18 anos;
- quem tem ficha com zero jogos naquela passagem;
- quem não tem ficha, ou está em conflito entre as duas fontes. Na dúvida, não entra.

Passagem sem data de saída na Wikidata não prova nada: foi assim que o Germán Cano, que saiu do Vasco em 2021, apareceu como companheiro do Philippe Coutinho, que voltou em 2024.

O filtro garante que estavam no mesmo elenco. Não garante que entraram em campo na mesma partida: isso as fontes abertas não dizem.

"Jogaram pela ...": a seleção está na Wikidata e a ficha mostra a seleção principal com pelo menos um jogo.

`gerar.js` mostra quantos pares cada motivo aceitou ou barrou, e guarda a lista em `BRUTO/motivos.json`. `ERRADAS` são passagens com erro nas fontes, conferidas à mão. Cada tema precisa de gente para cinco rodadas; se faltar, o script para e avisa.

Para somar um tema, inclua uma linha em `CRAQUES` ou `SELECOES`. O craque precisa estar em `ferramentas/corpo/pessoas.json`.

## Nível de conhecimento

`conhecidos.js` guarda as visitas de 60 dias de cada jogador na Wikipédia em português (CC0). `maletas.js` usa isso para separar, em cada tema e posição, os mais conhecidos ("Famosos") e os menos conhecidos ("Raros").
