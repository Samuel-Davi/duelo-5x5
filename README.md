# Duelo 5x5

Um clube, uma época e 20 segundos para lembrar um jogador. Monte um time de cinco e dispute posição por posição contra o computador ou contra um amigo, por link.

Jogar: https://samuel-davi.github.io/duelo-5x5/

- `dados.js`: sorteios, jogadores e notas
- `regras.js`: regras do jogo, sem tela
- `rede.js`, `config.js`: resultados e revanches no Firebase Realtime Database
- `confronto.js`: retrospecto entre dois jogadores
- `banco.regras.json`: regras de acesso do banco (publicadas à mão no console)
- `quadra.js`, `quadra.css`, `imagem.js`: o time na quadra e a imagem para compartilhar
- `jogo.js`, `estilo.css`, `index.html`: a página
- Testes: `node --test`

`seguranca.test.js` guarda os ataques conhecidos: rode antes de publicar. Se trocar o banco em `config.js`, troque também em `Content-Security-Policy`, no `index.html`.

Ao publicar mudanças, aumente o `?v=` em `index.html`.

Projeto de fã, sem ligação com clubes, ligas ou jogadores. As notas são opinião do jogo.
