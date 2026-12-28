// Desafio do dia: os mesmos sorteios para todo mundo, e a conta do ranking da semana. Sem tela aqui.
(function (raiz) {
  "use strict";
  const R = raiz.Regras || (typeof require === "function" ? require("./regras.js") : null);
  const DIA = 86400000, BRASILIA = 10800000, MELHORES = 5;

  // Dias desde 1/1/1970 no horário de Brasília; a semana vai de segunda a domingo. banco.regras.json faz a mesma conta.
  const numero = (ms) => Math.floor((ms - BRASILIA) / DIA);
  const semana = (dia) => Math.floor((dia + 3) / 7);

  // Gerador mulberry32: o mesmo dia dá sempre os mesmos sorteios, em qualquer aparelho.
  function gerador(semente) {
    let a = semente >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Mudar a lista de sorteios em dados.js muda o desafio do dia. Para ninguém pegar times diferentes no mesmo dia,
  // os novos só entram a partir de ESTREIA. Ao publicar mais times: some aqui e ponha o dia seguinte ao da publicação.
  const ESTREIA = { dia: numero(Date.UTC(2026, 11, 28, 12)), ids: ["cam12", "flu09", "vas97", "sao91", "bot22", "bar04", "che09", "int08", "juv14", "ars02", "atm13", "bvb10"] };
  function sorteio(dia) {
    const pacote = dia % 2 === 0 ? "BR" : "EU";
    return { pacote, ...R.sortear(pacote, gerador(dia), [], dia < ESTREIA.dia ? ESTREIA.ids : []) };
  }
  const pontos = (time) => R.escalar(time).reduce((t, j) => t + (j ? j.forca : 0), 0);

  // Nomes para a tela. Dois iguais viram "Ana" e "Ana (2)", na ordem de entrada.
  function nomes(membros) {
    const vistos = new Map(), saida = new Map();
    const ordem = Object.entries(membros || {}).filter(([, m]) => m && typeof m === "object").sort(([a, x], [b, y]) => (x.em || 0) - (y.em || 0) || (a < b ? -1 : 1));
    for (const [uid, m] of ordem) {
      const nome = R.limparNome(m.nome || "") || "Jogador", chave = R.normalizar(nome) || nome, n = (vistos.get(chave) || 0) + 1;
      vistos.set(chave, n);
      saida.set(uid, n > 1 ? `${nome} (${n})` : nome);
    }
    return saida;
  }

  // placar: { uid: { dia: { f, t } } }. Só entra quem ainda é do grupo. Contam os 5 melhores dias; empate, menor tempo.
  function classificar(placar, membros) {
    const quem = nomes(membros), lista = [];
    for (const [uid, dias] of Object.entries(placar || {})) {
      if (!quem.has(uid) || !dias || typeof dias !== "object") continue;
      const jogados = Object.values(dias).filter((d) => d && Number.isFinite(d.f) && Number.isFinite(d.t));
      if (!jogados.length) continue;
      const bons = jogados.sort((a, b) => b.f - a.f || a.t - b.t).slice(0, MELHORES);
      lista.push({ uid, nome: quem.get(uid), pontos: bons.reduce((s, d) => s + d.f, 0), tempo: bons.reduce((s, d) => s + d.t, 0), dias: jogados.length });
    }
    lista.sort((a, b) => b.pontos - a.pontos || a.tempo - b.tempo || a.nome.localeCompare(b.nome));
    lista.forEach((x, i) => { const a = lista[i - 1]; x.posicao = a && a.pontos === x.pontos && a.tempo === x.tempo ? a.posicao : i + 1; });
    return lista;
  }

  const api = { numero, semana, gerador, sorteio, pontos, nomes, classificar, MELHORES, ESTREIA };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Dia = api;
})(typeof window !== "undefined" ? window : globalThis);
