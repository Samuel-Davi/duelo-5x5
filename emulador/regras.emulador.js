// Ataques às regras do banco. Se algum destes testes falhar, não publique as regras.
const test = require("node:test");
const assert = require("node:assert/strict");
const { pedir, admin } = require("./apoio.js");
const { novoId } = require("../rede.js");

// Sinais que invertem a ordem das letras na tela.
const INVERTIDOS = [..."\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069"];
const AGORA = { ".sv": "timestamp" };
const HOJE = Math.floor((Date.now() - 10800000) / 86400000), SEMANA = Math.floor((HOJE + 3) / 7);
const T1 = "WzEsAbc_-9", T2 = "WzEsXyz";

const por = (uid, caminho, corpo) => pedir("PUT", caminho, { uid, corpo });
const juntos = (uid, corpo) => pedir("PATCH", "", { uid, corpo });
const ler = (uid, caminho, consulta) => pedir("GET", caminho, { uid, consulta });
const apagar = (uid, caminho) => pedir("DELETE", caminho, { uid });
async function passa(p, nome = "") { const r = await p; assert.ok(r.ok, `devia passar: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); return r.valor; }
async function recusa(p, nome = "") { const r = await p; assert.equal(r.status, 401, `devia ser recusado: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); }
// Escrita que o banco nem entende (400) também não entrou.
async function naoEntra(p, nome = "") { const r = await p; assert.ok(r.status === 401 || r.status === 400, `devia ser recusado: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); }

const pessoa = (nome, x = {}) => ({ nome, jogador: novoId(), termos: { v: 1, em: AGORA }, ...x });
const criarGrupo = (uid, gid, convite, nome = "Turma") => ({
  [`grupos/${gid}`]: { nome, dono: uid, em: AGORA, convite }, [`convites/${convite}`]: gid,
  [`membros/${gid}/${uid}`]: { nome: uid, em: AGORA, convite }, [`meus_grupos/${uid}/${gid}`]: "dentro",
});
const entrar = (uid, gid, convite, nome = uid) => ({ [`membros/${gid}/${uid}`]: { nome, em: AGORA, ...(convite ? { convite } : {}) }, [`meus_grupos/${uid}/${gid}`]: "dentro" });
const sair = (uid, gid) => ({ [`membros/${gid}/${uid}`]: null, [`meus_grupos/${uid}/${gid}`]: "saiu" });
const jogar = (uid, gid, x = {}, dia = HOJE, semana = SEMANA) => ({ [`placar/${gid}/${semana}/${uid}/${dia}`]: { f: 400, t: 50000, ...x }, [`times/${gid}/${dia}/${uid}`]: T1 });

// Ana (dona), Bia (membro), Caio (tem conta, está fora) e um visitante sem conta.
async function cenario() {
  await admin.limpar();
  const g = novoId(), convite = novoId();
  for (const u of ["ana", "bia", "caio"]) await passa(por(u, `usuarios/${u}`, pessoa(u)));
  await passa(juntos("ana", criarGrupo("ana", g, convite)));
  await passa(juntos("bia", entrar("bia", g, convite)));
  return { g, convite };
}
const comecar = (uid) => passa(por(uid, `diario/${uid}/${HOJE}`, AGORA));

// ---------- Duelos ----------
test("duelos: visitante responde e pede revanche, uma vez cada", async () => {
  await admin.limpar();
  const d = novoId(), r = novoId();
  await passa(por(null, `duelos/${d}/r/${r}/b`, T1));
  await passa(por(null, `duelos/${d}/r/${r}/va`, `${novoId()}.${T1}`));
  await passa(por(null, `duelos/${d}/r/${r}/vb`, `${novoId()}.${T1}`));
  assert.equal((await passa(ler(null, `duelos/${d}/r`, { orderBy: '"$key"', limitToFirst: 60 })))[r].b, T1);
});
test("duelos: 20 ataques sem conta", async () => {
  await admin.limpar();
  const d = novoId(), r = novoId(), b = `duelos/${d}/r/${r}/b`, rev = `${novoId()}.${T1}`;
  await passa(por(null, b, T1));
  await passa(por(null, `duelos/${d}/r/${r}/va`, rev));
  const ataques = {
    "ler tudo": ler(null, ""),
    "listar duelos": ler(null, "duelos"),
    "listar com shallow": ler(null, "duelos", { shallow: "true" }),
    "ler com id curto": ler(null, "duelos/abc"),
    "trocar a resposta": por(null, b, T2),
    "apagar a resposta": apagar(null, b),
    "apagar o duelo": apagar(null, `duelos/${d}`),
    "apagar tudo": apagar(null, ""),
    "trocar a revanche": por(null, `duelos/${d}/r/${r}/va`, `${novoId()}.${T2}`),
    "gravar o duelo inteiro": por(null, `duelos/${novoId()}`, { r: { [novoId()]: { b: T1 } } }),
    "gravar a resposta inteira": por(null, `duelos/${d}/r/${novoId()}`, { b: T1 }),
    "trocar por PATCH na raiz": juntos(null, { [b]: T2 }),
    "campo desconhecido": por(null, `duelos/${d}/r/${r}/x`, T1),
    "campo fora de r": por(null, `duelos/${d}/x`, T1),
    "número no lugar do texto": por(null, `duelos/${d}/r/${novoId()}/b`, 5),
    "objeto no lugar do texto": por(null, `duelos/${d}/r/${novoId()}/b`, { x: T1 }),
    "código com HTML": por(null, `duelos/${d}/r/${novoId()}/b`, `${T1}<b>`),
    "texto enorme": por(null, `duelos/${d}/r/${novoId()}/b`, `WzEs${"A".repeat(2396)}`),
    "revanche sem resposta": por(null, `duelos/${d}/r/${novoId()}/va`, rev),
    "id de resposta inválido": por(null, `duelos/${d}/r/abc/b`, T1),
  };
  assert.equal(Object.keys(ataques).length, 20);
  for (const [nome, p] of Object.entries(ataques)) await recusa(p, nome);
  await recusa(por(null, `duelos/${d}/r/${novoId()}/b/fundo`, T1), "por baixo do campo");
  await recusa(por(null, `duelos/abc/r/${r}/b`, T1), "id de duelo inválido");
  for (const v of [T1, `abc.${T1}`, `${novoId()}.oi`, 5]) await recusa(por(null, `duelos/${d}/r/${r}/vb`, v), `revanche ${v}`);
  // Um pedido ruim derruba o pedido inteiro.
  const novo = `duelos/${d}/r/${novoId()}/b`;
  await recusa(juntos(null, { [novo]: T1, [b]: T2 }));
  assert.equal(await admin.ler(novo), null);
  assert.equal(await admin.ler(b), T1);
});

// ---------- Fora da tabela ----------
test("raiz, caminhos inventados e bloqueados: ninguém lê nem grava", async () => {
  await cenario();
  await admin.por("bloqueados/bia", true);
  for (const uid of [null, "ana", "bia"]) {
    for (const c of ["", "bloqueados", "bloqueados/bia", "usuarios", "historico", "votos", "pesquisa", "pesquisa_aceite", "convites", "grupos", "membros", "meus_grupos", "diario", "placar", "times", "admin"]) {
      await recusa(ler(uid, c), `ler ${c}`);
      await recusa(ler(uid, c, { shallow: "true" }), `listar ${c}`);
      await recusa(por(uid, c, { x: 1 }), `gravar ${c}`);
      await recusa(apagar(uid, c), `apagar ${c}`);
    }
    await recusa(por(uid, "bloqueados/caio", true));
    await recusa(juntos(uid, { "bloqueados/bia": null }));
    await recusa(juntos(uid, { "novo/x": 1 }));
  }
});

// ---------- Usuário ----------
test("usuarios: só a própria pessoa, e só com os termos", async () => {
  await admin.limpar();
  const p = pessoa("Ana");
  await recusa(por("ana", "usuarios/ana", { nome: "Ana", jogador: p.jogador }), "sem termos");
  await passa(por("ana", "usuarios/ana", p));
  assert.equal((await passa(ler("ana", "usuarios/ana"))).nome, "Ana");
  await passa(por("ana", "usuarios/ana/nome", "Ana Clara"));
  await passa(por("ana", "usuarios/ana/termos", { v: 2, em: AGORA }));
  for (const uid of [null, "bia"]) {
    await recusa(ler(uid, "usuarios/ana"));
    await recusa(ler(uid, "usuarios/ana/jogador"));
    await recusa(por(uid, "usuarios/ana", pessoa("Outra")));
    await recusa(por(uid, "usuarios/ana/nome", "Outra"));
    await recusa(apagar(uid, "usuarios/ana"));
    await recusa(juntos(uid, { "usuarios/ana/nome": "Outra" }));
  }
});
test("usuarios: tipos, tamanhos, horário e campos a mais", async () => {
  await admin.limpar();
  const ruins = {
    "e-mail": pessoa("Ana", { email: "a@b.c" }), "foto": pessoa("Ana", { foto: "x" }), "nome vazio": pessoa(""), "nome em branco": pessoa("   "),
    "nome longo": pessoa("x".repeat(25)), "nome número": pessoa(5), "nome objeto": pessoa({ a: 1 }), "HTML": pessoa("<b>Ana"),
    "quebra de linha": pessoa("An\na"), "jogador curto": pessoa("Ana", { jogador: "abc" }), "jogador maiúsculo": pessoa("Ana", { jogador: "A".repeat(22) }), "jogador número": pessoa("Ana", { jogador: 5 }),
    "termos texto": pessoa("Ana", { termos: "sim" }), "versão 0": pessoa("Ana", { termos: { v: 0, em: AGORA } }), "versão enorme": pessoa("Ana", { termos: { v: 1001, em: AGORA } }), "versão quebrada": pessoa("Ana", { termos: { v: 1.5, em: AGORA } }), "versão texto": pessoa("Ana", { termos: { v: "1", em: AGORA } }),
    "data do celular": pessoa("Ana", { termos: { v: 1, em: Date.now() - 5000 } }), "sem data": pessoa("Ana", { termos: { v: 1 } }), "termo a mais": pessoa("Ana", { termos: { v: 1, em: AGORA, ip: "1" } }), "texto solto": "oi", "verdadeiro": true,
  };
  for (const [nome, corpo] of Object.entries(ruins)) await recusa(por("ana", "usuarios/ana", corpo), nome);
  for (const c of INVERTIDOS) await recusa(por("ana", "usuarios/ana", pessoa(`An${c}a`)), "invertido");
  await passa(por("ana", "usuarios/ana", pessoa("José d'Ávila-9 Łu 😀")));
  await recusa(por("ana", "usuarios/ana/jogador", novoId()), "trocar o código do jogador");
  await recusa(por("ana", "usuarios/ana/termos/v", 3), "versão nova sem data nova");
  await recusa(por("ana", "usuarios/ana/termos/em", 1));
  for (const c of ["nome", "jogador", "termos", "termos/em"]) await recusa(apagar("ana", `usuarios/ana/${c}`), `apagar só ${c}`);
  await passa(por("ana", "usuarios/ana/termos", { v: 3, em: AGORA }));
  await recusa(por("ana", "usuarios/ana/termos", { v: 2, em: AGORA }), "voltar de versão");
});
test("sem ter aceitado os termos, a conta do Google não grava nada", async () => {
  const { g, convite } = await cenario();
  const k = `${novoId()}_${novoId()}`;
  await recusa(por("novo", `historico/novo/${k}`, "{}"));
  await recusa(por("novo", `votos/novo/fla09/ze`, 74));
  await recusa(por("novo", `diario/novo/${HOJE}`, AGORA));
  await recusa(por("novo", "pesquisa_aceite/novo", { v: 1, em: AGORA, pid: novoId() }));
  await recusa(juntos("novo", entrar("novo", g, convite)));
  await recusa(juntos("novo", entrar("novo", "geral")));
  await recusa(juntos("novo", criarGrupo("novo", novoId(), novoId())));
  // Conta e histórico podem nascer juntos.
  await passa(juntos("novo", { "usuarios/novo": pessoa("Novo"), [`historico/novo/${k}`]: "{}" }));
});

// ---------- Histórico e votos ----------
test("historico: só a própria pessoa, texto de até 400 letras", async () => {
  await cenario();
  const k = `${novoId()}_${novoId()}`, c = `historico/ana/${k}`;
  await passa(por("ana", c, `{${"x".repeat(398)}}`));
  assert.ok((await passa(ler("ana", "historico/ana")))[k]);
  await passa(juntos("ana", { [c]: "{}", [`historico/ana/${novoId()}_${novoId()}`]: "{}" }));
  for (const [nome, v] of Object.entries({ "401 letras": `{${"x".repeat(399)}}`, "número": 5, "objeto": { a: 1 }, "outro texto": "oi", "verdadeiro": true })) await recusa(por("ana", c, v), nome);
  for (const x of ["abc", novoId(), `${novoId()}_${novoId()}_`, `${novoId()}-${novoId()}`]) await recusa(por("ana", `historico/ana/${x}`, "{}"), x);
  await recusa(por("ana", "historico/ana", "{}"), "texto no lugar da lista");
  await recusa(por("ana", `${c}/x`, "{}"), "por baixo");
  for (const uid of [null, "bia"]) {
    await recusa(ler(uid, "historico/ana")); await recusa(ler(uid, c)); await recusa(por(uid, c, "{}")); await recusa(apagar(uid, "historico/ana")); await recusa(juntos(uid, { [c]: null }));
  }
  await passa(apagar("ana", c));
});
test("votos: cinco valores, só a própria pessoa", async () => {
  await cenario();
  for (const v of [65, 74, 82, 89, 95]) await passa(por("ana", "votos/ana/fla09/ze_roberto", v));
  for (const v of [66, 0, -65, 74.5, "74", true, { a: 74 }]) await recusa(por("ana", "votos/ana/fla09/ze_roberto", v), JSON.stringify(v));
  for (const c of ["FLA09/ze", "fla/ze", "fla09/Zé", "fla09/a b", `fla09/${"a".repeat(41)}`, "fla09/ze/mais"]) await recusa(por("ana", `votos/ana/${encodeURI(c)}`, 74), c);
  await recusa(por("ana", "votos/ana", 74)); await recusa(por("ana", "votos/ana/fla09", 74));
  await recusa(por("ana", "votos/ana", { fla09: 74 }));
  assert.equal(await passa(ler("ana", "votos/ana/fla09/ze_roberto")), 95);
  for (const uid of [null, "bia"]) { await recusa(ler(uid, "votos/ana")); await recusa(por(uid, "votos/ana/fla09/ze_roberto", 65)); await recusa(apagar(uid, "votos/ana")); }
});

// ---------- Grupos ----------
test("grupos: quem está fora não lê nada, por nenhum caminho", async () => {
  const { g } = await cenario();
  await comecar("ana"); await passa(juntos("ana", jogar("ana", g)));
  for (const uid of [null, "caio"]) for (const c of [`grupos/${g}`, `grupos/${g}/convite`, `membros/${g}`, `membros/${g}/ana`, `placar/${g}`, `placar/${g}/${SEMANA}`, `placar/${g}/${SEMANA}/ana/${HOJE}`, `times/${g}`, `times/${g}/${HOJE}`, `times/${g}/${HOJE}/ana`, "meus_grupos/ana"]) {
    await recusa(ler(uid, c), c); await recusa(ler(uid, c, { shallow: "true" }), c);
  }
  for (const c of [`grupos/${g}`, `membros/${g}`, `placar/${g}`, `placar/${g}/${SEMANA}`]) assert.ok(await passa(ler("bia", c)), c);
  await recusa(ler("bia", "meus_grupos/ana"));
});
test("grupos: criar exige tudo ligado e dono igual a quem grava", async () => {
  const { g, convite } = await cenario();
  const n = novoId(), c = novoId(), bom = criarGrupo("caio", n, c);
  const sem = (k) => Object.fromEntries(Object.entries(bom).filter(([x]) => !x.startsWith(k)));
  for (const k of ["grupos/", "convites", "membros", "meus_grupos"]) await recusa(juntos("caio", sem(k)), `sem ${k}`);
  const com = (x) => ({ ...bom, [`grupos/${n}`]: { ...bom[`grupos/${n}`], ...x } });
  for (const [nome, x] of Object.entries({ "dono outro": { dono: "ana" }, "dono número": { dono: 5 }, "data falsa": { em: 5 }, "nome vazio": { nome: "" }, "nome longo": { nome: "x".repeat(31) }, "nome com HTML": { nome: "<script>" }, "campo a mais": { publico: true }, "convite de outro grupo": { convite }, "convite curto": { convite: "abc" } })) await recusa(juntos("caio", com(x)), nome);
  for (const x of INVERTIDOS) await recusa(juntos("caio", com({ nome: `a${x}b` })), "invertido");
  await recusa(juntos("caio", criarGrupo("caio", "geral", c)), "tomar o ranking geral");
  await recusa(juntos("caio", criarGrupo("caio", "abc", c)), "id curto");
  await recusa(juntos("caio", criarGrupo("caio", n, convite)), "tomar um convite que já existe");
  await recusa(juntos("caio", criarGrupo("caio", g, c)), "tomar um grupo que já existe");
  await recusa(juntos(null, bom), "visitante");
  await passa(juntos("caio", com({ nome: "x".repeat(30) })));
});
test("entrar: só com o convite atual daquele grupo, e só em nome próprio", async () => {
  const { g, convite } = await cenario();
  const outro = novoId(), cOutro = novoId();
  await passa(juntos("caio", criarGrupo("caio", outro, cOutro)));
  await recusa(juntos("caio", entrar("caio", g, novoId())), "código inventado");
  await recusa(juntos("caio", entrar("caio", g, cOutro)), "convite de outro grupo");
  await recusa(juntos("caio", entrar("caio", g)), "sem convite");
  await recusa(juntos("caio", entrar("bia", outro, cOutro)), "pôr outra pessoa");
  await recusa(juntos("caio", entrar("caio", novoId())), "grupo que não existe");
  const fora = novoId();
  await recusa(juntos("caio", { ...entrar("caio", g, fora), [`convites/${fora}`]: g }), "criar o próprio convite");
  await recusa(juntos("caio", { ...entrar("caio", g, fora), [`convites/${fora}`]: g, [`grupos/${g}/convite`]: fora }), "trocar o convite para entrar");
  await recusa(por("caio", `membros/${g}/caio`, { nome: "Caio", em: AGORA, convite }), "sem marcar em meus_grupos");
  await recusa(por("caio", `meus_grupos/caio/${g}`, "dentro"), "marcar sem entrar");
  const e = (x) => ({ ...entrar("caio", g, convite), [`membros/${g}/caio`]: { nome: "Caio", em: AGORA, convite, ...x } });
  for (const [nome, x] of Object.entries({ "data falsa": { em: 1 }, "campo a mais": { dono: true }, "nome longo": { nome: "x".repeat(25) }, "HTML": { nome: "<i>" } })) await recusa(juntos("caio", e(x)), nome);
  for (const x of INVERTIDOS) await recusa(juntos("caio", e({ nome: `a${x}b` })), "invertido");
  await recusa(por("caio", `membros/${g}`, { caio: { nome: "Caio", em: AGORA, convite } }), "pelo pai");
  assert.equal(await passa(ler("caio", `convites/${convite}`)), g);
  await recusa(ler(null, `convites/${convite}`), "visitante lê convite");
  await passa(juntos("caio", entrar("caio", g, convite)));
});
test("membro comum não manda no grupo", async () => {
  const { g, convite } = await cenario(), c2 = novoId();
  const ataques = {
    "remover a dona": { [`membros/${g}/ana`]: null }, "remover a dona e marcar": sair("ana", g), "trocar o nome": { [`grupos/${g}/nome`]: "Da Bia" }, "virar dona": { [`grupos/${g}/dono`]: "bia" },
    "apagar o grupo": { [`grupos/${g}`]: null }, "trocar o convite": { [`grupos/${g}/convite`]: c2, [`convites/${c2}`]: g, [`convites/${convite}`]: null }, "apagar o convite": { [`convites/${convite}`]: null },
    "segundo convite": { [`convites/${c2}`]: g }, "mudar o nome da dona": { [`membros/${g}/ana/nome`]: "X" }, "marcar a dona como fora": { [`meus_grupos/ana/${g}`]: "saiu" }, "apagar placares": { [`placar/${g}`]: null }, "apagar times": { [`times/${g}`]: null },
  };
  await comecar("ana"); await passa(juntos("ana", jogar("ana", g)));
  await passa(por("duda", "usuarios/duda", pessoa("Duda"))); await passa(juntos("duda", entrar("duda", g, convite)));
  ataques["remover outro membro"] = sair("duda", g); ataques["mudar o nome de outro membro"] = { [`membros/${g}/duda/nome`]: "X" }; ataques["remover sem marcar"] = { [`membros/${g}/duda`]: null };
  for (const uid of ["bia", "caio", null]) for (const [nome, x] of Object.entries(ataques)) await recusa(juntos(uid, x), nome);
  await recusa(apagar("bia", `grupos/${g}`)); await recusa(apagar("bia", `membros/${g}`)); await recusa(apagar("bia", `membros/${g}/ana`));
});
test("membro muda só o próprio nome, mesmo com o convite trocado", async () => {
  const { g, convite } = await cenario(), c2 = novoId();
  await passa(juntos("ana", { [`grupos/${g}/convite`]: c2, [`convites/${c2}`]: g, [`convites/${convite}`]: null }));
  await passa(por("bia", `membros/${g}/bia/nome`, "Beatriz"));
  await recusa(por("bia", `membros/${g}/bia/em`, AGORA)); await recusa(por("bia", `membros/${g}/bia/convite`, c2)); await recusa(por("bia", `membros/${g}/bia/nome`, "x".repeat(25)));
  for (const c of ["nome", "em", "convite"]) await recusa(apagar("bia", `membros/${g}/bia/${c}`), c);
  await recusa(juntos("caio", entrar("caio", g, convite)), "convite antigo");
  await recusa(ler("caio", `grupos/${g}`));
  await passa(juntos("caio", entrar("caio", g, c2)));
});
test("dona: trocar nome e convite, sem deixar convite velho valendo", async () => {
  const { g, convite } = await cenario(), c2 = novoId();
  await passa(por("ana", `grupos/${g}/nome`, "Turma nova"));
  await recusa(juntos("ana", { [`grupos/${g}/convite`]: c2, [`convites/${c2}`]: g }), "convite velho continua");
  await recusa(por("ana", `grupos/${g}/convite`, c2), "convite que não existe");
  await recusa(por("ana", `grupos/${g}/em`, AGORA)); await recusa(por("ana", `grupos/${g}/x`, 1)); await recusa(apagar("ana", `grupos/${g}/nome`));
  await recusa(por("ana", `grupos/${g}/dono`, "caio"), "passar para quem está fora");
  await recusa(por("ana", `membros/${g}/bia/nome`, "Apelido"), "dona troca o nome de alguém");
  await recusa(apagar("ana", `convites/${convite}`), "grupo sem convite"); await recusa(por("ana", `convites/${c2}`, g), "dois convites ao mesmo tempo");
  for (const [a, b] of [["abc", g], [c2, "abc"], [c2, 5], [c2, novoId()], [convite, g]]) await recusa(por("ana", `convites/${a}`, b), `convite ${a} ${b}`);
  const alheio = novoId(), cAlheio = novoId();
  await passa(juntos("caio", criarGrupo("caio", alheio, cAlheio)));
  await recusa(juntos("ana", { [`convites/${cAlheio}`]: g }), "tomar convite alheio");
  await recusa(juntos("ana", { [`convites/${cAlheio}`]: null }), "apagar convite alheio");
  await passa(juntos("ana", { [`grupos/${g}/convite`]: c2, [`convites/${c2}`]: g, [`convites/${convite}`]: null }));
  assert.equal(await admin.ler(`convites/${convite}`), null);
});
test("sair e remover: a marca \"saiu\" fica, e quem saiu perde o acesso", async () => {
  const { g, convite } = await cenario();
  await comecar("bia"); await passa(juntos("bia", jogar("bia", g)));
  await recusa(juntos("ana", sair("ana", g)), "dona sai sem passar o grupo");
  await recusa(apagar("bia", `membros/${g}/bia`), "sair sem marcar");
  await recusa(apagar("bia", `meus_grupos/bia/${g}`), "sumir com a marca");
  await recusa(por("bia", `meus_grupos/bia/${g}`, "saiu"), "marcar sem sair");
  await recusa(por("bia", `meus_grupos/bia/${novoId()}`, "saiu"), "marca de grupo onde nunca esteve");
  await recusa(por("bia", `meus_grupos/bia/${g}`, "talvez")); await recusa(por("bia", "meus_grupos/bia", { [g]: "saiu" }));
  await recusa(juntos("ana", { [`meus_grupos/bia/${g}`]: null }), "dona apaga a marca");
  await recusa(juntos("ana", { [`meus_grupos/caio/${g}`]: "saiu" }), "dona marca quem nunca entrou");
  await passa(juntos("ana", sair("bia", g)));
  for (const c of [`grupos/${g}`, `membros/${g}`, `placar/${g}`, `times/${g}/${HOJE}`]) await recusa(ler("bia", c), c);
  await recusa(por("bia", `placar/${g}/${SEMANA}/bia/${HOJE}`, { f: 1, t: 1 }));
  assert.equal(await admin.ler(`meus_grupos/bia/${g}`), "saiu");
  await passa(juntos("bia", entrar("bia", g, convite)), "volta com convite");
  await passa(juntos("bia", sair("bia", g)));
});
test("passar o grupo: a nova dona manda, a antiga pode sair", async () => {
  const { g } = await cenario();
  await passa(juntos("ana", { [`grupos/${g}/dono`]: "bia", ...sair("ana", g) }));
  await recusa(juntos("ana", { [`grupos/${g}/nome`]: "Volta" }));
  await passa(por("bia", `grupos/${g}/nome`, "Da Bia"));
});
test("apagar o grupo: leva tudo junto, e ninguém recria o grupo para ler o que sobrou", async () => {
  const { g, convite } = await cenario();
  await comecar("bia"); await passa(juntos("bia", jogar("bia", g)));
  const tudo = { [`grupos/${g}`]: null, [`convites/${convite}`]: null, [`placar/${g}`]: null, [`times/${g}`]: null, ...sair("ana", g), ...sair("bia", g) };
  const sem = (k) => Object.fromEntries(Object.entries(tudo).filter(([x]) => x !== k));
  for (const k of [`convites/${convite}`, `placar/${g}`, `times/${g}`, `membros/${g}/bia`]) await recusa(juntos("ana", sem(k)), `sobrou ${k}`);
  await recusa(juntos("ana", Object.fromEntries(Object.entries(tudo).filter(([x]) => !x.includes("bia")))), "sobrou a Bia inteira");
  await recusa(apagar("ana", `placar/${g}`), "limpar o placar com o grupo vivo"); await recusa(apagar("ana", `times/${g}`));
  await recusa(apagar("ana", `placar/${g}/${SEMANA}/bia/${HOJE}`), "dona apaga o ponto de alguém"); await recusa(apagar("ana", `times/${g}/${HOJE}/bia`));
  await recusa(juntos("bia", tudo));
  await passa(juntos("ana", tudo));
  for (const c of [`grupos/${g}`, `membros/${g}`, `placar/${g}`, `times/${g}`, `convites/${convite}`]) assert.equal(await admin.ler(c), null, c);
  for (const [c, v] of [[`placar/${g}/${SEMANA}/bia/${HOJE}`, { f: 1, t: 1 }], [`times/${g}/${HOJE}/bia`, T1], [`membros/${g}/bia`, { nome: "Bia", em: 1, convite }]]) {
    await admin.por(c, v);
    await recusa(juntos("caio", criarGrupo("caio", g, novoId())), `recriar sobre ${c}`);
    for (const x of [c, c.split("/").slice(0, 2).join("/")]) await recusa(apagar("caio", x), `apagar ${x} de grupo que não existe`);
    await admin.por(c, null);
  }
});

// ---------- Desafio do dia ----------
test("diario: só hoje, uma vez, com o horário do servidor", async () => {
  await cenario();
  for (const d of [HOJE - 1, HOJE + 1, `0${HOJE}`, `${HOJE}x`, "abc"]) await recusa(por("bia", `diario/bia/${d}`, AGORA), `dia ${d}`);
  for (const v of [Date.now() - 60000, Date.now() + 60000, "x", true, { em: AGORA }]) await recusa(por("bia", `diario/bia/${HOJE}`, v), JSON.stringify(v));
  await recusa(por("bia", "diario/bia", { [HOJE]: AGORA }), "pelo pai"); await recusa(por("bia", "diario/bia", 1));
  await recusa(por("ana", `diario/bia/${HOJE}`, AGORA)); await recusa(por(null, `diario/bia/${HOJE}`, AGORA));
  await comecar("bia");
  assert.ok((await passa(ler("bia", "diario/bia")))[HOJE]);
  await recusa(por("bia", `diario/bia/${HOJE}`, AGORA), "recomeçar");
  await recusa(apagar("bia", `diario/bia/${HOJE}`), "apagar para recomeçar"); await recusa(apagar("bia", "diario/bia"));
  for (const uid of ["ana", null]) await recusa(ler(uid, "diario/bia"));
});
test("placar: em nome próprio, uma vez, com diario e dentro dos limites", async () => {
  const { g } = await cenario();
  const c = `placar/${g}/${SEMANA}/bia/${HOJE}`;
  await recusa(por("bia", c, { f: 400, t: 1 }), "sem diario");
  await recusa(juntos("bia", { [`diario/bia/${HOJE}`]: AGORA, [c]: { f: 400, t: 1 } }), "diario na mesma hora");
  await comecar("bia"); await comecar("caio");
  for (const x of [{ f: 536, t: 1 }, { f: -1, t: 1 }, { f: "9", t: 1 }, { f: 1.5, t: 1 }, { f: 1 }, { t: 1 }, { f: 1, t: 1000001 }, { f: 1, t: -1 }, { f: 1, t: "1" }, { f: 1, t: 0.5 }, { f: 1, t: 1, x: 1 }, { f: { a: 1 }, t: 1 }, 5, "x"]) await recusa(por("bia", c, x), JSON.stringify(x));
  await recusa(por("caio", `placar/${g}/${SEMANA}/caio/${HOJE}`, { f: 1, t: 1 }), "quem está fora");
  await recusa(por("bia", `placar/${g}/${SEMANA}/ana/${HOJE}`, { f: 1, t: 1 }), "em nome da Ana");
  await comecar("ana"); await recusa(por("bia", `placar/${g}/${SEMANA}/ana/${HOJE}`, { f: 1, t: 1 }), "em nome da Ana, que já começou o dia"); await recusa(juntos("bia", jogar("ana", g)));
  await recusa(por("bia", `placar/${g}/${SEMANA - 1}/bia/${HOJE}`, { f: 1, t: 1 }), "em outra semana"); await recusa(por("bia", `placar/${g}/${SEMANA + 1}/bia/${HOJE}`, { f: 1, t: 1 }));
  await recusa(por("bia", `placar/${g}/${SEMANA}/bia/${HOJE - 1}`, { f: 1, t: 1 }), "dia sem diario");
  await recusa(por("bia", `placar/${g}/${SEMANA}/bia`, { [HOJE]: { f: 1, t: 1 } }), "pelo pai"); await recusa(por("bia", `placar/${g}`, { [SEMANA]: { bia: { [HOJE]: { f: 1, t: 1 } } } }));
  await recusa(por("bia", `${c}/f`, 1), "campo solto");
  await passa(por("bia", c, { f: 535, t: 1000000 }));
  await recusa(por("bia", c, { f: 1, t: 1 }), "segundo placar"); await recusa(por("bia", `${c}/f`, 2)); await recusa(apagar("bia", `${c}/f`));
  await recusa(apagar("bia", c), "apagar para repetir"); await recusa(apagar("bia", `placar/${g}/${SEMANA}/bia`));
  await recusa(juntos("bia", { [c]: null, [`diario/bia/${HOJE}`]: null }));
});
test("placar de dia da semana passada só entra na semana certa", async () => {
  const { g } = await cenario();
  const d = HOJE - 7;
  await admin.por(`diario/bia/${d}`, Date.now() - 7 * 86400000);
  await recusa(por("bia", `placar/${g}/${SEMANA}/bia/${d}`, { f: 1, t: 1 }));
  await passa(por("bia", `placar/${g}/${SEMANA - 1}/bia/${d}`, { f: 1, t: 1 }));
  // Domingo e segunda, no limite do horário de Brasília.
  const seg = (SEMANA * 7 - 3) * 86400000 + 10800000;
  await admin.por(`diario/bia/${SEMANA * 7 - 4}`, seg - 1); await admin.por(`diario/ana/${SEMANA * 7 - 3}`, seg);
  if (SEMANA * 7 - 4 !== d) await passa(por("bia", `placar/${g}/${SEMANA - 1}/bia/${SEMANA * 7 - 4}`, { f: 1, t: 1 }), "domingo");
  await passa(por("ana", `placar/${g}/${SEMANA}/ana/${SEMANA * 7 - 3}`, { f: 1, t: 1 }), "segunda");
});
test("times: só lê quem já gravou o seu, junto com o placar", async () => {
  const { g, convite } = await cenario();
  await comecar("ana"); await comecar("bia"); await comecar("caio"); await passa(juntos("ana", jogar("ana", g)));
  const c = `times/${g}/${HOJE}/bia`;
  for (const x of [`times/${g}/${HOJE}`, `times/${g}/${HOJE}/ana`, `times/${g}`]) await recusa(ler("bia", x), x);
  await recusa(por("bia", c, T1), "espiar sem gravar placar");
  for (const v of [5, "oi", { a: T1 }, `WzEs${"A".repeat(2396)}`, `${T1}<`]) await recusa(juntos("bia", { ...jogar("bia", g), [c]: v }), JSON.stringify(v).slice(0, 20));
  await recusa(juntos("bia", { ...jogar("bia", g), [`times/${g}/${HOJE}/ana`]: T2 }), "trocar o time da Ana");
  await recusa(juntos("caio", jogar("caio", g)), "quem está fora");
  await passa(juntos("bia", jogar("bia", g)));
  assert.equal((await passa(ler("bia", `times/${g}/${HOJE}`))).ana, T1);
  await recusa(ler("bia", `times/${g}`), "todos os dias"); await recusa(ler("bia", `times/${g}/${HOJE - 1}`), "outro dia");
  await recusa(por("bia", c, T2)); await recusa(apagar("bia", c));
  await passa(juntos("caio", entrar("caio", g, convite)));
  await recusa(ler("caio", `times/${g}/${HOJE}`), "entrou e ainda não jogou");
});
test("ranking geral: entra sem convite; bloqueado não grava", async () => {
  await cenario();
  await passa(juntos("bia", entrar("bia", "geral"))); await passa(juntos("caio", entrar("caio", "geral")));
  await recusa(juntos("ana", entrar("ana", "geral", novoId())), "convite no geral");
  await recusa(juntos("ana", sair("bia", "geral")), "remover alguém do geral");
  await comecar("bia"); await comecar("caio");
  await passa(juntos("bia", jogar("bia", "geral")));
  await admin.por("bloqueados/caio", true); await admin.por("bloqueados/ana", true);
  await recusa(juntos("caio", jogar("caio", "geral"))); await recusa(por("caio", `placar/geral/${SEMANA}/caio/${HOJE}`, { f: 1, t: 1 }));
  await recusa(juntos("ana", entrar("ana", "geral")), "bloqueado entra"); await recusa(por("caio", "membros/geral/caio/nome", "Xingo"), "bloqueado troca de nome");
  await passa(juntos("caio", sair("caio", "geral")), "bloqueado ainda pode sair");
  await recusa(ler("caio", "membros/geral")); assert.ok(await passa(ler("bia", "membros/geral")));
});

// ---------- Pesquisa ----------
const lance = (x = {}) => ({ s: "fla09", n: "Adriano", ms: 5000, ok: true, v: 1, ...x });
test("pesquisa: só com aceite, só no próprio código, e dá para retirar tudo", async () => {
  await cenario();
  const pid = novoId(), id = novoId(), pBia = novoId();
  await recusa(por("ana", `pesquisa/${pid}/${id}`, lance()), "sem aceite");
  const aceite = { v: 1, em: AGORA, pid };
  for (const [nome, x] of Object.entries({ "sem pid": { v: 1, em: AGORA }, "pid curto": { ...aceite, pid: "a" }, "data falsa": { ...aceite, em: 5 }, "versão texto": { ...aceite, v: "1" }, "versão 0": { ...aceite, v: 0 }, "versão enorme": { ...aceite, v: 1001 }, "versão quebrada": { ...aceite, v: 1.5 }, "a mais": { ...aceite, x: 1 }, "solto": true })) await recusa(por("ana", "pesquisa_aceite/ana", x), nome);
  await recusa(por("bia", "pesquisa_aceite/ana", aceite), "aceitar pela Ana");
  await passa(por("ana", "pesquisa_aceite/ana", aceite)); await passa(por("bia", "pesquisa_aceite/bia", { ...aceite, pid: pBia }));
  await passa(por("ana", `pesquisa/${pid}/${id}`, lance())); await passa(por("ana", `pesquisa/${pid}/${novoId()}`, lance({ n: "?", ok: false, ms: 0 })));
  for (const x of [{ s: "x" }, { s: 5 }, { n: "" }, { n: "x".repeat(41) }, { n: "<b>" }, { n: 5 }, { ms: -1 }, { ms: 60001 }, { ms: 1.5 }, { ms: "5" }, { ok: "sim" }, { ok: 1 }, { v: 2 }, { v: null }, { uid: "ana" }, { ok: null }]) await recusa(por("ana", `pesquisa/${pid}/${novoId()}`, lance(x)), JSON.stringify(x).slice(0, 30));
  for (const x of INVERTIDOS) await recusa(por("ana", `pesquisa/${pid}/${novoId()}`, lance({ n: `a${x}b` })), "invertido");
  await recusa(por("ana", `pesquisa/${pid}/abc`, lance())); await recusa(por("ana", `pesquisa/${pid}/${id}`, lance({ ms: 1 })), "trocar um lance"); await recusa(por("ana", `pesquisa/${pid}`, { [novoId()]: lance() }), "pelo pai");
  for (const uid of ["bia", "caio", null]) {
    for (const c of [`pesquisa/${pid}`, `pesquisa/${pid}/${id}`, "pesquisa_aceite/ana"]) { await recusa(ler(uid, c), c); await recusa(apagar(uid, c), c); }
    await recusa(por(uid, `pesquisa/${pid}/${novoId()}`, lance()), "gravar no código da Ana");
  }
  assert.ok(await passa(ler("ana", `pesquisa/${pid}`)));
  await recusa(por("ana", "pesquisa_aceite/ana/pid", novoId()), "trocar de código e deixar lances órfãos");
  await recusa(apagar("ana", "pesquisa_aceite/ana"), "retirar o aceite e deixar os lances");
  await recusa(apagar("ana", "pesquisa_aceite/ana/pid")); await recusa(por("ana", "pesquisa_aceite/ana/em", 1), "mudar a data do aceite");
  await recusa(juntos("ana", { "pesquisa_aceite/ana": null, [`pesquisa/${pid}/${novoId()}`]: lance() }));
  // Versão nova pede aceite novo; o lance acompanha a versão.
  await recusa(por("ana", "pesquisa_aceite/ana/v", 2)); await passa(por("ana", "pesquisa_aceite/ana", { v: 2, em: AGORA, pid }));
  await recusa(por("ana", "pesquisa_aceite/ana", { v: 1, em: AGORA, pid }), "voltar de versão");
  await recusa(por("ana", `pesquisa/${pid}/${novoId()}`, lance())); await passa(por("ana", `pesquisa/${pid}/${novoId()}`, lance({ v: 2 })));
  await passa(juntos("ana", { "pesquisa_aceite/ana": null, [`pesquisa/${pid}`]: null }));
  assert.equal(await admin.ler(`pesquisa/${pid}`), null);
  await recusa(por("ana", `pesquisa/${pid}/${novoId()}`, lance({ v: 2 })), "depois de retirar");
});

// ---------- Apagar a conta ----------
test("Bia apaga tudo o que é dela, de uma vez, sem tocar no que é da Ana", async () => {
  const { g, convite } = await cenario();
  const pid = novoId(), k = `${novoId()}_${novoId()}`;
  await passa(juntos("bia", entrar("bia", "geral")));
  for (const u of ["ana", "bia"]) { await comecar(u); await passa(juntos(u, jogar(u, g))); }
  await passa(juntos("bia", { ...jogar("bia", "geral"), [`historico/bia/${k}`]: "{}", "votos/bia/fla09/ze": 74, "pesquisa_aceite/bia": { v: 1, em: AGORA, pid } }));
  await passa(por("bia", `pesquisa/${pid}/${novoId()}`, lance()));
  await passa(juntos("bia", sair("bia", "geral")));
  const tudo = { "usuarios/bia": null, "historico/bia": null, "votos/bia": null, "diario/bia": null, "pesquisa_aceite/bia": null, [`pesquisa/${pid}`]: null, [`membros/${g}/bia`]: null,
    ...Object.fromEntries([g, "geral"].flatMap((x) => [[`meus_grupos/bia/${x}`, null], [`placar/${x}/${SEMANA}/bia`, null], [`times/${x}/${HOJE}/bia`, null]])) };
  // Nada que a regra consegue ver pode ficar para trás.
  for (const f of ["historico/bia", "votos/bia", "diario/bia", "pesquisa_aceite/bia", `pesquisa/${pid}`, `meus_grupos/bia/${g}`, "meus_grupos/bia/geral", `membros/${g}/bia`]) await recusa(juntos("bia", Object.fromEntries(Object.entries(tudo).filter(([x]) => x !== f))), `sobrou ${f}`);
  await recusa(apagar("bia", "usuarios/bia"));
  await recusa(juntos("caio", tudo)); await recusa(juntos("ana", tudo));
  await recusa(juntos("bia", { ...tudo, [`placar/${g}/${SEMANA}/ana`]: null }), "levar a Ana junto"); await recusa(juntos("bia", { ...tudo, [`times/${g}/${HOJE}/ana`]: null }));
  await passa(juntos("bia", tudo));
  assert.doesNotMatch(JSON.stringify(await admin.ler("")), new RegExp(`"bia"|${pid}`));
  assert.equal((await admin.ler(`placar/${g}/${SEMANA}/ana/${HOJE}`)).f, 400);
  // Sobra de conta apagada não vira terra de ninguém.
  await admin.por(`placar/${g}/${SEMANA}/bia/${HOJE}`, { f: 1, t: 1 }); await admin.por(`times/${g}/${HOJE}/bia`, T1);
  for (const uid of ["ana", "caio", null]) { await recusa(apagar(uid, `placar/${g}/${SEMANA}/bia`)); await recusa(apagar(uid, `times/${g}/${HOJE}/bia`)); await recusa(por(uid, "usuarios/bia", pessoa("Bia"))); }
  // Repetir depois de uma falha não pode dar erro. Outra aba, com o token ainda válido, não recria nada.
  await passa(juntos("bia", Object.fromEntries(Object.entries(tudo).filter(([x]) => !x.startsWith("pesquisa/")))));
  await recusa(por("bia", `historico/bia/${k}`, "{}")); await recusa(por("bia", `diario/bia/${HOJE}`, AGORA)); await recusa(juntos("bia", entrar("bia", g, convite)));
});
test("dona só apaga a conta depois de passar ou apagar o grupo", async () => {
  const { g, convite } = await cenario();
  const conta = { "usuarios/ana": null, [`membros/${g}/ana`]: null, [`meus_grupos/ana/${g}`]: null };
  await recusa(juntos("ana", conta));
  await passa(juntos("ana", { ...conta, ...sair("bia", g), [`grupos/${g}`]: null, [`convites/${convite}`]: null }));
  assert.doesNotMatch(JSON.stringify(await admin.ler("")), /"ana"/);
});
test("pedidos quebrados não entram", async () => {
  await cenario();
  await naoEntra(juntos("ana", { "usuarios/ana": null, "usuarios/ana/nome": "x" }));
  await naoEntra(juntos("ana", { "usuarios/ana/../bia/nome": "x" }));
  await naoEntra(juntos("ana", { "/": null }));
  assert.equal((await admin.ler("usuarios/bia")).nome, "bia");
});
