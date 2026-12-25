// Acesso cru aos emuladores, sem passar pelo código do jogo: é assim que um atacante falaria com o banco.
const fs = require("node:fs"), path = require("node:path");
const { auth, database } = require("./firebase.json").emulators;
const PROJETO = "demo-duelo", NS = `${PROJETO}-default-rtdb`;
const BANCO = `http://${database.host}:${database.port}`, LOGIN = `http://${auth.host}:${auth.port}`;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

// Token sem assinatura: só o emulador aceita.
function token(uid) {
  const s = Math.floor(Date.now() / 1000);
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ iss: `https://securetoken.google.com/${PROJETO}`, aud: PROJETO, auth_time: s, iat: s, exp: s + 3600, sub: uid, user_id: uid, firebase: { sign_in_provider: "google.com", identities: {} } })}.`;
}
async function pedir(metodo, caminho, { uid, corpo, consulta = {}, dono } = {}) {
  const q = new URLSearchParams({ ns: NS, ...(uid ? { auth: token(uid) } : {}), ...consulta });
  const r = await fetch(`${BANCO}/${caminho}.json?${q}`, { method: metodo, headers: dono ? { authorization: "Bearer owner" } : {}, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  return { ok: r.ok, status: r.status, valor: await r.json().catch(() => null) };
}
const admin = {
  ler: async (caminho) => (await pedir("GET", caminho, { dono: true })).valor,
  por: (caminho, corpo) => pedir("PUT", caminho, { dono: true, corpo }),
  limpar: () => pedir("DELETE", "", { dono: true }),
};
async function carregarRegras() {
  const corpo = JSON.parse(fs.readFileSync(path.join(__dirname, "../banco.regras.json"), "utf8"));
  const r = await pedir("PUT", ".settings/rules", { dono: true, corpo });
  if (!r.ok) throw new Error(`Regras recusadas: ${JSON.stringify(r.valor)}`);
}
module.exports = { PROJETO, NS, BANCO, LOGIN, token, pedir, admin, carregarRegras };
