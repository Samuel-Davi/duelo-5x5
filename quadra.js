// O time em uma quadra 1-1-2-1. A ordem das vagas é a de Regras.FORMACAO.
(function (raiz) {
  "use strict";
  const R = raiz.Regras || (typeof require === "function" ? require("./regras.js") : null);
  const POSICOES = { GOL: "Goleiro", DEF: "Defensor", MEI: "Meia", ATA: "Atacante" };
  // Centro de cada vaga, em % da quadra. O goleiro fica embaixo.
  const LUGARES = [{ x: 50, y: 88 }, { x: 50, y: 66 }, { x: 24, y: 42 }, { x: 76, y: 42 }, { x: 50, y: 16 }];

  // itens: 5 posições `{ nome, sorteio } | null`, mais o que vem de Regras.ficha.
  // `forca` mostra os números também na compacta. `h` e `botao` são os de jogo.js; `destaque` é o índice de quem acabou de chegar.
  function desenhar(h, itens, { compacta, forca = !compacta, titulo, botao, destaque } = {}) {
    const vaga = (lugar, i) => {
      const j = itens[i];
      const posicao = POSICOES[R.FORMACAO[i]];
      let rotulo = `${posicao}: ${j ? j.nome : "Vaga vazia"}`;
      let extra = null;
      if (!j) extra = h("span", { class: "quadra-extra" }, posicao);
      else if (forca) {
        rotulo += `, ${j.rotulo} ${j.texto}` + (j.bonus ? `, já com ${j.bonus} de bônus` : j.extra ? `, ${j.extra}` : "");
        extra = h("span", { class: "quadra-extra" }, h("b", null, j.texto), j.extra ? h("small", null, j.extra) : null);
      }
      return h("li", { class: i === destaque ? "novo" : null, "aria-label": rotulo, style: { "--x": lugar.x + "%", "--y": lugar.y + "%" } },
        j ? h("span", { class: "so-leitor" }, posicao + ": ") : null,
        h("span", { class: "quadra-assento" }, botao(i, j && j.sorteio)),
        h("span", { class: "quadra-placa" + (j ? "" : " vaga") }, h("span", { class: "quadra-nome" }, j ? j.nome : "Vaga vazia"), extra));
    };
    return h("div", { class: "quadra" + (compacta ? " compacta" : "") + (compacta && forca ? " com-forca" : "") },
      titulo ? h("h2", { class: "quadra-titulo" }, titulo) : null,
      h("div", { class: "quadra-campo" },
        h("span", { class: "quadra-area cima", "aria-hidden": "true" }),
        h("span", { class: "quadra-area baixo", "aria-hidden": "true" }),
        h("ol", { "aria-label": titulo || "Time na quadra" }, LUGARES.map(vaga))));
  }

  const api = { LUGARES, desenhar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Quadra = api;
})(typeof window !== "undefined" ? window : globalThis);
