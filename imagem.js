// Imagem 1080 x 1350 do time, para mandar no WhatsApp. As camisas vêm de camisa.js. Sem escudo e sem foto.
(function (raiz) {
  "use strict";
  const R = raiz.Regras || (typeof require === "function" ? require("./regras.js") : null);
  const Q = raiz.Quadra || (typeof require === "function" ? require("./quadra.js") : null);
  const M = raiz.Camisa || (typeof require === "function" ? require("./camisa.js") : null);

  // As mesmas cores e fontes de fontes.css: o canvas não lê as variáveis.
  const PAPEL = "#b9e2b4", TINTA = "#0b3d2c", LINHA = "rgba(185, 226, 180, .45)";
  const TITULO = '"Barlow Condensed", "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif';
  const TEXTO = '"Public Sans", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

  const LARGURA = 1080, ALTURA = 1350;
  const CAMPO_X = 60, CAMPO_Y = 184, CAMPO_L = 960, CAMPO_A = 970;
  const CAMISA = [1, 3, 8, 10, 9];
  const POSICOES = { GOL: "Goleiro", DEF: "Defensor", MEI: "Meia", ATA: "Atacante" };
  const LADO = 126, NOME_MAXIMO = 300;
  const ARQUIVO = "meu-time.png";

  // Escreve centralizado, diminuindo a fonte até caber em `maximo`.
  function escrever(c, texto, x, y, { corpo, maximo, cor, peso = 800, familia = TITULO }) {
    let px = corpo;
    do { c.font = `${peso} ${px}px ${familia}`; } while (c.measureText(texto).width > maximo && px-- > 8);
    c.fillStyle = cor;
    c.fillText(texto, x, y, maximo);
    return c.measureText(texto).width;
  }

  function linhas(c) {
    const meio = CAMPO_Y + CAMPO_A / 2;
    c.strokeStyle = LINHA;
    c.lineWidth = 4;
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
      c.lineTo(x, y);
      c.lineTo(x + area, y);
      c.lineTo(x + area, borda);
      c.stroke();
    }
  }

  function jogador(c, i, j, camisa) {
    const x = CAMPO_X + (CAMPO_L * Q.LUGARES[i].x) / 100;
    const y = CAMPO_Y + (CAMPO_A * Q.LUGARES[i].y) / 100;
    M.pintar(c, { camisa: j ? camisa(j.sorteio) : null, numero: CAMISA[i], goleiro: i === 0, cx: x, cy: y - 46, t: LADO, contorno: PAPEL });

    const nome = j ? j.nome : "Vaga vazia";
    const abaixo = j ? j.texto : POSICOES[R.FORMACAO[i]];
    const medir = (texto, letra) => { c.font = `${letra}px ${TITULO}`; return c.measureText(texto).width; };
    const placa = Math.min(Math.max(medir(nome, "600 40"), medir(abaixo, j ? "800 42" : "600 34")), NOME_MAXIMO) + 32;
    c.fillStyle = j ? PAPEL : TINTA;
    c.fillRect(x - placa / 2, y + 22, placa, 84);
    const cor = j ? TINTA : PAPEL;
    escrever(c, nome, x, y + 44, { corpo: 40, maximo: NOME_MAXIMO, cor, peso: 600 });
    escrever(c, abaixo, x, y + 83, { corpo: j ? 42 : 34, maximo: NOME_MAXIMO, cor, peso: j ? 800 : 600 });
  }

  // itens como em Quadra.desenhar; `camisa(sorteio)` devolve { clube, cores }.
  // `titulo` leva o nome escolhido no jogo, nunca o da conta Google.
  // `total` e `pergunta` são as duas frases embaixo da quadra.
  function montar(canvas, { titulo, itens, total, pergunta, link, camisa }) {
    canvas.width = LARGURA;
    canvas.height = ALTURA;
    const c = canvas.getContext("2d");
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = PAPEL;
    c.fillRect(0, 0, LARGURA, ALTURA);
    c.fillStyle = TINTA;
    c.fillRect(CAMPO_X, CAMPO_Y, CAMPO_L, CAMPO_A);
    linhas(c);
    escrever(c, "Duelo 5x5", LARGURA / 2, 42, { corpo: 46, maximo: CAMPO_L, cor: TINTA });
    escrever(c, titulo, LARGURA / 2, 118, { corpo: 100, maximo: CAMPO_L, cor: TINTA });
    Q.LUGARES.forEach((_, i) => jogador(c, i, itens[i], camisa));
    escrever(c, total, LARGURA / 2, 1204, { corpo: 74, maximo: CAMPO_L, cor: TINTA });
    escrever(c, pergunta, LARGURA / 2, 1262, { corpo: 50, maximo: CAMPO_L, cor: TINTA, peso: 600 });
    escrever(c, link, LARGURA / 2, 1314, { corpo: 34, maximo: CAMPO_L, cor: TINTA, peso: 400, familia: TEXTO });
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
