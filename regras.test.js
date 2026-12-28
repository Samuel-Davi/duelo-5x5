const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("./regras.js");
const { SORTEIOS, HOMONIMOS, APELIDOS } = require("./dados.js");
const { CLUBES } = require("./clubes.js");

const acaso = (n) => () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
const item = (v, s, n) => ({ v, s, n });

test("base: 42 sorteios, com opções para todas as vagas e notas na escala", () => {
  assert.equal(R.sorteios.size, 42);
  for (const s of R.sorteios.values()) {
    for (const v of ["GOL", "DEF", "MEI", "ATA"]) {
      assert.ok([...s.jogadores.values()].filter((j) => j.vagas.includes(v)).length >= 2, `${s.id} ${v}`);
    }
    for (const j of s.jogadores.values()) assert.ok(j.nota >= 60 && j.nota <= 99 && [0, 4, 8].includes(j.bonus), j.nome);
  }
});

test("base: homônimos apontam para sorteios que têm aquele nome", () => {
  const escritos = Object.fromEntries([...SORTEIOS, ...CLUBES].map((s) => [s.id, Object.values(s.jogadores).flatMap((l) => l.split(", ")).map((t) => t.replace(/ \d\d(\+\d)?(\/[A-Z]{3})*$/, ""))]));
  for (const [nome, grupos] of Object.entries(HOMONIMOS)) {
    for (const id of grupos.flat()) assert.ok(escritos[id].some((n) => R.normalizar(n) === R.normalizar(nome)), `${nome} ${id}`);
  }
});

test("base: todo apelido leva a um jogador que existe", () => {
  for (const [a, nome] of Object.entries(APELIDOS)) assert.ok(R.NOMES.includes(nome), `${a} -> ${nome}`);
});

test("busca: acento, apelido, nome completo e erro de digitação", () => {
  const primeiro = (q) => R.buscar(q)[0];
  assert.equal(primeiro("vidic"), "Vidić");
  assert.equal(primeiro("etoo"), "Eto'o");
  assert.equal(primeiro("cr7"), "Cristiano Ronaldo");
  assert.equal(primeiro("andres iniesta"), "Iniesta");
  assert.equal(primeiro("lewandovski"), "Lewandowski");
  assert.equal(primeiro("ronaldinho"), "Ronaldinho Gaúcho");
  assert.equal(primeiro("jo"), "Jô");
  assert.equal(primeiro("dani alves"), "Daniel Alves");
  assert.equal(primeiro("robert lewandowski"), "Lewandowski");
  assert.ok(R.buscar("arrasca").includes("Arrascaeta"));
  assert.deepEqual(R.buscar("a"), []);
  assert.deepEqual(R.buscar("zzzzzz"), []);
});

test("busca: todo jogador da base é encontrado pelo próprio nome", () => {
  for (const nome of R.NOMES) assert.equal(R.buscar(nome)[0], nome, nome);
});
test("busca: Luis e Luiz dão no mesmo, e quem tem todas as palavras vem primeiro", () => {
  for (const tipo of ["epoca", "clube", "letra"]) for (const q of ["luiz h", "luis h", "Luís H", "luis henrique", "henrique luis"]) assert.equal(R.buscar(q, 5, tipo)[0], "Luiz Henrique", `${tipo} ${q}`);
  assert.equal(R.buscar("luiz fabiano")[0], "Luis Fabiano");
  assert.ok(R.buscar("luis").every((n) => /^Lu[ií]s /.test(n)));
  // Entre os nomes com todas as palavras, nenhum fica atrás de quem só tem uma parte delas.
  const tem = R.buscar("paulo h", 40).map((n) => R.normalizar(n).split(" ")).map((p) => p.includes("paulo") && p.some((x) => x[0] === "h"));
  assert.deepEqual(tem, tem.slice().sort((a, b) => b - a));
  // Uma letra solta não abre a lista.
  assert.deepEqual(R.buscar("a b"), []);
  // Só a busca muda: a chave da pessoa, que vai para o banco, continua com a grafia do nome.
  assert.equal(R.chavePessoa("Luis Fabiano", R.sorteios.keys().next().value).split("__")[0], "luis_fabiano");
});

test("resposta: certa, clube errado, vaga ocupada, repetido e duas vagas", () => {
  assert.deepEqual(R.avaliar([], "san10", "Neymar").vagas.slice().sort(), ["ATA", "MEI"]);
  assert.equal(R.avaliar([], "san10", "Hulk").erro, "clube");
  assert.equal(R.avaliar([item("ATA", "pal15", "Dudu")], "san10", "Robinho").erro, "vaga");
  assert.equal(R.avaliar([item("ATA", "bay10", "Müller")], "bay19", "Müller").erro, "repetido");
  assert.deepEqual(R.avaliar([], "bay19", "Müller").vagas.slice().sort(), ["ATA", "MEI"]);
  assert.ok(R.avaliar([item("MEI", "san10", "Ganso")], "san10", "Elano").vagas);
});

