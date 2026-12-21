const { test, before, after } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
process.env.CHAMADOS_DB = path.join(os.tmpdir(), `chamados-test-${Date.now()}.json`);
const { criarServidor } = require("../server");

let servidor, base;
before(async () => { servidor = criarServidor(); await new Promise((r) => servidor.listen(0, r)); base = `http://127.0.0.1:${servidor.address().port}`; });
after(() => { servidor.close(); fs.rmSync(process.env.CHAMADOS_DB, { force: true }); });

async function chamar(metodo, rota, corpo) {
  const res = await fetch(base + rota, { method: metodo, headers: { "Content-Type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined });
  return { status: res.status, corpo: await res.json() };
}

test("cria, lista, atualiza e remove um chamado", async () => {
  const criado = await chamar("POST", "/chamados", { titulo: "Sem internet no setor financeiro", solicitante: "Maria", prioridade: "alta", categoria: "rede" });
  assert.equal(criado.status, 201);
  assert.equal(criado.corpo.status, "aberto");

  const lista = await chamar("GET", "/chamados?status=aberto");
  assert.equal(lista.corpo.total, 1);

  const atualizado = await chamar("PATCH", `/chamados/${criado.corpo.id}`, { status: "resolvido" });
  assert.equal(atualizado.corpo.status, "resolvido");

  const removido = await chamar("DELETE", `/chamados/${criado.corpo.id}`);
  assert.equal(removido.status, 200);
});

test("rejeita chamado sem título e prioridade inválida", async () => {
  assert.equal((await chamar("POST", "/chamados", { solicitante: "João" })).status, 400);
  assert.equal((await chamar("POST", "/chamados", { titulo: "Teste válido", solicitante: "João", prioridade: "urgentissima" })).status, 400);
});
