const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("./regras.js");
const { HOMONIMOS, APELIDOS } = require("./dados.js");

const acaso = (n) => () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
const item = (v, s, n) => ({ v, s, n });

test("base: 30 sorteios, com opções para todas as vagas e notas na escala", () => {
  assert.equal(R.sorteios.size, 30);
  for (const s of R.sorteios.values()) {
    for (const v of ["GOL", "DEF", "MEI", "ATA"]) {
      assert.ok([...s.jogadores.values()].filter((j) => j.vagas.includes(v)).length >= 2, `${s.id} ${v}`);
    }
    for (const j of s.jogadores.values()) assert.ok(j.nota >= 60 && j.nota <= 99 && [0, 4, 8].includes(j.bonus), j.nome);
  }
});

test("base: homônimos apontam para sorteios que têm aquele nome", () => {
  for (const [nome, grupos] of Object.entries(HOMONIMOS)) {
    for (const id of grupos.flat()) assert.ok(R.sorteios.get(id)?.jogadores.has(nome), `${nome} ${id}`);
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
