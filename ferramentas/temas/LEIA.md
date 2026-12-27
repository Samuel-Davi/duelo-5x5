# Temas das maletas

`node ferramentas/temas/gerar.js` consulta a [Wikidata](https://www.wikidata.org) (CC0, domínio público) e regrava `temas.js`, que o jogo carrega.

- "Companheiros do Fulano": quem passou uma temporada inteira no mesmo clube que ele, sem estar emprestado, pelas datas da Wikidata. Quem não tem data fica de fora. Estar no mesmo elenco não garante que entraram em campo juntos.
- `ERRADAS`, no script: passagens que a Wikidata tem erradas, conferidas à mão.
- "Jogaram pela ...": quem tem a seleção principal na lista de times da Wikidata.
- Cada tema precisa de gente para cinco rodadas; o teste `temas` avisa se faltar.

Para somar um tema, inclua uma linha em `CRAQUES` ou `SELECOES`. O craque precisa estar em `ferramentas/corpo/pessoas.json`.
