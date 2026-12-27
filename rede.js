// Duelos guardados online: respostas e pedidos de revanche.
// Banco: /duelos/{duelo}/r/{resposta}/{campo}, e cada campo só pode ser gravado uma vez.
//   b  = times dos dois, gravado por quem respondeu ao desafio
//   va = revanche pedida por quem criou o desafio; vb = revanche pedida por quem respondeu ("idDoNovoDuelo.time")
// O id do duelo é sorteado e só está no link: sem ele não dá para ler nem listar nada.
// Com dois bancos, `bd` diz onde o duelo está: 2 = banco novo; sem `bd` = banco antigo.
(function (raiz) {
  "use strict";
  const R = raiz.Regras || (typeof require === "function" ? require("./regras.js") : null);
  const ID = R.ID;
  const LETRAS = "abcdefghijklmnopqrstuvwxyz0123456789";

  function novoId() {
    let s = "";
    while (s.length < 22) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 252 && s.length < 22) s += LETRAS[b % 36];
    return s;
  }
  const chaveDe = (d) => JSON.stringify([d.ids, d.a.tempo, d.a.time.map((j) => j.n), ...(R.disputaDe(d.disputa) === "forca" ? [] : [d.disputa])]);

  // O que vem do banco foi escrito por outra pessoa: só vale se for uma resposta a este mesmo desafio.
  function lerResposta(reg, texto) {
    const meu = R.decodificar(reg.codigo), d = typeof texto === "string" ? R.decodificar(texto) : null;
    if (!meu || !d || !d.b || d.reserva !== meu.reserva || chaveDe(d) !== chaveDe(meu)) return null;
    return { ...meu, b: d.b };
  }
  function lerRevanche(texto) {
    const m = typeof texto === "string" && /^([a-z0-9]{22})\.([^.]+)$/.exec(texto);
    const d = m && R.decodificar(m[2]);
    return d && !d.b ? { ...d, duelo: m[1] } : null;
  }

  function criar({ banco, bancoAntigo, guardar, ler, buscar }) {
    const limpo = (x) => String(x || "").replace(/\/+$/, "");
    const base = limpo(banco), antigo = limpo(bancoAntigo);
    const pedir = async (caminho, bd, opcoes) => {
      const corta = new AbortController(), t = setTimeout(() => corta.abort(), 8000);
      try {
        const r = await buscar(`${antigo && bd !== 2 ? antigo : base}/duelos/${caminho}`, { ...opcoes, signal: corta.signal, credentials: "omit", referrerPolicy: "no-referrer" });
        return { ok: r.ok, status: r.status, valor: await r.json().catch(() => null) };
      } finally { clearTimeout(t); }
    };

    // Envio com fila: sem internet, fica guardado e tenta de novo depois.
    let emCurso = null;
    async function esvaziar() {
      let faltou = false;
      const feitos = new Set();
      for (const item of ler("pendentes", [])) {
        const caminho = `${item.duelo}/r/${item.resposta}/${item.campo}.json`;
        try {
          const r = await pedir(caminho, item.bd, { method: "PUT", body: JSON.stringify(item.valor) });
          // Recusado com 4xx: ou já estava gravado, ou nunca será aceito. Repetir não adianta.
          if (r.ok || (r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 402)) feitos.add(caminho);
          else faltou = true;
        } catch { faltou = true; }
      }
      guardar("pendentes", ler("pendentes", []).filter((i) => !feitos.has(`${i.duelo}/r/${i.resposta}/${i.campo}.json`)));
      return !faltou;
    }
    function reenviar() {
      if (!base || !ler("pendentes", []).length) return Promise.resolve(true);
      return (emCurso ||= esvaziar().finally(() => { emCurso = null; }));
    }
    async function enviar(duelo, resposta, campo, valor, bd) {
      if (!base) return false;
      guardar("pendentes", [...ler("pendentes", []), { duelo, resposta, campo, valor, bd }].slice(-40));
      if (emCurso) await emCurso;
      await reenviar();
      // Só confirma o que está mesmo no banco.
      try { return (await pedir(`${duelo}/r/${resposta}/${campo}.json`, bd)).valor === valor; } catch { return false; }
    }
    // Baixa no máximo 60 respostas: um link enchido de lixo não pode travar o celular.
    async function respostas(duelo, bd) {
      if (!base || !ID.test(duelo)) return null;
      try {
        const r = await pedir(`${duelo}/r.json?orderBy=%22$key%22&limitToFirst=60`, bd);
        if (!r.ok) return null;
        return r.valor && typeof r.valor === "object" ? r.valor : {};
      } catch { return null; }
    }
    // `marca` entra em todo registro novo. Vazia enquanto só existe um banco: assim os de hoje ficam como antigos na troca.
    return { ligada: Boolean(base), marca: antigo ? { bd: 2 } : {}, enviar, reenviar, respostas };
  }

  const api = { criar, novoId, lerResposta, lerRevanche, chaveDe, ID };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Rede = api;
})(typeof window !== "undefined" ? window : globalThis);
