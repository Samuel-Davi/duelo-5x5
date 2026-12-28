# Visitas do jogo

Mostra quantos aparelhos chegam, jogam e voltam. As contas vêm dos contadores anônimos de `medida.js`.

1. No console do Firebase, abra o Realtime Database e clique no nó `medida`.
2. No menu de três pontos, escolha **Exportar JSON**. Exporte só esse nó: o banco inteiro tem dados de pessoas.
3. Abra `index.html` com dois cliques e escolha o arquivo. Nada sai do computador.

- **Voltaram** compara quem voltou com quem chegou. Só entra quem já teve o dia inteiro para voltar.
- **Origem** é a do primeiro dia: link de duelo, sala ou grupo é "convite de amigo". Para divulgar, use o endereço do jogo com `#de=fora` no fim.
- O dia em que você baixou o arquivo fica fora, porque ainda não tinha acabado. A tela usa a data do arquivo: não o edite.
- **Números estranhos** aponta dias que não fecham ou deram um salto. Qualquer programa pode somar 1 por fora.

Não guarde o arquivo exportado nesta pasta: o repositório é público.

Teste: `node --test ferramentas/medicao/medicao.test.js`. Esta tela não vai para o site (`_config.yml`).
