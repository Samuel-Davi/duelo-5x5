// grupos.js contra as regras de verdade, com várias pessoas.
const test = require("node:test");
const assert = require("node:assert/strict");
const { BANCO, NS, token, admin } = require("./apoio.js");
const Banco = require("../banco.js"), Grupos = require("../grupos.js"), Dia = require("../dia.js"), { novoId } = require("../rede.js");

const buscar = (u, o) => fetch(`${u}${u.includes("?") ? "&" : "?"}ns=${NS}`, o);
const HOJE = Dia.numero(Date.now()), SEMANA = Dia.semana(HOJE);
async function pessoa(uid, nome = uid) {
  await admin.por(`usuarios/${uid}`, { nome, jogador: novoId(), termos: { v: 2, em: 1 } });
  return Grupos.criar(Banco.criar({ url: BANCO, buscar, token: async () => token(uid) }), () => ({ uid, nome }));
}
const time = (grupos, x = {}) => ({ dia: HOJE, codigo: "WzEsAbc", f: 400, t: 50000, grupos, ...x });
const convite = async (g) => (await admin.ler(`grupos/${g}`)).convite;

test("criar, convidar, entrar duas vezes, trocar o nome e sair", async () => {
  await admin.limpar();
  const ana = await pessoa("ana"), bia = await pessoa("bia"), g = await ana.criarGrupo("  Turma <da> firma ");
  assert.equal(await bia.entrar(await convite(g)), g);
  const antes = await admin.ler(`membros/${g}/bia`);
  assert.equal(await bia.entrar(await convite(g)), g);
  assert.deepEqual(await admin.ler(`membros/${g}/bia`), antes, "entrar de novo não muda nada");
  assert.deepEqual((await bia.meus()).grupos.map((x) => [x.nome, x.dono]), [["Turma da firma", "ana"]]);
  await bia.renomear("Bianca");
  assert.equal((await ana.abrir(g, SEMANA)).membros.bia.nome, "Bianca");
  await bia.sair(g);
  assert.deepEqual((await bia.meus()).grupos, []);
  await assert.rejects(bia.abrir(g, SEMANA), { motivo: "fora" });
  await assert.rejects(ana.sair(g), { motivo: "donoSai" });
});
test("removido não volta com o convite antigo, e só a dona manda", async () => {
  await admin.limpar();
  const ana = await pessoa("ana"), bia = await pessoa("bia"), caio = await pessoa("caio"), g = await ana.criarGrupo("Turma"), velho = await convite(g);
  await bia.entrar(velho); await caio.entrar(velho);
  await assert.rejects(caio.remover(g, "bia"), { motivo: "dono" });
  await assert.rejects(caio.trocarConvite(g), { motivo: "dono" });
  await assert.rejects(caio.passar(g, "caio"), { motivo: "dono" });
  await assert.rejects(caio.apagar(g), { motivo: "dono" });
  await ana.remover(g, "bia");
  await assert.rejects(bia.entrar(velho), { motivo: "convite" });
  await assert.rejects(bia.abrir(g, SEMANA), { motivo: "fora" });
  await assert.rejects(bia.times(g, HOJE), { motivo: "fora" });
  assert.equal(await admin.ler(`convites/${velho}`), null);
  await ana.trocarConvite(g);
  await bia.entrar(await convite(g));
  await ana.passar(g, "bia");
  await ana.sair(g);
  assert.deepEqual(Object.keys((await bia.abrir(g, SEMANA)).membros).sort(), ["bia", "caio"]);
});
test("desafio do dia: uma vez, vai para todos os grupos, e os times só aparecem para quem enviou", async () => {
  await admin.limpar();
  const ana = await pessoa("ana"), bia = await pessoa("bia"), g = await ana.criarGrupo("Um"), g2 = await ana.criarGrupo("Dois");
  await bia.entrar(await convite(g)); await ana.entrarNoGeral();
  const grupos = await ana.comecarDia(HOJE);
  assert.deepEqual(grupos.sort(), [g, g2, "geral"].sort());
  await assert.rejects(ana.comecarDia(HOJE), { motivo: "jogou" });
  assert.deepEqual((await ana.comecarDia(HOJE, true)).sort(), grupos, "a resposta se perdeu: o mesmo aparelho pode seguir");
  await assert.rejects(bia.comecarDia(HOJE + 1, true), { motivo: "relogio" });
  assert.equal(await ana.enviarDia(time(grupos)), 3);
  assert.equal(await ana.enviarDia(time(grupos)), 3, "repetir o envio não perde nem duplica");
  await assert.rejects(bia.times(g, HOJE), { motivo: "times" });
  const v = await bia.abrir(g, SEMANA);
  assert.deepEqual(Dia.classificar(v.placar, v.membros).map((x) => [x.nome, x.pontos, x.posicao]), [["ana", 400, 1]]);
  await bia.enviarDia({ ...time(await bia.comecarDia(HOJE)), f: 410 });
  assert.deepEqual(Object.keys(await bia.times(g, HOJE)).sort(), ["ana", "bia"]);
  assert.equal(await admin.ler(`placar/${g2}/${SEMANA}/bia`), null);
});
test("removida no meio da partida: o time ainda entra nos outros grupos", async () => {
  await admin.limpar();
  const ana = await pessoa("ana"), bia = await pessoa("bia"), g = await ana.criarGrupo("Um"), g2 = await bia.criarGrupo("Dois");
  await bia.entrar(await convite(g));
  const grupos = await bia.comecarDia(HOJE);
  await ana.remover(g, "bia");
  assert.equal(await bia.enviarDia(time(grupos)), 1);
  assert.ok(await admin.ler(`times/${g2}/${HOJE}/bia`));
  assert.equal(await admin.ler(`times/${g}`), null);
});
test("bloqueada no ranking geral ainda pontua no grupo dela", async () => {
  await admin.limpar();
  const bia = await pessoa("bia"), g = await bia.criarGrupo("Um");
  await bia.entrarNoGeral();
  await admin.por("bloqueados/bia", true);
  assert.equal(await bia.enviarDia(time(await bia.comecarDia(HOJE))), 1);
  assert.equal(await admin.ler("placar/geral"), null);
  await bia.renomear("Bianca");
  assert.equal(await admin.ler(`membros/${g}/bia/nome`), "Bianca");
  await bia.sair("geral");
  await assert.rejects(bia.entrarNoGeral(), { motivo: "geral" });
  assert.ok(await admin.ler(`placar/${g}`));
});
test("limites: a pessoa 51 não fica, e ninguém passa de 10 grupos", async () => {
  await admin.limpar();
  const ana = await pessoa("ana"), bia = await pessoa("bia"), g = await ana.criarGrupo("Cheio"), c = await convite(g);
  await admin.por(`membros/${g}`, { ana: { nome: "ana", em: 1, convite: c }, ...Object.fromEntries(Array.from({ length: 49 }, (_, i) => [`x${i}`, { nome: `x${i}`, em: 2 + i, convite: c }])) });
  await assert.rejects(bia.entrar(c), { motivo: "cheio" });
  assert.equal(await admin.ler(`membros/${g}/bia`), null);
  for (let i = 0; i < 9; i++) await ana.criarGrupo(`G${i}`);
  await assert.rejects(ana.criarGrupo("Onze"), { motivo: "muitos" });
});
test("apagar o grupo com gente e placar não deixa resto", async () => {
  await admin.limpar();
  const ana = await pessoa("ana"), bia = await pessoa("bia"), g = await ana.criarGrupo("Fim");
  await bia.entrar(await convite(g));
  await bia.enviarDia(time(await bia.comecarDia(HOJE)));
  await ana.apagar(g);
  for (const c of ["grupos", "convites", "membros", "placar", "times"]) assert.equal(await admin.ler(c), null, c);
  assert.deepEqual([await admin.ler(`meus_grupos/ana/${g}`), await admin.ler(`meus_grupos/bia/${g}`)], ["saiu", "saiu"]);
});
