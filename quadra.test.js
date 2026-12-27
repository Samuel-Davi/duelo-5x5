const test = require("node:test");
const assert = require("node:assert/strict");
const Q = require("./quadra.js");

// `h` de mentira: guarda a árvore para os testes olharem.
const h = (tag, props, ...filhos) => ({ tag, props: props || {}, filhos: filhos.flat().filter((f) => f !== null && f !== undefined && f !== false) });
const todos = (n) => (typeof n === "string" ? [] : [n, ...n.filhos.flatMap(todos)]);
const texto = (n) => (typeof n === "string" ? n : n.filhos.map(texto).join(" "));
const botao = (i, s) => h("span", { class: "botao", "data-i": i, "data-s": s });
const jog = (nome, forca = 80, bonus = 0) => ({ nome, rotulo: "força", texto: String(forca), extra: bonus ? `inclui +${bonus}` : "", bonus, sorteio: "fla19" });
const ITENS = [jog("Diego Alves", 83), jog("Emerson Palmieri", 81, 4), null, jog("Everton Cebolinha", 85), jog("Patito Rodríguez", 78)];
const desenhar = (itens = ITENS, opcoes = {}) => Q.desenhar(h, itens, { botao, ...opcoes });
const vagas = (arvore) => todos(arvore).filter((n) => n.tag === "li");

test("a quadra tem cinco lugares, com os meias espelhados e ninguém em cima de ninguém", () => {
  assert.deepEqual(Q.LUGARES, [{ x: 50, y: 88 }, { x: 50, y: 66 }, { x: 24, y: 42 }, { x: 76, y: 42 }, { x: 50, y: 16 }]);
  assert.equal(Q.LUGARES[2].x + Q.LUGARES[3].x, 100);
  assert.equal(Q.LUGARES[2].y, Q.LUGARES[3].y);
  Q.LUGARES.forEach((a, i) => Q.LUGARES.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 20)));
});

test("é uma lista na ordem da formação, cada item no seu lugar e com o botão do jogo", () => {
  const arvore = desenhar();
  assert.equal(todos(arvore).filter((n) => n.tag === "ol").length, 1);
  const li = vagas(arvore);
  assert.equal(li.length, 5);
  li.forEach((n, i) => {
    assert.deepEqual(n.props.style, { "--x": Q.LUGARES[i].x + "%", "--y": Q.LUGARES[i].y + "%" });
    const b = todos(n).find((x) => x.props.class === "botao");
    assert.equal(b.props["data-i"], i);
    assert.equal(b.props["data-s"], ITENS[i] ? "fla19" : null);
  });
});

test("vaga vazia diz que está vazia e qual é a posição", () => {
  const li = vagas(desenhar([null, null, null, null, null]));
  ["Goleiro", "Defensor", "Meia", "Meia", "Atacante"].forEach((posicao, i) => {
    assert.match(texto(li[i]), /Vaga vazia/);
    assert.ok(texto(li[i]).includes(posicao));
    assert.equal(li[i].props["aria-label"], `${posicao}: Vaga vazia`);
  });
});

test("a inteira mostra força e bônus; a compacta, só botão e nome", () => {
  const inteira = vagas(desenhar());
  assert.match(texto(inteira[1]), /Emerson Palmieri 81 inclui \+4/);
  assert.doesNotMatch(texto(inteira[0]), /inclui/);
  assert.equal(inteira[1].props["aria-label"], "Defensor: Emerson Palmieri, força 81, já com 4 de bônus");
  const compacta = desenhar(ITENS, { compacta: true });
  assert.match(compacta.props.class, /compacta/);
  // A posição vai junto só para leitores de tela.
  assert.equal(texto(vagas(compacta)[1]).replace(/\s+/g, " ").trim(), "Defensor: Emerson Palmieri");
  assert.equal(vagas(compacta)[1].props["aria-label"], "Defensor: Emerson Palmieri");
  assert.match(texto(vagas(desenhar(ITENS, { compacta: true, forca: true }))[1]), /Emerson Palmieri 81 inclui \+4/);
});

test("título opcional e destaque do recém-chegado", () => {
  assert.equal(todos(desenhar()).filter((n) => n.tag === "h2").length, 0);
  const arvore = desenhar(ITENS, { titulo: "Time da Ana", destaque: 3 });
  assert.equal(texto(todos(arvore).find((n) => n.tag === "h2")), "Time da Ana");
  assert.deepEqual(vagas(arvore).map((n) => n.props.class === "novo"), [false, false, false, true, false]);
  assert.deepEqual(vagas(desenhar(ITENS, { destaque: 0 })).map((n) => n.props.class === "novo"), [true, false, false, false, false]);
});

// ---------- Imagem ----------
const I = require("./imagem.js");

