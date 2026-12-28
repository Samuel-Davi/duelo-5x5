# Duelo 5x5

Um clube, uma época e 20 segundos para lembrar um jogador. Monte um time de cinco e dispute posição por posição contra o computador ou contra um amigo, por link.

Jogar: https://samuel-davi.github.io/duelo-5x5/

- `dados.js`: sorteios, jogadores e notas
- `clubes.js`: ídolos de outras épocas, usados só no jogo "Só o clube", que junta também todas as épocas do clube
- `corpo.js`: altura e ano de nascimento, da Wikidata (CC0); gerado por `ferramentas/corpo/`
- `regras.js`: regras do jogo e dos modos (mais forte, mais alto, mais baixo, mais velho), sem tela; também os sorteios do modo Letra inicial, por link e ao vivo
- `temas.js`: quem entra em cada tema das maletas, pelas datas da Wikidata (CC0); gerado por `ferramentas/temas/`
- `conhecidos.js`: o quanto cada jogador das maletas é conhecido, pelas visitas na Wikipédia em português (CC0); gerado por `ferramentas/temas/fama.js`
- `maletas.js`, `maletas-tela.js`, `maletas.css`: o modo Maletas; `maletas-vivo.js` e `maletas-vivo-tela.js`: as maletas ao vivo. A partida que vale troféus grava a própria lista de jogadores, para o vencedor não mudar quando as listas mudam
- `rede.js`, `config.js`: resultados e revanches no Firebase Realtime Database
- `banco.js`, `conta.js`, `vendor/`: conta opcional com Google e histórico salvo nela
- `termos.html`, `privacidade.html`, `textos.css`: os textos que a pessoa aceita ao criar a conta
- `confronto.js`: retrospecto entre dois jogadores
- `vivo.js`, `vivo-tela.js`, `vivo.css`: partidas ao vivo; `chamadas.js`: desafio aberto no grupo; `trofeus.js`: troféus do mês
- `competitivo.js`, `competitivo-tela.js`, `competitivo.css`: o modo competitivo, com troféus de arena, robôs, fila de adversários e ranking. Para bloquear alguém do ranking, grave `bloqueados/<código da conta>` e apague `compRanking/<código da conta>`
- `medida.js`: a contagem anônima de visitas, só com totais por dia; o relatório é `ferramentas/medicao/`. Para divulgar, use o link com `#de=fora` no fim
- `vitrine.js`: a cópia do que já aconteceu numa partida contra robô ou computador, para os grupos assistirem
- `assistir.js`, `assistir-tela.js`, `assistir.css`: assistir às partidas de quem é dos seus grupos, contra pessoa, robô ou computador; quem joga vê um olho com quantos assistem
- `banco.regras.json`: regras de acesso do banco (publicadas à mão no console)
- `arenas-tela.js`, `arenas.css`: o caminho das arenas, com as próximas bloqueadas, e o cenário da arena atual no início
- `quadra.js`, `quadra.css`, `imagem.js`: o time na quadra e a imagem para compartilhar
- `camisa.js`: as camisas e os números, desenhados em código (página e imagem)
- `telas.css`, `cena.js`, `som.js`: o visual de todas as telas, o ginásio e os ícones, os sons e a vibração
- `fontes.css`, `fontes/`: cores e fontes, com as licenças
- `jogo.js`, `estilo.css`, `index.html`: a página
- Testes: `node --test`; ataques às regras do banco, no emulador: `cd emulador && npm install && npm test`

`seguranca.test.js` guarda os ataques conhecidos: rode antes de publicar. Se trocar o banco ou o projeto do login em `config.js`, troque também em `Content-Security-Policy`, no `index.html`.

Ao publicar mudanças, aumente o `?v=` em `index.html`.

Projeto de fã, sem ligação com clubes, ligas ou jogadores. As notas são opinião do jogo; alturas e idades vêm da Wikidata.
