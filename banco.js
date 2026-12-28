// Conversa com o banco novo. O que cada pessoa pode ler e gravar está em banco.regras.json.
// Toda resposta é { ok: true, valor? } ou { ok: false, tentarDepois }: quem chama nunca precisa de try.
//   tentarDepois: true  = sem internet, banco fora do ar ou login vencido; guarde e repita
//   tentarDepois: false = as regras recusaram; repetir não adianta
(function (raiz) {
  "use strict";
  const AGORA = { ".sv": "timestamp" };

  // token(renovar) -> texto, null para visitante, ou erro se há conta mas o token não saiu.
  function criar({ url, buscar, token = async () => null }) {
    const base = String(url || "").replace(/\/+$/, "");
    const depois = { ok: false, tentarDepois: true }, nunca = { ok: false, tentarDepois: false };

    async function uma(caminho, consulta, opcoes, chave) {
      const q = Object.entries(consulta).map(([k, v]) => `${k}=${encodeURIComponent(JSON.stringify(v))}`);
      // O banco só aceita o token do Firebase no endereço. Por isso ele nunca é mostrado nem repassado em erros.
      if (chave) q.push(`auth=${encodeURIComponent(chave)}`);
      const corta = new AbortController(), t = setTimeout(() => corta.abort(), 8000);
      try {
        const r = await buscar(`${base}/${caminho.split("/").map(encodeURIComponent).join("/")}.json${q.length ? `?${q.join("&")}` : ""}`, { ...opcoes, signal: corta.signal, credentials: "omit", referrerPolicy: "no-referrer" });
        return { status: r.status, valor: await r.json().catch(() => undefined) };
      } finally { clearTimeout(t); }
    }
    async function pedir(caminho, consulta, opcoes) {
      if (!base) return nunca;
      try {
        const chave = await token(false);
        let r = await uma(caminho, consulta, opcoes, chave);
        // 401 também é a resposta das regras quando recusam. Aí o token está bom: renovar e repetir não adianta.
        const semPermissao = () => r.valor && r.valor.error === "Permission denied";
        if (r.status === 401 && chave && !semPermissao()) r = await uma(caminho, consulta, opcoes, await token(true));
        if (r.status < 300) return r.valor === undefined ? depois : { ok: true, valor: r.valor };
        const negado = r.status === 401 && (!r.valor || semPermissao());
        return negado || (r.status >= 400 && r.status < 500 && ![401, 402, 408, 429].includes(r.status)) ? nunca : depois;
      } catch { return depois; }
    }

    return {
      ligado: Boolean(base),
      ler: (caminho, consulta = {}) => pedir(caminho, consulta, { method: "GET" }),
      // mapa: { "caminho/completo": valor, ou null para apagar }. Entra tudo ou nada.
      async gravar(mapa) {
        if (base && !Object.keys(mapa).length) return { ok: true };
        const r = await pedir("", {}, { method: "PATCH", body: JSON.stringify(mapa) });
        return r.ok ? { ok: true } : r;
      },
      // Igual a gravar, mas devolve o JSON gravado pelo servidor (inclusive timestamps resolvidos).
      async gravarValor(mapa) {
        if (base && !Object.keys(mapa).length) return { ok: true, valor: {} };
        return pedir("", {}, { method: "PATCH", body: JSON.stringify(mapa) });
      },
    };
  }

  const api = { criar, AGORA };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Banco = api;
})(typeof window !== "undefined" ? window : globalThis);
