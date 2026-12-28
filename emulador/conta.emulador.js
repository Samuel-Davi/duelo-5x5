// Conta, banco e rede do jogo contra os emuladores, com o SDK e as regras de verdade.
// Só a janela do Google é trocada por uma credencial de teste, que apenas o emulador aceita.
const test = require("node:test");
const assert = require("node:assert/strict");
const firebase = require("firebase/compat/app").default || require("firebase/compat/app");
require("firebase/compat/auth");
const { LOGIN, BANCO, NS, PROJETO, admin } = require("./apoio.js");
const R = require("../regras.js"), Rede = require("../rede.js"), Banco = require("../banco.js"), Conta = require("../conta.js"), Confronto = require("../confronto.js");

const buscar = (u, o) => fetch(`${u}${u.includes("?") ? "&" : "?"}ns=${NS}`, o);
const noGoogle = async (caminho, corpo, metodo = "POST") => (await fetch(`${LOGIN}/${caminho}`, { method: metodo, headers: { authorization: "Bearer owner", "content-type": "application/json" }, body: corpo && JSON.stringify(corpo) })).json();
const cadastros = async () => (await noGoogle(`identitytoolkit.googleapis.com/v1/projects/${PROJETO}/accounts:query`, {})).userInfo || [];
const zerar = async () => { await admin.limpar(); await noGoogle(`emulator/v1/projects/${PROJETO}/accounts`, undefined, "DELETE"); };

const abertos = [];
let n = 0;
function aparelho(pessoa, { local = {}, aceitar = async () => ({ nome: "Ana", v: 1 }) } = {}) {
  const cred = () => firebase.auth.GoogleAuthProvider.credential(JSON.stringify({ sub: pessoa, email: `${pessoa}@exemplo.com`, email_verified: true, name: `${pessoa} Sobrenome` }));
  let app;
  const sdk = {
    apps: [],
    initializeApp(c) { app = firebase.initializeApp(c, `aparelho${n++}`); this.apps.push(app); abertos.push(app); app.auth().useEmulator(LOGIN, { disableWarnings: true }); },
    auth: Object.assign(() => {
      const a = app.auth();
      a.signInWithPopup = async () => { const r = await a.signInWithCredential(cred()); r.user.reauthenticateWithPopup = () => r.user.reauthenticateWithCredential(cred()); return r; };
      return a;
    }, { GoogleAuthProvider: firebase.auth.GoogleAuthProvider }),
  };
  const guardar = (k, v) => { if (v === null) delete local[k]; else local[k] = JSON.parse(JSON.stringify(v)); }, ler = (k, p) => local[k] ?? p;
  let conta;
  const banco = Banco.criar({ url: BANCO, buscar, token: (r) => conta.token(r) });
  conta = Conta.criar({ config: { apiKey: "demo", authDomain: "demo-duelo.firebaseapp.com", projectId: PROJETO }, carregar: async () => sdk, banco, guardar, ler, aceitar, janela: { navigator: { userAgent: "Chrome Safari/537.36" }, location: { protocol: "http:" } } });
  return { conta, banco, local, rede: Rede.criar({ banco: BANCO, guardar, ler, buscar }), auth: () => app.auth() };
}
test.after(() => Promise.all(abertos.map((a) => a.delete())));

