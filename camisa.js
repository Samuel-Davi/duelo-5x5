// As camisas e os números do jogo, desenhados só com polígonos. A mesma geometria serve para a página (SVG) e para a imagem (canvas).
(function (raiz) {
  "use strict";
  const TINTA = "#0b3d2c", PRETO = "#141414", BRANCO = "#ffffff";

  // Como cada clube veste as cores de dados.js. Quem não está aqui joga de camisa lisa.
  // a, b e fina são posições em `cores`.
  const PADROES = {
    "Flamengo": { tipo: "faixas", a: 0, b: 1 },
    "Milan": { tipo: "listras", a: 0, b: 1 },
    "Atlético-MG": { tipo: "listras", a: 0, b: 1 },
    "Barcelona": { tipo: "listras", a: 0, b: 1 },
    "Grêmio": { tipo: "listras", a: 0, b: 1, fina: 2 },
    "Fluminense": { tipo: "listras", a: 0, b: 2, fina: 1 },
    "São Paulo": { tipo: "peito", a: 1, b: 2 },
    "PSG": { tipo: "centro", a: 1, fina: 2 },
    "Vasco": { tipo: "diagonal", a: 0, b: 1 },
    "Botafogo": { tipo: "listras", a: 0, b: 1 },
    "Inter de Milão": { tipo: "listras", a: 0, b: 1 },
    "Juventus": { tipo: "listras", a: 0, b: 1 },
    "Atlético de Madrid": { tipo: "listras", a: 0, b: 1 },
    "Arsenal": { tipo: "mangas", a: 1 },
  };

  // ---------- Números de camisa e as letras do modo Letra inicial: 62 x 100, cantos cortados ----------
  const DIGITOS = {
    0: [[13, 0, 49, 0, 62, 13, 62, 87, 49, 100, 13, 100, 0, 87, 0, 13], [24, 19, 38, 19, 42, 23, 42, 77, 38, 81, 24, 81, 20, 77, 20, 23]],
    1: [[22, 0, 42, 0, 42, 81, 56, 81, 56, 100, 8, 100, 8, 81, 22, 81, 22, 29, 6, 29, 6, 13]],
    2: [[13, 0, 49, 0, 62, 13, 62, 44, 27, 81, 62, 81, 62, 100, 0, 100, 0, 80, 42, 37, 42, 23, 38, 19, 24, 19, 20, 23, 20, 32, 0, 32, 0, 13]],
    3: [[13, 0, 49, 0, 62, 13, 62, 41, 53, 50, 62, 59, 62, 87, 49, 100, 13, 100, 0, 87, 0, 68, 20, 68, 20, 77, 24, 81, 38, 81, 42, 77, 42, 63, 38, 59, 22, 59, 22, 41, 38, 41, 42, 37, 42, 23, 38, 19, 24, 19, 20, 23, 20, 32, 0, 32, 0, 13]],
    4: [[30, 0, 53, 0, 53, 60, 62, 60, 62, 79, 53, 79, 53, 100, 33, 100, 33, 79, 0, 79, 0, 61], [33, 60, 33, 29, 18, 60]],
    5: [[0, 0, 59, 0, 59, 19, 20, 19, 20, 38, 49, 38, 62, 51, 62, 87, 49, 100, 13, 100, 0, 87, 0, 69, 20, 69, 20, 77, 24, 81, 38, 81, 42, 77, 42, 61, 38, 57, 0, 57]],
    6: [[13, 0, 49, 0, 62, 13, 62, 30, 42, 30, 42, 23, 38, 19, 24, 19, 20, 23, 20, 40, 49, 40, 62, 53, 62, 87, 49, 100, 13, 100, 0, 87, 0, 13], [20, 59, 38, 59, 42, 63, 42, 77, 38, 81, 24, 81, 20, 77]],
    7: [[0, 0, 62, 0, 62, 21, 37, 100, 15, 100, 39, 20, 20, 20, 20, 31, 0, 31]],
    8: [[13, 0, 49, 0, 62, 13, 62, 41, 53, 50, 62, 59, 62, 87, 49, 100, 13, 100, 0, 87, 0, 59, 9, 50, 0, 41, 0, 13], [24, 19, 38, 19, 42, 23, 42, 37, 38, 41, 24, 41, 20, 37, 20, 23], [24, 59, 38, 59, 42, 63, 42, 77, 38, 81, 24, 81, 20, 77, 20, 63]],
    9: [[49, 100, 13, 100, 0, 87, 0, 70, 20, 70, 20, 77, 24, 81, 38, 81, 42, 77, 42, 60, 13, 60, 0, 47, 0, 13, 13, 0, 49, 0, 62, 13, 62, 87], [42, 41, 24, 41, 20, 37, 20, 23, 24, 19, 38, 19, 42, 23]],
    A: [[13, 0, 49, 0, 62, 13, 62, 100, 42, 100, 42, 68, 20, 68, 20, 100, 0, 100, 0, 13], [24, 19, 38, 19, 42, 23, 42, 49, 20, 49, 20, 23]],
    B: [[0, 0, 49, 0, 62, 13, 62, 41, 53, 50, 62, 59, 62, 87, 49, 100, 0, 100], [20, 19, 38, 19, 42, 23, 42, 37, 38, 41, 20, 41], [20, 59, 38, 59, 42, 63, 42, 77, 38, 81, 20, 81]],
    C: [[13, 0, 49, 0, 62, 13, 62, 32, 42, 32, 42, 23, 38, 19, 24, 19, 20, 23, 20, 77, 24, 81, 38, 81, 42, 77, 42, 68, 62, 68, 62, 87, 49, 100, 13, 100, 0, 87, 0, 13]],
    D: [[0, 0, 47, 0, 62, 15, 62, 85, 47, 100, 0, 100], [20, 19, 36, 19, 42, 25, 42, 75, 36, 81, 20, 81]],
    F: [[0, 0, 60, 0, 60, 19, 20, 19, 20, 41, 52, 41, 52, 60, 20, 60, 20, 100, 0, 100]],
    G: [[13, 0, 49, 0, 62, 13, 62, 30, 42, 30, 42, 23, 38, 19, 24, 19, 20, 23, 20, 77, 24, 81, 38, 81, 42, 77, 42, 63, 31, 63, 31, 45, 62, 45, 62, 87, 49, 100, 13, 100, 0, 87, 0, 13]],
    J: [[42, 0, 62, 0, 62, 87, 49, 100, 13, 100, 0, 87, 0, 66, 20, 66, 20, 77, 24, 81, 38, 81, 42, 77]],
    K: [[0, 0, 20, 0, 20, 37, 39, 0, 62, 0, 36, 49, 62, 100, 39, 100, 20, 62, 20, 100, 0, 100]],
    L: [[0, 0, 20, 0, 20, 81, 58, 81, 58, 100, 0, 100]],
    M: [[0, 0, 18, 0, 31, 36, 44, 0, 62, 0, 62, 100, 45, 100, 45, 44, 37, 66, 25, 66, 17, 44, 17, 100, 0, 100]],
    P: [[0, 0, 49, 0, 62, 13, 62, 49, 49, 62, 20, 62, 20, 100, 0, 100], [20, 19, 38, 19, 42, 23, 42, 39, 38, 43, 20, 43]],
    R: [[0, 0, 49, 0, 62, 13, 62, 47, 52, 57, 62, 100, 41, 100, 32, 60, 20, 60, 20, 100, 0, 100], [20, 19, 38, 19, 42, 23, 42, 37, 38, 41, 20, 41]],
    S: [[13, 0, 49, 0, 62, 13, 62, 31, 42, 31, 42, 23, 38, 19, 24, 19, 20, 23, 20, 36, 25, 40, 49, 40, 62, 53, 62, 87, 49, 100, 13, 100, 0, 87, 0, 69, 20, 69, 20, 77, 24, 81, 38, 81, 42, 77, 42, 63, 38, 59, 13, 59, 0, 46, 0, 13]],
    T: [[0, 0, 62, 0, 62, 19, 41, 19, 41, 100, 21, 100, 21, 19, 0, 19]],
    V: [[0, 0, 21, 0, 31, 66, 41, 0, 62, 0, 43, 100, 19, 100]],
    "?": [[13, 0, 49, 0, 62, 13, 62, 40, 42, 57, 42, 69, 21, 69, 21, 48, 42, 33, 42, 23, 38, 19, 24, 19, 20, 23, 20, 32, 0, 32, 0, 13], [21, 80, 42, 80, 42, 100, 21, 100]],
  };
  const LETRA = 62, VAO = 11;
  // Polígonos do número, centrado em (cx, cy) e com a altura pedida.
  function numeroEm(texto, cx, cy, altura) {
    const letras = [...String(texto)].filter((c) => DIGITOS[c]), k = altura / 100;
    const largura = (letras.length * LETRA + (letras.length - 1) * VAO) * k;
    return letras.flatMap((c, i) => DIGITOS[c].map((p) => p.map((v, j) => (j % 2 ? cy - altura / 2 + v * k : cx - largura / 2 + (i * (LETRA + VAO) + v) * k))));
  }

  // ---------- Cores ----------
  const luz = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const melhor = (opcoes, fundo) => opcoes.reduce((x, y) => (contraste(y, fundo) > contraste(x, fundo) ? y : x));

  // Tudo o que é preciso para pintar uma camisa. O goleiro joga com as cores trocadas e sem listras.
  function vestir({ cores, clube }, goleiro) {
    const p = PADROES[clube], [c1, c2, c3] = cores;
    const outra = [c2, c3].find((c) => c !== c1) || BRANCO;
    const base = goleiro ? outra : c1, detalhe = goleiro ? c1 : p && p.tipo !== "peito" && p.b !== undefined ? cores[p.b] : outra;
    const padrao = goleiro ? null : p;
    const fundos = !padrao || padrao.tipo === "peito" || padrao.tipo === "mangas" ? [base] : [base, cores[padrao.b ?? padrao.a]];
    const serve = (c) => Math.min(...fundos.map((f) => contraste(c, f)));
    // Preferência para uma cor do clube; sem contraste, a que melhor aparecer.
    const numero = [c3, c2, c1].find((c) => serve(c) >= 3.4) || [BRANCO, PRETO].reduce((x, y) => (serve(y) > serve(x) ? y : x));
    const placa = melhor([base, ...fundos], numero);
    // Listras claras e escuras engolem qualquer número: aí ele ganha um quadro liso, como nas camisas de verdade.
    const quadro = serve(numero) < 2 ? placa : null;
    return { cores, padrao, base, detalhe, numero, placa, quadro, nome: contraste(numero, placa) >= 4.5 ? numero : melhor([BRANCO, PRETO], placa), borda: fundos.length > 1 && !quadro ? melhor([c1, c2, PRETO, BRANCO], numero) : null };
  }

  // Partes do tecido, cada uma um polígono e a sua cor, dentro da caixa da camisa. `u` é a largura de uma listra.
  const tecido = (v, l, a, u) => faixas(v, l, a, u).map(([x, y, w, h, cor, desce = 0]) => [[x, y, x + w, y, x + w + desce, y + h, x + desce, y + h], cor]);
  // [x, y, largura, altura, cor, quanto anda para o lado ao descer]
  function faixas({ padrao: p, cores }, l, a, u) {
    if (!p) return [];
    const cor = (i) => cores[i], saida = [];
    if (p.tipo === "faixas") for (let y = u * 0.6; y < a; y += u * 2) saida.push([0, y, l, u, cor(p.b)]);
    if (p.tipo === "listras") {
      const fina = p.fina === undefined ? 0 : u * 0.22;
      for (let x = l / 2 - u / 2 - Math.ceil(l / u / 2) * 2 * u; x < l; x += u * 2) {
        saida.push([x + u, 0, u, a, cor(p.b)]);
        if (fina) saida.push([x + u - fina / 2, 0, fina, a, cor(p.fina)], [x + u * 2 - fina / 2, 0, fina, a, cor(p.fina)]);
      }
    }
    if (p.tipo === "peito") saida.push([0, a * 0.21, l, u * 0.6, cor(p.a)], [0, a * 0.21 + u * 0.8, l, u * 0.6, cor(p.b)]);
    // As mangas começam onde o tronco acaba: 24 de 100 na camisa inteira, 74 de 360 nas costas.
    if (p.tipo === "mangas") { const m = l > 100 ? 74 : 24; saida.push([0, 0, m, a, cor(p.a)], [l - m, 0, m, a, cor(p.a)]); }
    if (p.tipo === "diagonal") saida.push([l * 0.2, 0, u * 2, a, cor(p.b), l * 0.46]);
    if (p.tipo === "centro") saida.push([l / 2 - u * 1.35, 0, u * 2.7, a, cor(p.fina)], [l / 2 - u, 0, u * 2, a, cor(p.a)]);
    return saida;
  }

  // ---------- Formas ----------
  const espelhar = (p, l) => p.map((v, i) => (i % 2 ? v : l - v));
  // Camisa inteira, 100 x 100.
  const CURTA = [36, 7, 42, 14, 58, 14, 64, 7, 84, 14, 98, 40, 82, 50, 76, 41, 76, 95, 24, 95, 24, 41, 18, 50, 2, 40, 16, 14];
  const LONGA = [36, 7, 42, 14, 58, 14, 64, 7, 84, 14, 99, 72, 83, 76, 76, 48, 76, 95, 24, 95, 24, 48, 17, 76, 1, 72, 16, 14];
  const PUNHO = { curta: [2, 40, 18, 50, 21.5, 44.5, 5.5, 34], longa: [1, 72, 17, 76, 18.5, 69.5, 2.8, 65] };
  const GOLA = [36, 7, 42, 14, 58, 14, 64, 7, 69, 8.8, 61, 20, 39, 20, 31, 8.8];
  // Com dois algarismos o número encolhe para não passar da camisa.
  const noPeito = (n) => numeroEm(n, 50, 60, String(n).length > 1 ? 31 : 38);
  // Costas em close, 360 x 176, cortadas embaixo.
  const COSTAS = [138, 2, 152, 13, 208, 13, 222, 2, 292, 16, 318, 28, 358, 92, 322, 119, 286, 82, 286, 178, 74, 178, 74, 82, 38, 119, 2, 92, 42, 28, 68, 16];
  const PUNHO_COSTAS = [2, 92, 38, 119, 45, 108, 8.5, 81.5], GOLA_COSTAS = [138, 2, 152, 13, 208, 13, 222, 2, 233, 4.2, 214, 21, 146, 21, 127, 4.2];

  // ---------- Página ----------
  function s(tag, props, ...filhos) {
    const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(props)) if (v !== null && v !== undefined) e.setAttribute(k, v);
    e.append(...filhos.flat().filter(Boolean));
    return e;
  }
  const caminho = (poligonos) => poligonos.map((p) => "M" + p.map((v) => Math.round(v * 100) / 100).join(" ") + "Z").join("");
  let quantas = 0;
  // Quadro atrás do número: [x, y, largura, altura].
  const QUADRO = [30, 38, 40, 44], QUADRO_COSTAS = [122, 60, 116, 118];
  function corpo(v, forma, l, a, u, punho, gola, traco, quadro) {
    const id = `camisa-${++quantas}`;
    return [s("clipPath", { id }, s("path", { d: caminho([forma]) })),
      s("g", { "clip-path": `url(#${id})` }, s("rect", { width: l, height: a, fill: v.base }), tecido(v, l, a, u).map(([p, fill]) => s("path", { d: caminho([p]), fill })),
        [punho, espelhar(punho, l), gola].map((p) => s("path", { d: caminho([p]), fill: v.detalhe })),
        v.quadro ? s("rect", { x: quadro[0], y: quadro[1], width: quadro[2], height: quadro[3], fill: v.quadro }) : null),
      s("path", { class: "contorno", d: caminho([forma]), fill: "none", "stroke-width": traco, "stroke-linejoin": "round" })];
  }
  const tracoDoNumero = (v, largura) => (v.borda ? { stroke: v.borda, "stroke-width": largura, "stroke-linejoin": "miter", "paint-order": "stroke" } : {});

  // Camisa pequena, com número. Sem `camisa`, a vaga está vazia.
  function mini(camisa, numero, goleiro) {
    const caixa = { class: "camisa" + (camisa ? "" : " vazia"), viewBox: "0 0 100 100", "aria-hidden": "true" };
    const d = caminho(noPeito(numero)), forma = goleiro ? LONGA : CURTA;
    if (!camisa) return s("svg", caixa, s("path", { class: "contorno", d: caminho([forma]), fill: "none", "stroke-width": 3, "stroke-dasharray": "7 5" }), s("path", { class: "oco", d, "fill-rule": "evenodd" }));
    const v = vestir(camisa, goleiro);
    return s("svg", caixa, corpo(v, forma, 100, 100, 10.4, goleiro ? PUNHO.longa : PUNHO.curta, GOLA, 3, QUADRO), s("path", { d, fill: v.numero, "fill-rule": "evenodd", ...tracoDoNumero(v, 7) }));
  }
  const costas = (camisa) => s("svg", { class: "costas", viewBox: "0 0 360 176", "aria-hidden": "true" }, corpo(vestir(camisa), COSTAS, 360, 178, 30, PUNHO_COSTAS, GOLA_COSTAS, 3, QUADRO_COSTAS));
  // Número solto. A cor vem de `v` (vestir) ou, sem ele, do texto em volta.
  function numero(texto, v) {
    const n = [...String(texto)].length, l = n * LETRA + (n - 1) * VAO;
    return s("svg", { class: "numero", viewBox: `-8 -8 ${l + 16} 116`, "aria-hidden": "true" }, s("path", { d: caminho(numeroEm(texto, l / 2, 50, 100)), fill: v ? v.numero : "currentColor", "fill-rule": "evenodd", ...(v ? tracoDoNumero(v, 14) : {}) }));
  }

  // ---------- Canvas ----------
  function tracar(c, poligonos, k = 1, x = 0, y = 0) {
    c.beginPath();
    for (const p of poligonos) {
      for (let i = 0; i < p.length; i += 2) c[i ? "lineTo" : "moveTo"](x + p[i] * k, y + p[i + 1] * k);
      c.closePath();
    }
  }
  function escreverNumero(c, texto, cx, cy, altura, cor) {
    tracar(c, numeroEm(texto, cx, cy, altura));
    c.fillStyle = cor;
    c.fill("evenodd");
  }
  // Camisa com centro em (cx, cy) e `t` de lado.
  function pintar(c, { camisa, numero: n, goleiro, cx, cy, t, contorno }) {
    const k = t / 100, x = cx - t / 2, y = cy - t / 2, forma = goleiro ? LONGA : CURTA, numeros = noPeito(n);
    c.lineJoin = "round";
    c.strokeStyle = contorno;
    c.lineWidth = 3 * k;
    if (!camisa) {
      c.setLineDash([7 * k, 5 * k]);
      tracar(c, [forma], k, x, y);
      c.stroke();
      c.setLineDash([]);
      tracar(c, numeros, k, x, y);
      c.fillStyle = contorno;
      return c.fill("evenodd");
    }
    const v = vestir(camisa, goleiro), punho = goleiro ? PUNHO.longa : PUNHO.curta;
    c.save();
    tracar(c, [forma], k, x, y);
    c.clip();
    c.fillStyle = v.base;
    c.fillRect(x, y, t, t);
    for (const [p, cor] of tecido(v, 100, 100, 10.4)) { tracar(c, [p], k, x, y); c.fillStyle = cor; c.fill(); }
    c.fillStyle = v.detalhe;
    for (const p of [punho, espelhar(punho, 100), GOLA]) { tracar(c, [p], k, x, y); c.fill(); }
    if (v.quadro) { c.fillStyle = v.quadro; c.fillRect(x + QUADRO[0] * k, y + QUADRO[1] * k, QUADRO[2] * k, QUADRO[3] * k); }
    c.restore();
    tracar(c, [forma], k, x, y);
    c.stroke();
    tracar(c, numeros, k, x, y);
    if (v.borda) { c.lineJoin = "miter"; c.strokeStyle = v.borda; c.lineWidth = 7 * k; c.stroke(); }
    c.fillStyle = v.numero;
    c.fill("evenodd");
  }

  const api = { PADROES, DIGITOS, TINTA, contraste, vestir, numeroEm, mini, costas, numero, pintar, escreverNumero };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Camisa = api;
})(typeof window !== "undefined" ? window : globalThis);
