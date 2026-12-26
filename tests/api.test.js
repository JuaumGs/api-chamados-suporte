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

test("busca sem acento, ordena por prioridade e pagina a listagem", async () => {
  const criados = [];
  for (const dados of [
    { titulo: "Trocar mouse da recepção", solicitante: "Ana", prioridade: "baixa", categoria: "hardware" },
    { titulo: "Sem conexão no financeiro", solicitante: "Maria", prioridade: "critica", categoria: "rede" },
    { titulo: "Conexão lenta no estoque", solicitante: "Carlos", prioridade: "alta", categoria: "rede" },
  ]) criados.push((await chamar("POST", "/chamados", dados)).corpo);

  try {
    const busca = await chamar("GET", "/chamados?busca=conexao&ordenar=prioridade");
    assert.equal(busca.status, 200);
    assert.equal(busca.corpo.total, 2);
    assert.deepEqual(busca.corpo.chamados.map((c) => c.prioridade), ["critica", "alta"]);

    const pagina = await chamar("GET", "/chamados?ordenar=prioridade&limite=2&pagina=2");
    assert.equal(pagina.corpo.total, 3);
    assert.equal(pagina.corpo.total_paginas, 2);
    assert.equal(pagina.corpo.chamados.length, 1);
    assert.equal(pagina.corpo.chamados[0].prioridade, "baixa");

    assert.equal((await chamar("GET", "/chamados?ordenar=urgencia")).status, 400);
    assert.equal((await chamar("GET", "/chamados?limite=0")).status, 400);
    assert.equal((await chamar("GET", "/chamados?limite=101")).status, 400);
  } finally {
    for (const chamado of criados) await chamar("DELETE", `/chamados/${chamado.id}`);
  }
});

test("estatísticas resumem a fila para o painel", async () => {
  const criados = [];
  for (const dados of [
    { titulo: "Servidor fora do ar", solicitante: "Maria", prioridade: "critica", categoria: "rede" },
    { titulo: "Trocar toner da impressora", solicitante: "Ana", prioridade: "baixa", categoria: "hardware" },
    { titulo: "Wi-Fi oscilando no estoque", solicitante: "Carlos", prioridade: "alta", categoria: "rede" },
  ]) criados.push((await chamar("POST", "/chamados", dados)).corpo);

  try {
    await chamar("PATCH", `/chamados/${criados[2].id}`, { status: "resolvido" });
    const stats = await chamar("GET", "/estatisticas");
    assert.equal(stats.status, 200);
    assert.equal(stats.corpo.total, 3);
    assert.equal(stats.corpo.abertos, 2);
    assert.equal(stats.corpo.criticos_abertos, 1);
    assert.equal(stats.corpo.por_status.aberto, 2);
    assert.equal(stats.corpo.por_status.resolvido, 1);
    assert.equal(stats.corpo.por_prioridade.critica, 1);
    assert.deepEqual(stats.corpo.por_categoria, { rede: 2, hardware: 1 });
    assert.equal(stats.corpo.mais_antigo_aberto.id, criados[0].id);
    assert.equal((await chamar("POST", "/estatisticas", {})).status, 405);
  } finally {
    for (const chamado of criados) await chamar("DELETE", `/chamados/${chamado.id}`);
  }

  const vazia = await chamar("GET", "/estatisticas");
  assert.equal(vazia.corpo.total, 0);
  assert.equal(vazia.corpo.mais_antigo_aberto, null);
});

test("rejeita chamado sem título e prioridade inválida", async () => {
  assert.equal((await chamar("POST", "/chamados", { solicitante: "João" })).status, 400);
  assert.equal((await chamar("POST", "/chamados", { titulo: "Teste válido", solicitante: "João", prioridade: "urgentissima" })).status, 400);
});