test("resposta: aceita outro acento e nome curto sem ambiguidade", () => {
  assert.equal(R.avaliar([], "pal20", "Jailson").jogador.nome, "Jaílson");
  assert.equal(R.avaliar([], "psg17", "Rafinha").jogador.nome, "Rafinha Alcântara");
  assert.equal(R.avaliar([], "rma14", "Ronaldo").jogador.nome, "Cristiano Ronaldo");
  assert.equal(R.avaliar([], "mil03", "Paolo").erro, "clube");
});

test("homônimos podem jogar juntos; a mesma pessoa, não", () => {
  assert.ok(R.avaliar([item("MEI", "cor09", "Danilo")], "pal20", "Danilo").vagas);
  assert.equal(R.avaliar([item("MEI", "cor09", "Danilo")], "sao05", "Danilo").erro, "repetido");
});

test("sorteio: cinco e uma troca, sem repetir clube, evitando os recentes", () => {
  for (const p of ["BR", "EU"]) {
    for (let i = 1; i <= 300; i++) {
      const { ids, reserva } = R.sortear(p, acaso(i));
      const clubes = [...ids, reserva].map((id) => R.sorteios.get(id).clube);
      assert.equal(ids.length, 5);
      assert.equal(new Set(clubes).size, 6);
    }
  }
  const antes = R.sortear("BR", acaso(1));
  const vistos = [...antes.ids, antes.reserva];
  const depois = R.sortear("BR", acaso(2), vistos);
  assert.ok([...depois.ids, depois.reserva].filter((id) => vistos.includes(id)).length <= 1);
});

test("computador: time sempre válido e mais forte nos níveis altos", () => {
  const media = {};
  for (const nivel of ["facil", "normal", "dificil"]) {
    let soma = 0;
    for (let i = 1; i <= 600; i++) {
      const rng = acaso(i * 7);
      const { ids } = R.sortear(i % 2 ? "BR" : "EU", rng);
      const c = R.montarComputador(ids, nivel, rng);
      let time = [];
      for (const j of c.time) {
        const r = R.avaliar(time, j.s, j.n);
        assert.ok(r.vagas?.includes(j.v), JSON.stringify([j, r]));
        time = [...time, j];
        soma += R.ficha(j).forca;
      }
      assert.ok(c.tempo <= 5 * R.TEMPO);
    }
    media[nivel] = soma / 600;
  }
  console.log("força média do computador:", media);
  assert.ok(media.facil < media.normal && media.normal < media.dificil);
});

test("duelos: meias em ordem de força e vaga vazia perde", () => {
  const a = { tempo: 1, time: [item("MEI", "gre12", "Riveros"), item("MEI", "san10", "Ganso")] };
  const b = { tempo: 1, time: [item("MEI", "fla09", "Ronaldinho Gaúcho"), item("GOL", "pal15", "Vagner")] };
  const r = R.comparar(a, b);
  assert.equal(r.duelos[2].a.n, "Ganso");
  assert.equal(r.duelos[3].vence, "a");
  assert.equal(r.duelos[0].vence, "b");
  assert.equal(r.duelos[1].vence, null);
  assert.deepEqual(r.placar, { a: 1, b: 2 });
  assert.equal(r.vencedor, "b");
});

test("desempate: soma, depois tempo, depois empate", () => {
  const time = [item("ATA", "san10", "Neymar")];
  assert.equal(R.comparar({ time, tempo: 5 }, { time, tempo: 9 }).vencedor, "a");
  assert.equal(R.comparar({ time, tempo: 5 }, { time, tempo: 5 }).motivo, "empate");
  const s = R.comparar({ time: [item("ATA", "san10", "Neymar")], tempo: 9 }, { time: [item("GOL", "san10", "Vladimir")], tempo: 1 });
  assert.equal(s.motivo, "soma");
  assert.equal(s.vencedor, "a");
});

test("link: ida e volta com acento e nome fora da base", () => {
  const { ids, reserva } = R.sortear("EU", acaso(3));
  const a = { nome: "João 🎉", tempo: 42000, time: [{ v: "GOL", s: ids[0], n: "Fulano", x: 1 }] };
  const d = R.decodificar(R.codificar({ ids, reserva, a }));
  assert.deepEqual(d.a, a);
  assert.equal(d.b, null);
  const b = { nome: "Bia", tempo: 1000, time: [] };
  assert.deepEqual(R.decodificar(R.codificar({ ids, reserva, a, b })).b, b);
});