test("entrar, voltar em outro celular e sair", async () => {
  await zerar();
  const eu = Rede.novoId(), a = aparelho("ana", { local: { eu } });
  const r = await a.conta.entrar();
  assert.equal(r.jogador, eu);
  const guardado = await admin.ler("usuarios");
  assert.deepEqual(Object.keys(guardado), [r.uid]);
  assert.ok(Math.abs(guardado[r.uid].termos.em - Date.now()) < 5000);
  assert.doesNotMatch(JSON.stringify([await admin.ler(""), a.local]), /exemplo|Sobrenome/);
  const b = aparelho("ana", { aceitar: () => assert.fail("já aceitou") });
  assert.deepEqual(await b.conta.entrar(), r);
  assert.equal(b.local.eu, eu);
  assert.equal((await a.banco.ler(`usuarios/${r.uid}`)).valor.nome, "Ana");
  assert.ok(await a.conta.token(true));
  await a.conta.sair();
  assert.equal(await a.conta.token(), null);
  assert.deepEqual(await a.banco.ler(`usuarios/${r.uid}`), { ok: false, tentarDepois: false });
});
test("trocar o nome vale no banco e aparece no outro celular", async () => {
  await zerar();
  const a = aparelho("ana"), { uid } = await a.conta.entrar();
  assert.equal(await a.conta.renomear("  Aninha <b> "), true);
  assert.equal(await a.conta.renomear("   "), false);
  assert.deepEqual([(await admin.ler(`usuarios/${uid}`)).nome, a.local.nome, a.conta.atual().nome], ["Aninha b", "Aninha b", "Aninha b"]);
  assert.equal((await aparelho("ana").conta.entrar()).nome, "Aninha b");
});
test("novo aceite dos termos vale no banco, e não dá para voltar a versão", async () => {
  await zerar();
  const a = aparelho("ana"), { uid } = await a.conta.entrar();
  assert.equal(await a.conta.aceitarTermos(2), true);
  assert.deepEqual([(await admin.ler(`usuarios/${uid}`)).termos.v, a.conta.atual().termos], [2, 2]);
  assert.equal(await a.conta.aceitarTermos(1), false);
  assert.equal(a.conta.atual().termos, 2);
});
test("cancelar o aceite não deixa nada, nem no banco nem no cadastro", async () => {
  await zerar();
  assert.equal(await aparelho("ana", { aceitar: async () => null }).conta.entrar(), null);
  assert.equal(await admin.ler(""), null);
  assert.deepEqual(await cadastros(), []);
});
test("todo nome que o jogo aceita também passa nas regras", async () => {
  await zerar();
  const nomes = ["José d'Ávila", "😀".repeat(20), `${"a".repeat(23)}😀`, "Zé\u00a0Łuk", "x\u202ey", "\u200bAna", "李小龍", "محمد", "a\u0085b", "-", "'", "ß?!#$%*+,:|~^@"];
  for (let i = 0; i < 40; i++) nomes.push(String.fromCodePoint(...Array.from({ length: 30 }, () => 32 + Math.floor(Math.random() ** 3 * 0xd700))));
  const a = aparelho("ana"), { uid } = await a.conta.entrar();
  for (const x of nomes) {
    const nome = R.limparNome(x);
    if (nome) assert.deepEqual(await a.banco.gravar({ [`usuarios/${uid}/nome`]: nome }), { ok: true }, JSON.stringify(nome));
  }
});
test("duelo sem conta funciona no banco novo", async () => {
  await admin.limpar();
  const { rede } = aparelho("ninguem"), d = Rede.novoId(), r = Rede.novoId();
  assert.equal(await rede.enviar(d, r, "b", "WzEsAbc"), true);
  assert.equal(await rede.enviar(d, r, "va", `${Rede.novoId()}.WzEsAbc`), true);
  assert.equal((await rede.respostas(d))[r].b, "WzEsAbc");
  assert.equal(await rede.enviar(d, r, "b", "WzEsOutro"), false);
});
test("celular novo com histórico local: os dois se juntam e o banco fica com tudo", async () => {
  await zerar();
  const duelo = (t) => ({ duelo: Rede.novoId(), resposta: Rede.novoId(), papel: "a", rival: Rede.novoId(), nome: "Zé \u{1F600} d'Ávila", t, v: "a", p: [3, 2], d: "aaabb" });
  // É assim que jogo.js deve sincronizar.
  const sincronizar = async (x) => {
    const { uid } = x.conta.atual(), r = await x.banco.ler(`historico/${uid}`);
    assert.ok(r.ok);
    const { lista, enviar } = Confronto.juntar(x.local.historico || [], r.valor);
    x.local.historico = lista;
    assert.deepEqual(await x.banco.gravar(Object.fromEntries(Object.entries(enviar).map(([c, v]) => [`historico/${uid}/${c}`, v]))), { ok: true });
    return Object.keys(enviar).length;
  };
  const a = aparelho("ana", { local: { historico: [duelo(1), duelo(3)] } }), b = aparelho("ana", { local: { historico: [duelo(2)] } });
  await a.conta.entrar(); await b.conta.entrar();
  assert.deepEqual([await sincronizar(a), await sincronizar(b), await sincronizar(a), await sincronizar(b)], [2, 1, 0, 0]);
  assert.deepEqual(a.local.historico.map((e) => e.t), [1, 2, 3]);
  assert.deepEqual(a.local.historico, b.local.historico);
});

