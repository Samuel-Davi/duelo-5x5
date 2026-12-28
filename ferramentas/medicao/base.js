// As contas do relatório de visitas. Recebe o nó `medida` exportado do banco (veja medida.js). Sem tela aqui.
(function (raiz) {
  "use strict";
  const Medida = raiz.Medida || (typeof require === "function" ? require("../../medida.js") : null);
  const { ORIGENS, PARTIDAS } = Medida;
  // Com menos chegadas do que isso, uma pessoa a mais muda tudo: não mostra porcentagem.
  const MINIMO = 50;
  const PASSOS = [["comecou", 0], ["terminou", 0], ["d1", 1], ["d7", 7], ["d30", 30]];
  const n = (x) => (Number.isInteger(x) && x > 0 ? x : 0);
  const soma = (l) => l.reduce((a, b) => a + b, 0);

  function ler(texto) {
    let d = null;
    try { d = JSON.parse(texto); } catch { /* cai no erro abaixo */ }
    if (d && typeof d === "object" && d.medida) d = d.medida;
    if (!d || typeof d !== "object" || !Object.keys(d).some((k) => /^\d{5}$/.test(k))) throw new Error("Este arquivo não é o nó “medida” do banco.");
    return d;
  }

  // `hoje`: o dia em que o arquivo foi exportado. Ele ainda não tinha acabado, então fica fora.
  // `periodo`: só quem chegou nos últimos tantos dias. Sem ele, todos.
  function resumo(dados, hoje, periodo = Infinity) {
    const ultimo = hoje - 1, no = (d) => dados[d] || {};
    const volta = (d, o, k) => n(((no(d).volta || {})[o] || {})[k]), passo = (d, o, p) => n(((no(d).primeira || {})[o] || {})[p]);
    const partidas = (d, t) => n((no(d).partidas || {})[t]);
    const todos = Object.keys(dados).filter((k) => /^\d{5}$/.test(k)).map(Number).filter((d) => d <= ultimo).sort((a, b) => a - b);
    const dias = todos.filter((d) => d > ultimo - periodo);

    const chegaram = Object.fromEntries(ORIGENS.map((o) => [o, soma(dias.map((d) => volta(d, o, 0)))]));
    chegaram.todas = soma(Object.values(chegaram));
    function valor(id, k, origens) {
      // Só entra na conta quem já teve o dia inteiro para voltar.
      const prontos = dias.filter((d) => d + k <= ultimo), em = (f) => soma(prontos.flatMap((d) => origens.map((o) => f(d, o))));
      const total = em((d, o) => volta(d, o, 0)), parte = em((d, o) => (k ? volta(d + k, o, k) : passo(d, o, id)));
      const motivo = !soma(origens.map((o) => chegaram[o])) ? "ninguem" : !total ? "cedo" : total < MINIMO ? "poucos" : null;
      if (motivo) return { parte, total, motivo };
      const taxa = parte / total;
      return { parte, total, taxa, margem: taxa > 0 && taxa < 1 ? 1.96 * Math.sqrt((taxa * (1 - taxa)) / total) : null };
    }
    const linhas = PASSOS.map(([id, k]) => ({ id, valores: { todas: valor(id, k, ORIGENS), ...Object.fromEntries(ORIGENS.map((o) => [o, valor(id, k, [o])])) } }));

    const porDia = dias.map((d) => ({ dia: d, chegaram: soma(ORIGENS.map((o) => volta(d, o, 0))), ativos: n(no(d).ativos), partidas: soma(PARTIDAS.map((t) => partidas(d, t))) }));
    return { ultimo, chegaram, linhas, partidas: PARTIDAS.map((id) => ({ id, n: soma(dias.map((d) => partidas(d, id))) })).sort((a, b) => b.n - a.n), dias: porDia.slice().reverse(), avisos: avisos() };

    // Qualquer pessoa pode somar 1 por fora do jogo. Isto mostra onde os números não fecham.
    function avisos() {
      const lista = [];
      // Folga: uma chegada que se perdeu na rede não é repetida, mas a volta dela conta.
      const demais = (x, c) => x > c + Math.max(5, c * 0.1);
      for (const d of dias) for (const o of ORIGENS) {
        const c = volta(d, o, 0);
        if (["comecou", "terminou"].some((p) => demais(passo(d, o, p), c))) lista.push(`${data(d)}: mais primeiras partidas do que chegadas.`);
        for (let k = 1; k <= Medida.ULTIMO && d + k <= ultimo; k++) if (demais(volta(d + k, o, k), c)) { lista.push(`${data(d)}: mais voltas do que chegadas.`); break; }
      }
      porDia.forEach((x, i) => {
        for (const [campo, nome] of [["chegaram", "chegadas"], ["partidas", "partidas"]]) {
          const antes = porDia.slice(Math.max(0, i - 7), i).map((y) => y[campo]).sort((a, b) => a - b);
          if (antes.length >= 3 && x[campo] >= 100 && x[campo] > 5 * Math.max(1, antes[antes.length >> 1])) lista.push(`${data(x.dia)}: salto nas ${nome} (${x[campo]}).`);
        }
      });
      return [...new Set(lista)];
    }
  }

  const data = (dia) => new Date(dia * 86400000).toISOString().slice(0, 10).split("-").reverse().join("/");

  const api = { ler, resumo, data, MINIMO };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Base = api;
})(typeof window !== "undefined" ? window : globalThis);