test("link: recusa conteúdo adulterado", () => {
  const { ids, reserva } = R.sortear("BR", acaso(3));
  const base = (time, nome = "Ana") => R.codificar({ ids, reserva, a: { nome, tempo: 1, time } });
  assert.equal(R.decodificar("lixo!!"), null);
  assert.equal(R.decodificar(""), null);
  assert.equal(R.decodificar(base([item("GOL", ids[0], "A"), item("GOL", ids[1], "B")])), null);
  assert.equal(R.decodificar(base([item("GOL", "nao-existe", "A")])), null);
  const atacante = [...R.sorteios.get(ids[0]).jogadores.values()].find((j) => j.vagas.join() === "ATA").nome;
  assert.equal(R.decodificar(base([item("GOL", ids[0], atacante)])), null);
  assert.equal(R.decodificar(base([], "x".repeat(99))).a.nome.length, 24);
});

test("posições: Neymar joga no ataque e no meio", () => {
  for (const id of ["psg17", "san10"]) assert.deepEqual(R.sorteios.get(id).jogadores.get("Neymar").vagas.slice().sort(), ["ATA", "MEI"], id);
});

test("posições: todo jogador mantém as vagas que tinha, para nenhum link antigo quebrar", () => {
  const antes = require("./ferramentas/notas/vagas-antes.json");
  for (const [chave, vagas] of Object.entries(antes)) {
    const [id, nome] = chave.split("|");
    const agora = R.sorteios.get(id).jogadores.get(nome)?.vagas;
    assert.ok(vagas.every((v) => agora?.includes(v)), chave);
    assert.equal(agora[0], vagas[0], chave);
  }
});

test("posições: goleiro não tem segunda vaga e ninguém repete vaga", () => {
  for (const s of R.sorteios.values()) {
    for (const j of s.jogadores.values()) {
      assert.equal(new Set(j.vagas).size, j.vagas.length, `${s.id} ${j.nome}`);
      if (j.vagas.includes("GOL")) assert.deepEqual(j.vagas, ["GOL"], `${s.id} ${j.nome}`);
    }
  }
});

test("corpo: todo jogador tem altura e ano plausíveis, e quase nenhum fica sem o dado", () => {
  const { CORPO } = require("./corpo.js");
  let total = 0, faltam = 0;
  assert.deepEqual(Object.keys(CORPO).sort(), [...R.sorteios.keys(), ...R.clubes.keys()].sort());
  for (const s of R.sorteios.values()) {
    assert.equal(CORPO[s.id].split(", ").length, s.jogadores.size, s.id);
    for (const j of s.jogadores.values()) {
      total++;
      if (j.altura === null || j.idade === null) faltam++;
      assert.ok(j.altura === null || (j.altura >= 155 && j.altura <= 205), `${s.id} ${j.nome} ${j.altura}`);
      assert.ok(j.idade === null || (j.idade >= 16 && j.idade <= 45), `${s.id} ${j.nome} ${j.idade}`);
    }
  }
  assert.ok(faltam / total < 0.02, `${faltam} de ${total}`);
});

test("disputas: o mais alto, o mais baixo e o mais velho vencem, sem bônus", () => {
  const alto = { tempo: 1, time: [item("DEF", "bay10", "Van Buyten")] }, baixo = { tempo: 1, time: [item("DEF", "fla19", "Rafinha")] };
  assert.equal(R.comparar(alto, baixo, "alto").vencedor, "a");
  assert.equal(R.comparar(alto, baixo, "baixo").vencedor, "b");
  assert.equal(R.comparar(alto, baixo, "velho").duelos[1].a.texto, "35 anos");
  assert.deepEqual(R.ficha(alto.time[0], "alto"), { valor: 197, bonus: 0, rotulo: "altura", texto: "1,97\u00a0m", extra: "" });
  assert.equal(R.ficha(item("DEF", "fla19", "Pará"), "alto").bonus, 0);
  assert.equal(R.ficha(item("DEF", "fla19", "Pará")).extra, "inclui +8");
});

test("disputas: vaga vazia perde mesmo no mais baixo, e duelos iguais vão para vagas, média e tempo", () => {
  const um = item("DEF", "bay10", "Van Buyten"), gol = item("GOL", "pal15", "Vagner"), meia = item("MEI", "san10", "Ganso");
  assert.equal(R.comparar({ time: [um], tempo: 9 }, { time: [], tempo: 1 }, "baixo").vencedor, "a");
  // 1 a 1 em duelos, com um duelo empatado: a tem três jogadores, b tem dois.
  const r = R.comparar({ time: [um, meia], tempo: 9 }, { time: [item("DEF", "fla19", "Rafinha"), meia], tempo: 1 }, "baixo");
  assert.equal(r.vencedor, "b");
  const outro = item("MEI", "san10", "Wesley");
  const v = R.comparar({ time: [gol, meia, outro], tempo: 9 }, { time: [um, meia, outro], tempo: 1 }, "alto");
  assert.equal(v.motivo, "soma");
  assert.match(v.somaTexto.a, /^\d{3}(,\d)? cm$/);
  assert.equal(R.comparar({ time: [um], tempo: 5 }, { time: [um], tempo: 9 }, "velho").motivo, "tempo");
  // Um duelo para cada lado e uma vaga vazia a menos.
  const w = R.comparar({ time: [um, gol, { ...meia }], tempo: 9 }, { time: [item("DEF", "fla19", "Rafinha"), { ...meia }, item("ATA", "san10", "Neymar")], tempo: 1 }, "alto");
  assert.equal(w.vencedor, "a");
});

