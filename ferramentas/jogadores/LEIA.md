# Jogadores do jogo

Abra `index.html` com dois cliques. Não precisa instalar nada nem de internet.

A tela lê `dados.js`, `clubes.js`, `corpo.js`, `temas.js` e `conhecidos.js` direto do jogo, então está sempre em dia. Ela não muda nada neles e não usa o banco.

- **Elencos**: clube e época, por posição, com nota, altura e ano de nascimento.
- **Buscar**: a mesma busca do jogo. Diz em quais elencos e modos a pessoa está, ou que não está.
- **Visão geral**: contagem por elenco e posição, com os menores em amarelo, e quem está sem altura ou ano.
- **Conferir lista**: cole um elenco e veja quem está e quem falta.
- **Faltando**: as suas anotações, em texto para copiar. Ficam só no navegador.

Ela mostra onde há poucos jogadores. Não diz sozinha quem falta: isso depende da lista que você colar.

Os nomes anotados numa partida ("Ele existe, anotar") só aparecem aqui se o jogo foi aberto pelo arquivo, no mesmo navegador. Do site publicado, cole em **Conferir lista** a linha "Para conferir na base" do fim da partida.

Teste: `node --test ferramentas/jogadores/jogadores.test.js`.

Esta tela não vai para o site: o `_config.yml` da raiz a tira do GitHub Pages. O código continua visível no repositório público. As anotações nunca vão junto.
