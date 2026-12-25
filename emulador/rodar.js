// Liga os emuladores em 127.0.0.1, carrega banco.regras.json, roda os testes e desliga tudo.
//   npm test          roda os testes
//   npm run ligar     deixa ligado para usar o jogo à mão; Ctrl+C encerra
// O firebase-tools 16 só liga o banco com Java 25. O programa do banco roda no Java 21, então ele é iniciado direto.
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const A = require("./apoio.js");
const { auth, database } = require("./firebase.json").emulators;
const PASTA = process.env.FIREBASE_EMULATORS_PATH || path.join(os.homedir(), ".cache/firebase/emulators");
const FIREBASE = path.join(__dirname, "node_modules/firebase-tools/lib/bin/firebase.js");
const acharJar = () => fs.existsSync(PASTA) && fs.readdirSync(PASTA).filter((f) => /^firebase-database-emulator-.+\.jar$/.test(f)).sort().at(-1);

if (!acharJar()) spawnSync(process.execPath, [FIREBASE, "setup:emulators:database"], { cwd: __dirname, stdio: "inherit" });
const filhos = [];
const ligar = (programa, args) => {
  const f = spawn(programa, args, { cwd: __dirname, stdio: ["ignore", "ignore", "inherit"] });
  filhos.push(f);
  f.on("exit", (c) => { if (!saindo) { console.error(`Um emulador parou (${c}). As portas ${auth.port} e ${database.port} estão livres?`); sair(1); } });
};
let saindo = false;
function sair(codigo) {
  if (saindo) return;
  saindo = true;
  for (const f of filhos) f.kill("SIGINT");
  process.exitCode = codigo;
}
process.on("SIGINT", () => sair(0));
process.on("SIGTERM", () => sair(1));

(async () => {
  ligar("java", ["-jar", path.join(PASTA, acharJar()), "--host", database.host, "--port", String(database.port)]);
  ligar(process.execPath, [FIREBASE, "emulators:start", "--project", A.PROJETO, "--only", "auth"]);
  for (const base of [A.BANCO, A.LOGIN]) {
    for (let i = 0; !(await fetch(base).then(() => true, () => false)); i++) {
      if (i > 150 || saindo) return sair(1);
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  await A.carregarRegras();
  if (process.argv.includes("--ligar")) return console.log(`Banco: ${A.BANCO}/?ns=${A.NS}\nLogin: ${A.LOGIN}\nCtrl+C encerra.`);
  // Os nomes terminam em .emulador.js para `node --test` na raiz não achar estes testes.
  const testes = fs.readdirSync(__dirname).filter((f) => f.endsWith(".emulador.js"));
  const t = spawn(process.execPath, ["--test", "--test-concurrency=1", ...testes], { cwd: __dirname, stdio: "inherit" });
  t.on("exit", (c) => sair(c ?? 1));
})().catch((e) => { console.error(e.message); sair(1); });
