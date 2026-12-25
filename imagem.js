// Imagem 1080 x 1350 do time, para mandar no WhatsApp. Só fontes do sistema, sem escudo e sem foto.
(function (raiz) {
  "use strict";
  const R = raiz.Regras || (typeof require === "function" ? require("./regras.js") : null);
  const Q = raiz.Quadra || (typeof require === "function" ? require("./quadra.js") : null);

  // As mesmas cores de estilo.css: o canvas não lê as variáveis.
  const CAMPO = "#0f6a3b", CAMPO_FUNDO = "#0a5230", CAL = "#f4f8f0", TINTA = "#17213a", CAIXA = "#ffc82e", MADEIRA = "#6b3d1e";
  const LINHA = "rgba(244, 248, 240, .4)";
  const PLACA = '"HelveticaNeue-CondensedBlack", "Roboto Condensed", "sans-serif-condensed", "Arial Narrow", "Liberation Sans Narrow", "Helvetica Neue", Arial, sans-serif';
  const TEXTO = '"Avenir Next", "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif';

  const LARGURA = 1080, ALTURA = 1350;
  const CAMPO_X = 60, CAMPO_Y = 170, CAMPO_L = 960, CAMPO_A = 1020;
  const CAMISA = [1, 3, 8, 10, 9];
  const POSICOES = { GOL: "Goleiro", DEF: "Defensor", MEI: "Meia", ATA: "Atacante" };
  const RAIO = 56, NOME_MAXIMO = 300;
  const ARQUIVO = "meu-time.png";

  const escuro = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * 0.299 + g * 0.587 + b * 0.114 < 150; };

  // Escreve centralizado, diminuindo a fonte até caber em `maximo`.
  function escrever(c, texto, x, y, { corpo, maximo, cor, peso = 700, familia = TEXTO }) {
    let px = corpo;
    do { c.font = `${peso} ${px}px ${familia}`; } while (c.measureText(texto).width > maximo && px-- > 8);
    c.fillStyle = cor;
    c.fillText(texto, x, y, maximo);
    return c.measureText(texto).width;
  }

  function retangulo(c, x, y, l, a, r, cor) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + l, y, x + l, y + a, r);
    c.arcTo(x + l, y + a, x, y + a, r);
    c.arcTo(x, y + a, x, y, r);
    c.arcTo(x, y, x + l, y, r);
    c.closePath();
    if (cor) { c.fillStyle = cor; c.fill(); }
  }

  function circulo(c, x, y, r, cor) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = cor;
    c.fill();
  }

  function linhas(c) {
    const meio = CAMPO_Y + CAMPO_A / 2;
    c.strokeStyle = LINHA;
    c.lineWidth = 4;
    c.strokeRect(CAMPO_X, CAMPO_Y, CAMPO_L, CAMPO_A);
    c.beginPath();
    c.moveTo(CAMPO_X, meio);
    c.lineTo(CAMPO_X + CAMPO_L, meio);
    c.stroke();
    c.beginPath();
    c.arc(LARGURA / 2, meio, CAMPO_L * 0.12, 0, Math.PI * 2);
    c.stroke();
    const area = CAMPO_L * 0.56, fundo = CAMPO_A * 0.15, x = (LARGURA - area) / 2;
    for (const [borda, sentido] of [[CAMPO_Y, 1], [CAMPO_Y + CAMPO_A, -1]]) {
      const y = borda + sentido * fundo;
      c.beginPath();
      c.moveTo(x, borda);
      c.arcTo(x, y, x + area, y, 80);
      c.arcTo(x + area, y, x + area, borda, 80);
      c.lineTo(x + area, borda);
      c.stroke();
    }
  }

  // O botão de futebol de mesa, com as mesmas proporções de estilo.css. No goleiro, é uma caixinha.
  function botaoDe(c, i, x, y, cores) {
    const goleiro = i === 0;
    const l = goleiro ? RAIO * 2.24 : RAIO * 2, a = goleiro ? RAIO * 1.64 : RAIO * 2;
    const contorno = (cor, sobra, desce = 0) => {
      if (goleiro) retangulo(c, x - l / 2 - sobra, y - a / 2 - sobra + desce, l + sobra * 2, a + sobra * 2, 12 + sobra, cor);
      else circulo(c, x, y + desce, RAIO + sobra, cor);
    };
    if (!cores) {
      contorno(CAMPO_FUNDO, 0);
      c.setLineDash([14, 10]);
      c.strokeStyle = CAL;
      c.lineWidth = 4;
      c.stroke();
      c.setLineDash([]);
    } else {
      const [c1, c2, c3] = cores;
      contorno("rgba(0, 0, 0, .28)", 3, 8);
      contorno(CAL, 4);
      contorno(c1, 0);
      if (goleiro) {
        for (const [de, ate, cor] of [[0.2, 0.8, c2], [0.28, 0.72, c3]]) {
          c.fillStyle = cor;
          c.fillRect(x - l / 2, y - a / 2 + a * de, l, a * (ate - de));
        }
      } else {
        circulo(c, x, y, RAIO * 0.85, c2);
        circulo(c, x, y, RAIO * 0.61, c3);
      }
    }
    escrever(c, String(CAMISA[i]), x, y, { corpo: 40, maximo: l, peso: 900, familia: PLACA, cor: !cores ? CAL : escuro(cores[2]) ? "#ffffff" : TINTA });
  }

  function jogador(c, i, j, cores) {
    const x = CAMPO_X + (CAMPO_L * Q.LUGARES[i].x) / 100;
    const y = CAMPO_Y + (CAMPO_A * Q.LUGARES[i].y) / 100;
    botaoDe(c, i, x, y - 42, j ? cores(j.sorteio) : null);

    const nome = j ? j.nome : "Vaga vazia";
    const abaixo = j ? `${j.forca}${j.bonus ? `  (bônus ${j.bonus})` : ""}` : POSICOES[R.FORMACAO[i]];
    c.font = `700 36px ${TEXTO}`;
    const placa = Math.max(Math.min(c.measureText(nome).width, NOME_MAXIMO), 200) + 28;
    retangulo(c, x - placa / 2, y + 26, placa, 88, 10, j ? TINTA : CAMPO_FUNDO);
    escrever(c, nome, x, y + 51, { corpo: 36, maximo: NOME_MAXIMO, cor: "#ffffff" });
    escrever(c, abaixo, x, y + 91, { corpo: j ? 38 : 30, maximo: NOME_MAXIMO, cor: "#ffffff", peso: j ? 900 : 400, familia: j ? PLACA : TEXTO });
  }

  // itens como em Quadra.desenhar; `cores(sorteio)` devolve [c1, c2, c3].
  // `titulo` leva o nome escolhido no jogo, nunca o da conta Google.
  function montar(canvas, { titulo, itens, total, link, cores }) {
    canvas.width = LARGURA;
    canvas.height = ALTURA;
    const c = canvas.getContext("2d");
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = MADEIRA;
    c.fillRect(0, 0, LARGURA, ALTURA);
    c.fillStyle = CAMPO;
    c.fillRect(20, 20, LARGURA - 40, ALTURA - 40);
    linhas(c);
    escrever(c, titulo, LARGURA / 2, 100, { corpo: 76, maximo: CAMPO_L, cor: CAL, peso: 900, familia: PLACA });
    Q.LUGARES.forEach((_, i) => jogador(c, i, itens[i], cores));
    escrever(c, `Força total ${total}`, LARGURA / 2, 1242, { corpo: 62, maximo: CAMPO_L, cor: CAIXA, peso: 900, familia: PLACA });
    escrever(c, link, LARGURA / 2, 1298, { corpo: 34, maximo: CAMPO_L, cor: CAL, peso: 400 });
  }

  function baixar(blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = ARQUIVO;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  // Devolve "enviada", "baixada" ou "cancelada". Chamar no toque, com o canvas já montado.
  async function compartilhar({ canvas, texto }) {
    const blob = await new Promise((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error("Não deu para gerar a imagem."))), "image/png"));
    const nav = typeof navigator !== "undefined" ? navigator : {};
    if (nav.share && nav.canShare) {
      const files = [new File([blob], ARQUIVO, { type: "image/png" })];
      if (nav.canShare({ files })) {
        try {
          await nav.share({ files, text: texto });
          return "enviada";
        } catch (e) {
          if (e.name === "AbortError") return "cancelada";
        }
      }
    }
    baixar(blob);
    return "baixada";
  }

  const api = { montar, compartilhar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Imagem = api;
})(typeof window !== "undefined" ? window : globalThis);