const AGORA = Banco.AGORA, HOJE = Math.floor((Date.now() - 10800000) / 86400000), semana = (d) => Math.floor((d + 3) / 7);
const criarGrupo = (uid, g, convite) => ({ [`grupos/${g}`]: { nome: "Turma", dono: uid, em: AGORA, convite }, [`convites/${convite}`]: g, ...entrar(uid, g, convite) });
const entrar = (uid, g, convite) => ({ [`membros/${g}/${uid}`]: { nome: "Eu", em: AGORA, ...(convite ? { convite } : {}) }, [`meus_grupos/${uid}/${g}`]: "dentro" });
const jogar = (uid, g) => ({ [`placar/${g}/${semana(HOJE)}/${uid}/${HOJE}`]: { f: 400, t: 5 }, [`times/${g}/${HOJE}/${uid}`]: "WzEsAbc" });
const certo = async (p) => assert.deepEqual(await p, { ok: true });

test("apagar a conta: não sobra nenhum caminho com o uid, o código da pesquisa ou o cadastro", async () => {
  await zerar();
  const a = aparelho("ana"), b = aparelho("bia", { aceitar: async () => ({ nome: "Bia", v: 1 }) });
  const { uid: ana } = await a.conta.entrar(), { uid: bia } = await b.conta.entrar();
  const g = Rede.novoId(), g2 = Rede.novoId(), c = Rede.novoId(), c2 = Rede.novoId(), pid = Rede.novoId();
  await certo(a.banco.gravar(criarGrupo(ana, g, c))); await certo(b.banco.gravar(entrar(bia, g, c)));
  await certo(b.banco.gravar(entrar(bia, "geral"))); await certo(b.banco.gravar(criarGrupo(bia, g2, c2)));
  for (const [x, uid] of [[a, ana], [b, bia]]) { await certo(x.banco.gravar({ [`diario/${uid}/${HOJE}`]: AGORA })); await certo(x.banco.gravar(jogar(uid, g))); }
  await certo(b.banco.gravar({ ...jogar(bia, "geral"), ...jogar(bia, g2), [`historico/${bia}/${Rede.novoId()}_${Rede.novoId()}`]: "{}", [`votos/${bia}/fla09/ze`]: 74, [`pesquisa_aceite/${bia}`]: { v: 1, em: AGORA, pid } }));
  await certo(b.banco.gravar({ [`pesquisa/${pid}/${Rede.novoId()}`]: { s: "fla09", n: "?", ms: 1, ok: false, v: 1 } }));
  // Três anos de desafios e vinte grupos antigos: o pedido fica grande, mas continua um só.
  await admin.por(`diario/${bia}`, Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [HOJE - i, 1])));
  for (let i = 0; i < 18; i++) await admin.por(`meus_grupos/${bia}/${Rede.novoId()}`, "saiu");
  await admin.por(`placar/${g}/${semana(HOJE - 500)}/${bia}/${HOJE - 500}`, { f: 1, t: 1 }); await admin.por(`times/${g}/${HOJE - 500}/${bia}`, "WzEsAbc");

  await assert.rejects(b.conta.apagar(), (e) => { assert.equal(e.motivo, "grupo"); assert.deepEqual(e.grupos, [{ gid: g2, nome: "Turma" }]); return true; });
  assert.ok((await admin.ler(`usuarios/${bia}`)));
  await certo(b.banco.gravar({ [`grupos/${g2}`]: null, [`convites/${c2}`]: null, [`placar/${g2}`]: null, [`times/${g2}`]: null, [`membros/${g2}/${bia}`]: null, [`meus_grupos/${bia}/${g2}`]: "saiu" }));
  // O competitivo: os troféus, uma partida guardada, o ranking e a fila.
  await admin.por(`comp/${bia}`, { eu: { t: 30, n: 1, v: 1, d: 0, e: 0, dia: HOJE, hoje: 1 }, jogo: { n: 1, em: 1, antes: 0, adv: "robo", r: "v" }, p: { 1: { n: 1 } } });
  await admin.por(`compRanking/${bia}`, { nome: "Bia", t: 30 }); await admin.por(`fila/${bia}`, { em: 1, t: 30 });
  const inicio = Date.now();
  assert.equal(await b.conta.apagar(), true);
  assert.ok(Date.now() - inicio < 8000, `${Date.now() - inicio} ms`);
  const resto = JSON.stringify(await admin.ler(""));
  for (const x of [bia, pid]) assert.ok(!resto.includes(x), x);
  assert.ok(resto.includes(ana));
  assert.deepEqual((await cadastros()).map((x) => x.localId), [ana]);
  assert.equal(b.conta.atual(), null);
});
