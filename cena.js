// O ginásio das telas de jogo (torcida, mureta e quadra) e os ícones. Tudo desenhado em código, sem imagem de fora.
(function (raiz) {
  "use strict";
  // Traços em uma caixa de 24 x 24, todos com a mesma espessura (telas.css).
  const ICONES = {
    alto: "M12 21V3M6 9l6-6 6 6",
    ajuda: "M4 3h16v18H4zM8 8h8M8 12h8M8 16h5",
    amigo: "M8 4h5v6H8zM3 21v-6l4-2h7l4 2v6M18 5v6M15 8h6",
    baixo: "M12 3v18M6 15l6 6 6-6",
    bola: "M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 8l4 3-2 5h-4l-2-5z",
    camisa: "M9 3l3 2 3-2 6 4-2 5-3-1v10H8V11l-3 1-2-5z",
    dia: "M4 6h16v15H4zM4 11h16M9 3v5M15 3v5",
    fechar: "M5 5l14 14M19 5L5 19",
    forca: "M12 3l3 6 6 1-4.5 4.5 1 6.5-5.5-3-5.5 3 1-6.5L3 10l6-1z",
    grupo: "M9 5h6v6H9zM5 21v-5l4-2h6l4 2v5M3 8h3M18 8h3",
    letra: "M4 3h16v18H4zM9 17V8h6v9M9 13h6",
    link: "M10 14l4-4M9 8l3-3h4l3 3v4l-3 3M15 16l-3 3H8l-3-3v-4l3-3",
    maleta: "M3 8h18v12H3zM9 8V4h6v4M3 13h18",
    mudo: "M3 9h4l6-5v16l-6-5H3zM17 9l5 6M22 9l-5 6",
    mudar: "M4 9h14l-4-5M20 15H6l4 5",
    olho: "M2 12l5-6h10l5 6-5 6H7zM10 10h4v4h-4z",
    passar: "M5 4l8 8-8 8M13 4l8 8-8 8",
    pc: "M3 4h18v12H3zM8 21h8M12 16v5",
    placar: "M3 5h18v14H3zM12 5v14M7 10v4M17 10v4",
    relogio: "M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 8v5l3 2",
    som: "M3 9h4l6-5v16l-6-5H3zM17 8l3 4-3 4",
    trofeu: "M7 3h10v7l-3 4h-4l-3-4zM7 5H3v4l4 2M17 5h4v4l-4 2M12 14v4M7 21h10",
    velho: "M6 3h12v4l-5 5 5 5v4H6v-4l5-5-5-5z",
    voltar: "M11 4l-8 8 8 8M3 12h18",
    vivo: "M13 2L5 13h6l-1 9 9-12h-6z",
  };
  const CORES = ["#c4161c", "#1a1a1a", "#ffffff", "#1473b8", "#0b7a43", "#ffd22e", "#7a1632", "#e2f5df", "#223a8f"];
  const PELES = ["#f1c9a5", "#8d5a3b", "#c68a5e", "#5a3825"];

  function s(tag, props, ...filhos) {
    const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
    e.append(...filhos.flat());
    return e;
  }
  const icone = (nome) => s("svg", { class: "icone", viewBox: "0 0 24 24", "aria-hidden": "true" }, s("path", { d: ICONES[nome] }));

  // A torcida é sempre a mesma: os números "sorteados" saem de uma conta fixa.
  function fila(sorte, n, largura, y) {
    return s("g", { class: "fila" }, Array.from({ length: n }, (_, i) => {
      const x = (i * 400) / (n - 1) - largura / 2, desce = sorte() * 5;
      const cor = CORES[Math.floor(sorte() * CORES.length)], pele = PELES[Math.floor(sorte() * PELES.length)];
      return s("g", { transform: `translate(${x.toFixed(1)} ${(y + desce).toFixed(1)}) scale(${largura / 100})` },
        s("path", { fill: pele, d: "M36-30h28l6 7v26l-9 12H39l-9-12v-26z" }),
        s("path", { fill: cor, d: "M36 7L42 14L58 14L64 7L84 14L98 40L82 50L76 41L76 125L24 125L24 41L18 50L2 40L16 14Z" }));
    }));
  }
  function torcida() {
    let x = 7;
    const sorte = () => (x = (x * 16807) % 2147483647) / 2147483647;
    return s("svg", { viewBox: "0 0 400 170" }, fila(sorte, 13, 31, 62), fila(sorte, 11, 37, 86), fila(sorte, 10, 43, 114));
  }
  // Quadra em perspectiva: faixas de grama e as linhas.
  function piso() {
    const y = (i) => (i / 6) ** 2 * 400;
    return s("svg", { viewBox: "0 0 400 400", preserveAspectRatio: "none" },
      [0, 2, 4].map((i) => s("rect", { class: "faixa", x: 0, y: y(i), width: 400, height: y(i + 1) - y(i) })),
      s("path", { class: "linha", d: "M62 14H338L455 400M62 14L-55 400M27 132H373M130 14L118 52H282L270 14" }),
      s("ellipse", { class: "linha", cx: 200, cy: 132, rx: 62, ry: 27 }));
  }
  // `placa` é o que vai escrito na mureta.
  function ginasio(placa) {
    const caixa = (classe, ...dentro) => { const e = document.createElement("div"); e.className = classe; e.append(...dentro.filter(Boolean)); return e; };
    const tudo = caixa("ginasio", caixa("torcida", torcida()), caixa("piso", piso()), caixa("mureta", placa));
    if (!placa) tudo.setAttribute("aria-hidden", "true");
    return tudo;
  }

  raiz.Cena = { ICONES, icone, ginasio };
})(typeof window !== "undefined" ? window : globalThis);