// Canvas de mentira: anota o que foi desenhado. Cada letra mede meio corpo da fonte.
function telaFalsa() {
  const chamadas = [], textos = [], cores = [];
  const ctx = {
    measureText: (t) => ({ width: t.length * parseFloat(/(\d+(?:\.\d+)?)px/.exec(ctx.font)[1]) * 0.5 }),
    fillText: (t, x, y) => textos.push({ t, x, y, font: ctx.font, largura: ctx.measureText(t).width }),
  };
  const alvo = new Proxy(ctx, {
    get: (o, p) => (p in o ? o[p] : (...args) => chamadas.push([p, ...args])),
    set: (o, p, v) => { if (p === "fillStyle") cores.push(v); o[p] = v; return true; },
  });
  return { canvas: { getContext: () => alvo }, chamadas, textos, cores };
}
const CORES = () => ["#c4161c", "#141414", "#ffffff"];
const montar = (mais = {}) => {
  const tela = telaFalsa();
  I.montar(tela.canvas, { titulo: "Time da Ana", itens: ITENS, total: "Força total 327", pergunta: "Consegue montar um melhor?", link: "exemplo.io/duelo", camisa: () => ({ clube: "Flamengo", cores: CORES() }), ...mais });
  return tela;
};

test("a imagem tem 1080 x 1350, os nomes, o total, o título e o link", () => {
  const { canvas, textos, cores } = montar();
  assert.deepEqual([canvas.width, canvas.height], [1080, 1350]);
  const escrito = textos.map((x) => x.t);
  for (const j of ITENS.filter(Boolean)) assert.ok(escrito.includes(j.nome), j.nome);
  assert.ok(escrito.includes("Vaga vazia"));
  assert.ok(escrito.includes("Meia"));
  assert.ok(escrito.includes("Time da Ana"));
  assert.ok(escrito.includes("Força total 327") && escrito.includes("Consegue montar um melhor?"));
  assert.ok(escrito.includes("exemplo.io/duelo"));
  for (const cor of CORES()) assert.ok(cores.includes(cor), cor);
});

test("os jogadores ficam nos lugares da quadra, na mesma ordem", () => {
  const { textos } = montar({ itens: ["Um", "Dois", "Três", "Quatro", "Cinco"].map((n) => jog(n)) });
  const [um, dois, tres, quatro, cinco] = ["Um", "Dois", "Três", "Quatro", "Cinco"].map((n) => textos.find((x) => x.t === n));
  assert.ok(um.y > dois.y && dois.y > tres.y && tres.y > cinco.y);
  assert.equal(tres.y, quatro.y);
  assert.ok(tres.x < 540 && quatro.x > 540);
  assert.equal(tres.x + quatro.x, 1080);
});

test("nome de 40 letras reduz a fonte até caber em 300 px", () => {
  const longo = "Maximiliano Wolfgangsteinberger da Silva";
  assert.equal(longo.length, 40);
  const { textos } = montar({ itens: [jog(longo), jog("Zico"), null, null, null] });
  const corpo = (x) => parseFloat(/(\d+)px/.exec(x.font)[1]);
  const escrito = textos.find((x) => x.t === longo);
  assert.ok(escrito.largura <= 300);
  assert.ok(corpo(escrito) < corpo(textos.find((x) => x.t === "Zico")));
});

// ---------- Compartilhar ----------
async function compartilhar(nav) {
  const baixados = [];
  const antes = { navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"), document: globalThis.document };
  Object.defineProperty(globalThis, "navigator", { value: nav, configurable: true });
  globalThis.document = { body: { append() {} }, createElement: () => ({ click() { baixados.push(this.download); }, remove() {} }) };
  try {
    const canvas = { toBlob: (f, tipo) => f(new Blob(["x"], { type: tipo })) };
    return { fim: await I.compartilhar({ canvas, texto: "Meu time" }), baixados };
  } finally {
    Object.defineProperty(globalThis, "navigator", antes.navigator);
    globalThis.document = antes.document;
  }
}
const falha = (name) => async () => { throw Object.assign(new Error(name), { name }); };

test("compartilha o arquivo quando o aparelho aceita", async () => {
  let enviado;
  const r = await compartilhar({ canShare: () => true, share: async (d) => { enviado = d; } });
  assert.deepEqual([r.fim, r.baixados], ["enviada", []]);
  assert.equal(enviado.files[0].name, "meu-time.png");
  assert.equal(enviado.files[0].type, "image/png");
  assert.equal(enviado.text, "Meu time");
});

test("sem compartilhamento de arquivo, ou se ele falhar, baixa meu-time.png", async () => {
  for (const nav of [{}, { canShare: () => false, share: falha("Nunca") }, { canShare: () => true, share: falha("NotAllowedError") }]) {
    const r = await compartilhar(nav);
    assert.deepEqual([r.fim, r.baixados], ["baixada", ["meu-time.png"]]);
  }
});

test("fechar a janela de compartilhar não é erro e não baixa nada", async () => {
  const r = await compartilhar({ canShare: () => true, share: falha("AbortError") });
  assert.deepEqual([r.fim, r.baixados], ["cancelada", []]);
});
