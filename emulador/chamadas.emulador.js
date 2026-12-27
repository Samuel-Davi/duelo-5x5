// Desafio aberto no grupo contra as regras de verdade, com ataques.
const test = require("node:test");
const assert = require("node:assert/strict");
const { BANCO, NS, token, pedir, admin } = require("./apoio.js");
const Banco = require("../banco.js"), Grupos = require("../grupos.js"), V = require("../vivo.js"), C = require("../chamadas.js"), { novoId } = require("../rede.js");

const AGORA = { ".sv": "timestamp" };
const buscar = (u, o) => fetch(`${u}${u.includes("?") ? "&" : "?"}ns=${NS}`, o);
const por = (uid, caminho, corpo) => pedir("PUT", caminho, { uid, corpo });
const tirar = (uid, caminho) => pedir("DELETE", caminho, { uid });
async function recusa(p, nome) { const r = await p; assert.equal(r.status, 401, `devia ser recusado: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); }

async function pessoa(uid) {
  const jogador = novoId();
  await admin.por(`usuarios/${uid}`, { nome: uid, jogador, termos: { v: 4, em: 1 } });
  const banco = Banco.criar({ url: BANCO, buscar, token: async () => token(uid) }), quem = () => ({ uid, nome: uid, jogador });
  return { uid, grupos: Grupos.criar(banco, quem), vivo: V.criar({ banco, pessoa: quem, url: BANCO }), chamadas: C.criar({ banco, pessoa: quem }) };
}
async function turma() {
  await admin.limpar();
  const [ana, bia, caio, davi] = await Promise.all(["ana", "bia", "caio", "davi"].map(pessoa));
  const gid = await ana.grupos.criarGrupo("Turma"), { convite } = await admin.ler(`grupos/${gid}`);
  await bia.grupos.entrar(convite);
  await caio.grupos.entrar(convite);
  return { ana, bia, caio, davi, gid, convite, lista: [{ gid, nome: "Turma" }] };
}

test("qualquer um do grupo vê e aceita; só o primeiro entra, e a sala cheia não volta para a lista", async () => {
  const { ana, bia, caio, gid, lista } = await turma(), { sala } = await ana.vivo.criarSala({ grupo: gid, disputa: "alto" });
  assert.equal((await ana.chamadas.publicar(gid, sala)).ok, true);
  assert.equal((await ana.chamadas.publicar(gid, sala)).ok, true, "renovar o sinal");
  assert.deepEqual(await ana.chamadas.leitor(lista)(), [], "o próprio não aparece");
  const [d] = await bia.chamadas.leitor(lista)();
  assert.deepEqual([d.nome, d.sala, d.disputa], ["ana", sala, "alto"]);
  const quem = [bia, caio], entradas = await Promise.all(quem.map((p) => p.vivo.entrarSala(sala)));
  assert.equal(entradas.filter((e) => e.ok).length, 1);
  assert.equal(entradas.find((e) => !e.ok).motivo, "cheia");
  assert.deepEqual(await quem[entradas.findIndex((e) => !e.ok)].chamadas.leitor(lista)(), []);
  assert.equal((await ana.chamadas.publicar(gid, sala)).ok, false, "sala cheia não renova");
  assert.equal((await ana.chamadas.retirar(gid)).ok, true);
  assert.equal((await ana.chamadas.retirar(gid)).ok, true, "retirar de novo não dá erro");
  assert.equal(await admin.ler("chamadas"), null);
});

test("ataques: ninguém publica pelo outro, com sala alheia, de outro grupo, amistosa ou inventada", async () => {
  const { ana, bia, davi, gid } = await turma(), { sala } = await ana.vivo.criarSala({ grupo: gid }), meu = `chamadas/${gid}/bia`;
  const certa = { sala, em: AGORA };
  await recusa(por("bia", `chamadas/${gid}/ana`, certa), "em nome de outra pessoa");
  await recusa(por("bia", meu, certa), "com a sala de outra pessoa");
  await recusa(por("bia", meu, { sala: novoId(), em: AGORA }), "sala inventada");
  await recusa(por("bia", meu, { sala: (await bia.vivo.criarSala({})).sala, em: AGORA }), "amistoso");
  const outro = await bia.grupos.criarGrupo("Outra");
  await recusa(por("bia", meu, { sala: (await bia.vivo.criarSala({ grupo: outro })).sala, em: AGORA }), "sala de outro grupo");
  await recusa(por("ana", `chamadas/${gid}/ana`, { sala, em: Date.now() + 86400000 }), "horário no futuro");
  await recusa(por("ana", `chamadas/${gid}/ana`, { ...certa, nome: "<b>" }), "campo a mais");
  await recusa(por("ana", `chamadas/${gid}/ana`, { sala: "../x", em: AGORA }), "código torto");
  await recusa(por("ana", `chamadas/${gid}`, { ana: certa }), "gravar o grupo inteiro");
  assert.equal((await ana.chamadas.publicar(gid, sala)).ok, true);
  await recusa(tirar("bia", `chamadas/${gid}/ana`), "membro tira o desafio alheio");
  await recusa(tirar("davi", `chamadas/${gid}/ana`), "de fora tira o desafio");
  await recusa(tirar("ana", `chamadas/${gid}`), "dona limpa tudo sem apagar o grupo");
  await recusa(pedir("GET", `chamadas/${gid}`, { uid: "davi" }), "de fora lê");
  await recusa(pedir("GET", `chamadas/${gid}`), "sem conta lê");
  await recusa(pedir("GET", "chamadas", { uid: "ana" }), "listar todos os grupos");
  assert.equal((await davi.vivo.entrarSala(sala)).ok, false, "de fora não entra nem sabendo a sala");
});

test("sair, ser removido e apagar o grupo levam o desafio junto", async () => {
  const { ana, bia, caio, gid, convite } = await turma();
  const abrir = async (p) => { const { sala } = await p.vivo.criarSala({ grupo: gid }); assert.equal((await p.chamadas.publicar(gid, sala)).ok, true); return sala; };
  const daBia = await abrir(bia);
  await bia.grupos.sair(gid);
  assert.equal(await admin.ler(`chamadas/${gid}/bia`), null);
  assert.equal((await bia.chamadas.publicar(gid, daBia)).ok, false, "quem saiu não chama mais");
  await abrir(caio);
  await ana.grupos.remover(gid, "caio");
  assert.equal(await admin.ler("chamadas"), null);
  await bia.grupos.entrar((await admin.ler(`grupos/${gid}`)).convite);
  assert.notEqual((await admin.ler(`grupos/${gid}`)).convite, convite);
  await abrir(bia);
  await abrir(ana);
  await recusa(pedir("PATCH", "", { uid: "ana", corpo: { [`grupos/${gid}`]: null } }), "apagar o grupo pela metade");
  await ana.grupos.apagar(gid);
  assert.equal(await admin.ler("chamadas"), null);
  assert.equal(await admin.ler("grupos"), null);
});
