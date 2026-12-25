# Fatos para conferir posições

Nada desta pasta é carregado pelo jogo. São ferramentas para revisar `dados.js`.

## Fonte, licença e data
- Fonte: [Wikidata](https://www.wikidata.org) (`query.wikidata.org` e a API de `www.wikidata.org`).
- Licença: [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.pt-br), domínio público.
- Data da coleta: o campo `em` de `fatos.json`.

## Como refazer
```
BRUTO=/alguma/pasta/nova node ferramentas/notas/baixar.js
```
Repita o comando até aparecer `pronto`. Cada execução dura cerca de um minuto e guarda as respostas brutas em `BRUTO`; o que já veio não é pedido de novo. Para atualizar os dados, use uma pasta vazia. O script faz um pedido por vez, espera 1 segundo entre eles e obedece ao `Retry-After`.

## O que há em `fatos.json`
`fatos["<sorteio>|<nome>"] = { q, linguas, jogos, posicoes }`
- `q`: item da pessoa na Wikidata.
- `linguas`: em quantas Wikipédias há artigo.
- `jogos`: soma dos jogos (P1350) nas passagens pelo clube, ou `null`. Vale para a carreira no clube, não só para a época do sorteio.
- `posicoes`: itens da propriedade P413.

`faltam` lista quem não foi casado. Cobertura em 25/12/2026: 1.331 de 1.604 (83%).

## Como o nome é casado
Só entre quem tem o clube na Wikidata, com passagem que cruza a época do sorteio e idade possível (15 a 42 anos). Primeiro pelo nome ou apelido inteiro; sem isso, por quem tem todas as palavras. Dois candidatos, ou goleiro contra jogador de linha: vai para `faltam`. O casamento parcial é o ponto fraco: confira o `q` se uma linha parecer estranha.

## Posições
`node ferramentas/notas/posicoes.js` regrava `posicoes-novas.md`; com `--aplicar`, também soma os sufixos em `dados.js`. Só soma, nunca retira, e compara com `vagas-antes.json` (a base antes da mudança).

| Item (P413) | Rótulo | Vagas |
|---|---|---|
| Q201330 | goleiro | GOL |
| Q336286 | zagueiro | DEF |
| Q268258 | defesa central | DEF |
| Q90173132 | lateral | DEF |
| Q193592 | meio-campista | MEI |
| Q6008848 | meio-armador | MEI |
| Q18691898 | defensive midfielder (sem rótulo pt) | MEI |
| Q904289 | volante (en "stopper") | MEI |
| Q90326494 | attacking midfielder (sem rótulo pt) | MEI |
| Q1201458 | playmaker | MEI |
| Q11681748 | ponteiro | MEI, ATA |
| Q114358150 | right winger (sem rótulo pt) | MEI, ATA |
| Q1369558 | winger, genérico | MEI, ATA |
| Q2827965 | winger do hóquei, usado por engano | MEI, ATA |
| Q16501245 | ala | MEI, ATA |
| Q8025128 | "wing half", sem rótulo pt | MEI, ATA |
| Q280658 | atacante | ATA |
| Q9731197 | centroavante | ATA |
| Q1642283 | segundo atacante | ATA |
| Q3446915 | atacante, genérico | ATA |

Ignorados: `Q177325` (um município) e `Q65658786`, `Q65658788` (posições de handebol).

`Q8025128` ("wing half") era um nome antigo para o volante lateral, mas na base é o que a Wikidata marca em pontas e meias-alas como Neymar, Salah e Ribéry. Por isso vale `MEI` e `ATA`.

Regras além da tabela: goleiro não ganha vaga, ninguém vira goleiro não há salto entre `DEF` e `ATA`, e meia só ganha `DEF` quando os dados têm as duas funções. As exceções conferidas à mão estão em `EXCECOES`.
