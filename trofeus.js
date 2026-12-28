// Troféus das partidas ao vivo valendo por um grupo. Sem tela aqui.
// O banco guarda só quem jogou, onde e quando (trofeus/{grupo}/{sala}). O vencedor é refeito em cada aparelho com as
// respostas da sala, e os totais são recontados do começo do mês: ninguém consegue gravar o próprio número.
// Nas maletas, `sala` é "<sala>_m" e a partida fica em malas/{sala} (ver maletas-vivo.js).
(function (raiz) {
  "use strict";
  const no = typeof require === "function" && typeof module !== "undefined";
  const R = raiz.Regras || (no ? require("./regras.js") : null);
  const V = raiz.Vivo || (no ? require("./vivo.js") : null);
  const Dia = raiz.Dia || (no ? require("./dia.js") : null);
  const L = raiz.MaletasVivo || (no ? require("./maletas-vivo.js") : null);

  const VITORIA = 30, DERROTA = -25, AJUSTE = 15, POR_DIA = 3;
  const ARENAS = [["Várzea", 0], ["Estadual", 400], ["Nacional", 800], ["Continental", 1200], ["Mundial", 1600], ["Lenda", 2000]].map(([nome, de]) => ({ nome, de }));
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const BRASILIA = 10800000;

  const arenaDe = (pico) => ARENAS.filter((a) => pico >= a.de).at(-1);
  // Mês de Brasília que contém `ms`, ou `atras` meses antes.
  function temporada(ms, atras = 0) {
    const d = new Date(ms - BRASILIA), y = d.getUTCFullYear(), m = d.getUTCMonth() - atras;
    const inicio = Date.UTC(y, m, 1) + BRASILIA, fim = Date.UTC(y, m + 1, 1) + BRASILIA;
    return { inicio, fim, nome: MESES[new Date(Date.UTC(y, m, 1)).getUTCMonth()] };
  }

  // Vencer quem tem mais troféus rende mais, e perder para quem tem menos custa mais.
  const ajuste = (meus, dele) => Math.max(-AJUSTE, Math.min(AJUSTE, Math.round((dele - meus) / AJUSTE)));

  // partidas: [{ sala, a, b, em, v }], v = "a" | "b" | "-" (empate). Devolve o total de cada um e o que cada partida mudou.
  function calcular(partidas) {
    const pessoas = new Map(), mudou = new Map(), noDia = new Map();
    const de = (uid) => { if (!pessoas.has(uid)) pessoas.set(uid, { trofeus: 0, pico: 0, v: 0, d: 0, e: 0 }); return pessoas.get(uid); };
    for (const p of [...partidas].sort((x, y) => x.em - y.em || (x.sala < y.sala ? -1 : 1))) {
      const dupla = `${Dia.numero(p.em)} ${[p.a, p.b].sort().join(" ")}`, n = (noDia.get(dupla) || 0) + 1;
      noDia.set(dupla, n);
      if (n > POR_DIA) { mudou.set(p.sala, { a: 0, b: 0, vale: false, subiu: {} }); continue; }
      const a = de(p.a), b = de(p.b), antes = { a: a.trofeus, b: b.trofeus }, subiu = {};
      const novo = (eu, dele, lado) => (p.v === "-" ? eu : Math.max(0, eu + (p.v === lado ? VITORIA : DERROTA) + ajuste(eu, dele)));
      const total = { a: novo(antes.a, antes.b, "a"), b: novo(antes.b, antes.a, "b") };
      for (const [x, lado] of [[a, "a"], [b, "b"]]) {
        x.trofeus = total[lado];
        const arena = arenaDe(x.pico);
        x.pico = Math.max(x.pico, x.trofeus);
        if (arenaDe(x.pico) !== arena) subiu[lado] = arenaDe(x.pico).nome;
        x[p.v === "-" ? "e" : p.v === lado ? "v" : "d"]++;
      }
      mudou.set(p.sala, { a: total.a - antes.a, b: total.b - antes.b, vale: true, depois: total, subiu });
    }
    return { pessoas, mudou };
  }
  // Só aparece quem ainda é do grupo. Empate em troféus: mais vitórias.
  function classificar(pessoas, membros) {
    const quem = Dia.nomes(membros), lista = [];
    for (const [uid, x] of pessoas) if (quem.has(uid)) lista.push({ uid, nome: quem.get(uid), ...x, arena: arenaDe(x.pico).nome });
    lista.sort((x, y) => y.trofeus - x.trofeus || y.v - x.v || x.nome.localeCompare(y.nome));
    lista.forEach((x, i) => { const a = lista[i - 1]; x.posicao = a && a.trofeus === x.trofeus && a.v === x.v ? a.posicao : i + 1; });
    return lista;
  }

  // Muda quando uma nota, altura ou idade muda: aí os vencedores guardados no aparelho são conferidos de novo.
  let marca = null;
  function marcaDaBase() {
    if (marca) return marca;
    let x = 0x811c9dc5;
    for (const mapa of [R.sorteios, R.clubes]) for (const [id, s] of mapa) for (const j of s.jogadores.values()) {
      const t = `${id}${j.nome}${j.forca}${j.altura}${j.idade}${j.nasc}${j.vagas}`;
      for (let i = 0; i < t.length; i++) x = Math.imul(x ^ t.charCodeAt(i), 0x01000193);
    }
    return (marca = (x >>> 0).toString(36));
  }

  const TEXTOS = { rede: "Não deu certo agora. Confira a internet e tente de novo.", fora: "Você não faz mais parte deste grupo." };
  const erro = (motivo) => Object.assign(new Error(TEXTOS[motivo]), { motivo });

  // Guardado no aparelho: trofeuV = { marca, v: { sala: vencedor } }, para não baixar a mesma partida duas vezes.
  function criar({ banco, ler, guardar }) {
    // Várias leituras de uma vez: os valores, ou o motivo de não ter dado.
    async function tudo(...caminhos) {
      const r = await Promise.all(caminhos.map((c) => banco.ler(c)));
      return r.every((x) => x.ok) ? { valores: r.map((x) => x.valor) } : { motivo: r.some((x) => !x.ok && x.tentarDepois) ? "rede" : "fora" };
    }

    // Registra a partida que acabou. Tanto faz qual dos dois registra, e repetir não conta de novo.
    async function registrar(gid, sala) {
      const caminho = `trofeus/${gid}/${sala}`, mala = L.daChave(sala), antes = await banco.ler(caminho);
      // O outro jogador já registrou: gravar de novo só daria uma recusa.
      if (antes.ok && antes.valor) return;
      const lido = await tudo(...(mala ? [`malas/${mala}/donos`, `malas/${mala}/jogo/jogadores/b/em`] : [`salas/${sala}`]));
      if (lido.motivo) throw erro(lido.motivo);
      const [donos, em] = mala ? lido.valores : [lido.valores[0].donos, lido.valores[0].vivo.rodadas[0].inicio];
      const r = await banco.gravar({ [caminho]: { a: donos.a, b: donos.b, em } });
      if (r.ok) return;
      if (r.tentarDepois) throw erro("rede");
      const ja = await banco.ler(caminho);
      if (!ja.ok || !ja.valor) throw erro(!ja.ok && ja.tentarDepois ? "rede" : "fora");
    }

    // { v: "a" | "b" | "-" } de uma partida registrada, ou { caiu } sem internet.
    async function julgar(sala) {
      const mala = L.daChave(sala);
      const lido = await tudo(...(mala ? [`malas/${mala}/jogo`, `malas/${mala}/segredos`] : [`salas/${sala}`]));
      if (lido.motivo) return { caiu: lido.motivo === "rede" };
      if (mala) return { v: L.julgar(mala, ...lido.valores) };
      const res = V.julgar(lido.valores[0]);
      return { v: res && (res.vencedor || "-") };
    }

    async function vencedores(salas) {
      const guardado = ler("trofeuV", null), v = guardado && guardado.marca === marcaDaBase() ? { ...guardado.v } : {};
      const faltam = salas.filter((s) => !/^[ab-]$/.test(v[s]));
      let caiu = false;
      // De seis em seis: um celular novo no grupo baixa o mês inteiro uma vez só.
      await Promise.all(Array.from({ length: 6 }, async () => {
        for (let sala; !caiu && (sala = faltam.pop());) {
          const res = await julgar(sala);
          if (res.caiu) caiu = true;
          if (res.v) v[sala] = res.v;
        }
      }));
      guardar("trofeuV", { marca: marcaDaBase(), v: Object.fromEntries(Object.entries(v).slice(-2000)) });
      if (caiu) throw erro("rede");
      return v;
    }

    // Um mês de partidas do grupo, já conferidas e contadas.
    async function abrir(gid, mes) {
      const r = await banco.ler(`trofeus/${gid}`, { orderBy: "em", startAt: mes.inicio, endAt: mes.fim - 1 });
      if (!r.ok) throw erro(r.tentarDepois ? "rede" : "fora");
      const lista = Object.entries(r.valor || {}).map(([sala, p]) => ({ sala, a: p.a, b: p.b, em: p.em }));
      const v = await vencedores(lista.map((p) => p.sala));
      return calcular(lista.filter((p) => v[p.sala]).map((p) => ({ ...p, v: v[p.sala] })));
    }
    return { registrar, abrir };
  }

  const api = { VITORIA, DERROTA, AJUSTE, POR_DIA, ARENAS, arenaDe, temporada, calcular, classificar, marcaDaBase, criar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Trofeus = api;
})(typeof window !== "undefined" ? window : globalThis);