test("disputas: sem o dado vale o médio, e fora da base vale o fraco", () => {
  const semDado = R.ficha(item("DEF", "san02", "Preto"), "alto");
  assert.deepEqual([semDado.valor, semDado.extra], [180, "médio"]);
  const fora = (d) => R.ficha({ ...item("DEF", "san02", "Fulano"), x: 1 }, d);
  assert.deepEqual([fora("alto").valor, fora("baixo").valor, fora("velho").valor, fora("alto").extra], [170, 190, 18, "fora da base"]);
});

test("disputas: o link leva o modo, e o site antigo não o confunde com força", () => {
  const { ids, reserva } = R.sortear("BR", acaso(5)), a = { nome: "Ana", tempo: 1000, time: [] }, b = { nome: "Bia", tempo: 1, time: [] };
  for (const disputa of ["alto", "baixo", "velho"]) {
    const so = R.codificar({ ids, reserva, a, disputa }), dois = R.codificar({ ids, reserva, a, b, disputa });
    assert.ok(so.startsWith("WzEs") && dois.startsWith("WzEs"));
    assert.deepEqual([R.decodificar(so).disputa, R.decodificar(so).b], [disputa, null]);
    assert.deepEqual([R.decodificar(dois).disputa, R.decodificar(dois).b.nome], [disputa, "Bia"]);
    // A posição 4 era a do time de quem respondeu: um texto ali faz a versão antiga recusar.
    assert.equal(typeof JSON.parse(atob(dois.replace(/-/g, "+").replace(/_/g, "/")))[4], "string");
  }
  assert.equal(R.codificar({ ids, reserva, a, disputa: "forca" }), R.codificar({ ids, reserva, a }));
  assert.equal("disputa" in R.decodificar(R.codificar({ ids, reserva, a })), false);
  for (const ruim of ["forca", "", "caro", "__proto__", "constructor"]) assert.equal(R.decodificar(btoa(JSON.stringify([1, ids, reserva, ["Ana", 1, []], ruim]))), null, ruim);
});

test("disputas: o computador joga certo e fica mais forte a cada nível", () => {
  for (const disputa of ["alto", "baixo", "velho"]) {
    const media = {};
    for (const nivel of ["facil", "normal", "dificil"]) {
      let soma = 0, n = 0;
      for (let i = 1; i <= 300; i++) {
        const rng = acaso(i * 11), { ids } = R.sortear(i % 2 ? "BR" : "EU", rng);
        let time = [];
        for (const j of R.montarComputador(ids, nivel, rng, disputa).time) {
          assert.ok(R.avaliar(time, j.s, j.n).vagas?.includes(j.v), JSON.stringify(j));
          time = [...time, j];
          soma += R.ficha(j, disputa).valor * R.DISPUTAS[disputa].melhor; n++;
        }
      }
      media[nivel] = soma / n;
    }
    assert.ok(media.facil < media.normal && media.normal < media.dificil, JSON.stringify([disputa, media]));
  }
});

test("homônimos batem com a pessoa de cada sorteio em ferramentas/corpo/pessoas.json", () => {
  const quem = require("./ferramentas/corpo/pessoas.json"), por = new Map();
  for (const s of R.sorteios.values()) for (const j of s.jogadores.values()) {
    const q = quem[s.id]?.[j.nome], k = R.normalizar(j.nome);
    if (q) por.set(k, [...(por.get(k) || []), { s: s.id, n: j.nome, q }]);
  }
  for (const l of por.values()) for (const a of l) for (const b of l) {
    if (a.s < b.s) assert.equal(R.mesmaPessoa(a.n, a.s, b.n, b.s), a.q === b.q, `${a.n} ${a.s} ${b.s}`);
  }
});

test("letras de fora do alfabeto daqui também são achadas sem acento", () => {
  for (const [id, texto, nome] of [["bvb10", "blaszczykowski", "Błaszczykowski"], ["bvb10", "sahin", "Şahin"], ["juv14", "szczesny", "Szczęsny"], ["che09", "cech", "Čech"]]) {
    assert.equal(R.avaliar([], id, texto).jogador?.nome, nome, texto);
  }
});
