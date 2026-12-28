// Contagem anônima de visitas: quantos aparelhos chegam, jogam e voltam. Sem tela aqui.
// O banco só recebe "+1" em contadores do dia (medida/{dia} em banco.regras.json): nem nome, nem conta, nem código do aparelho.
// O dia da chegada fica só no aparelho. Quem lê os números é ferramentas/medicao.
(function (raiz) {
  "use strict";
  const Dia = raiz.Dia || (typeof require === "function" ? require("./dia.js") : null);
  const ORIGENS = ["direto", "amigo", "divulgacao"], PARTIDAS = ["pc", "link", "vivo", "robo", "pessoa", "maletas", "dia"], ULTIMO = 30;
  const DIVULGACAO = "#de=fora";
  const UM = { ".sv": { increment: 1 } };
  const origemDe = (hash) => (hash === DIVULGACAO ? "divulgacao" : /^#[gvmndr]=/.test(hash) ? "amigo" : "direto");

  // `banco`: sem login, para o pedido não levar a conta junto. `chaves()`: os nomes de tudo o que o site guardou no aparelho.
  // `conta: false`: nada é enviado (jogo aberto no próprio computador, navegador automático).
  function criar({ banco, ler, guardar, chaves, agora = Date.now, hash = "", conta = true, temRede = () => true }) {
    const origem = origemDe(hash);
    let parada = !conta || !banco.ligado, visto = null;

    // { antigo, chegou, origem, dia: o último já contado, comecou, terminou, desligada }
    function estado() {
      const m = ler("medida", null);
      if (!m || typeof m !== "object" || Array.isArray(m)) return null;
      return Number.isInteger(m.chegou) && ORIGENS.includes(m.origem) ? m : { ...m, chegou: undefined, origem: undefined };
    }
    // Roda antes de o jogo guardar qualquer coisa: se já havia algo, a pessoa jogava antes de a contagem existir.
    if (!estado()) guardar("medida", { antigo: chaves().some((k) => k.startsWith("duelo5x5:") && k !== "duelo5x5:medida") });

    async function somar(dia, contadores, desfazer) {
      const r = await banco.gravar(Object.fromEntries(contadores.map((c) => [`medida/${dia}/${c}`, UM])));
      // Sem resposta, pode ter contado: não repete, porque um a menos é melhor do que dois. Recusado, não contou:
      // o relógio do aparelho está errado, e a próxima vez que o jogo abrir tenta de novo.
      if (r.ok || r.tentarDepois) return;
      parada = true;
      if (desfazer) desfazer();
    }

    // A cada toque na tela. Conta uma vez por dia.
    function visita() {
      const hoje = Dia.numero(agora());
      if (parada || visto === hoje || !temRede()) return;
      const antes = estado();
      if (!antes || antes.desligada) return;
      visto = hoje;
      if (antes.dia === hoje) return;
      const m = { ...antes, dia: hoje };
      if (!m.antigo && m.chegou === undefined) Object.assign(m, { chegou: hoje, origem });
      guardar("medida", m);
      const n = hoje - m.chegou, volta = !m.antigo && n >= 0 && n <= ULTIMO;
      somar(hoje, ["ativos", ...(volta ? [`volta/${m.origem}/${n}`] : [])],
        () => guardar("medida", { ...estado(), dia: antes.dia, chegou: antes.chegou, origem: antes.origem, comecou: antes.comecou, terminou: antes.terminou }));
    }

    // Os passos da primeira partida só valem no dia da chegada, uma vez cada.
    function contar(passos, outros) {
      visita();
      const m = estado(), hoje = Dia.numero(agora());
      if (parada || !temRede() || !m || m.desligada) return;
      const novos = !m.antigo && m.chegou === hoje ? passos.filter((p) => !m[p]) : [];
      if (novos.length) guardar("medida", { ...m, ...Object.fromEntries(novos.map((p) => [p, true])) });
      const tudo = [...outros, ...novos.map((p) => `primeira/${m.origem}/${p}`)];
      if (tudo.length) somar(hoje, tudo);
    }

    return {
      visita,
      comecou: () => contar(["comecou"], []),
      // `tipo`: um de PARTIDAS. Quem termina começou, mesmo que o começo não tenha sido visto.
      terminou: (tipo) => { if (PARTIDAS.includes(tipo)) contar(["comecou", "terminou"], [`partidas/${tipo}`]); },
      ligada: () => !(estado() || {}).desligada,
      ligar(sim) { guardar("medida", { ...estado(), desligada: !sim }); visto = null; },
    };
  }

  const api = { criar, ORIGENS, PARTIDAS, ULTIMO, DIVULGACAO };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Medida = api;
})(typeof window !== "undefined" ? window : globalThis);
