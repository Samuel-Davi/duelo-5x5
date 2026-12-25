const test = require("node:test");
const assert = require("node:assert/strict");
const { acrescimos, comPosicoes } = require("./posicoes.js");

const MEIA = "Q193592", ATACANTE = "Q280658", ZAGUEIRO = "Q336286", GOLEIRO = "Q201330", MEIA_ALA = "Q8025128";
const novas = (vagas, q) => acrescimos(vagas, q).novas;
const recusadas = (vagas, q) => acrescimos(vagas, q).recusadas;

test("soma as vagas dos dados sem repetir as que já existem", () => {
  assert.deepEqual(novas(["ATA"], [MEIA_ALA]), ["MEI"]);
  assert.deepEqual(novas(["MEI"], [MEIA_ALA, MEIA]), ["ATA"]);
  assert.deepEqual(novas(["MEI", "ATA"], [ATACANTE]), []);
});

test("goleiro não ganha vaga e jogador de linha não vira goleiro", () => {
  assert.deepEqual(novas(["GOL"], [ATACANTE]), []);
  assert.deepEqual(novas(["DEF"], [GOLEIRO]), []);
});

test("não salta entre a defesa e o ataque", () => {
  assert.deepEqual(novas(["DEF"], [ATACANTE]), []);
  assert.deepEqual(recusadas(["DEF"], [ATACANTE]), ["ATA"]);
  assert.deepEqual(novas(["DEF"], [MEIA_ALA]), ["MEI"]);
  assert.deepEqual(recusadas(["ATA"], [ZAGUEIRO]), ["DEF"]);
});

test("meia só ganha a defesa quando os dados têm as duas funções", () => {
  assert.deepEqual(novas(["MEI"], [ZAGUEIRO]), []);
  assert.deepEqual(novas(["MEI"], [ZAGUEIRO, MEIA]), ["DEF"]);
});

test("item que não é posição de futebol é ignorado", () => {
  assert.deepEqual(acrescimos(["ATA"], ["Q177325", "Q65658786"]), { novas: [], recusadas: [] });
});

test("grava o sufixo no formato de dados.js, sem tocar nas notas", () => {
  const texto = `  { id: "san10", pacote: "BR",\n    jogadores: {\n      MEI: "Ganso 87, Elano 81",\n      ATA: "Neymar 94, André 81+4",\n    } },\n`;
  const saida = comPosicoes(texto, { "san10|Neymar": ["MEI"], "san10|Ganso": ["ATA"], "san10|André": ["MEI"] });
  assert.match(saida, /MEI: "Ganso 87\/ATA, Elano 81",/);
  assert.match(saida, /ATA: "Neymar 94\/MEI, André 81\+4\/MEI",/);
});
