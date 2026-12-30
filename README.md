# API de Chamados de Suporte Técnico

API REST em **Node.js puro, sem nenhuma dependência**, que simula o núcleo de um sistema de help desk: abertura, triagem por status/prioridade/solicitante, atualização e fechamento de chamados, com persistência em arquivo JSON.

## Como rodar

```bash
npm start          # sobe em http://localhost:3000
npm test           # testes automatizados (node:test)
```

## Rotas

| Método | Rota | Descrição |
|---|---|---|
| GET | `/saude` | Verifica se a API está no ar |
| GET | `/estatisticas` | Resumo da fila para painel: total, abertos, críticos abertos, SLA vencidos, por status/prioridade/categoria e chamado aberto mais antigo |
| GET | `/chamados?status=aberto&prioridade=alta` | Lista com filtros |
| POST | `/chamados` | Abre um chamado |
| GET | `/chamados/:id` | Detalha um chamado |
| PATCH | `/chamados/:id` | Atualiza status, prioridade etc. |
| DELETE | `/chamados/:id` | Remove um chamado |

Status possíveis: `aberto`, `em_andamento`, `aguardando_usuario`, `resolvido`, `fechado`.
Prioridades: `baixa`, `media`, `alta`, `critica`.

Na listagem, além de `status`, `prioridade` e `solicitante`, dá para combinar:

- `busca=conexao` — procura no título, descrição, solicitante e categoria, sem depender de acento ou caixa;
- `ordenar=prioridade` (crítica primeiro), `ordenar=recentes` ou `ordenar=antigos`;
- `limite=20&pagina=2` — paginação (limite máximo de 100); a resposta traz `total`, `pagina`, `limite` e `total_paginas`;
- `vencidos=true` (ou `false`) — só chamados com o SLA vencido (ou dentro do prazo).

## SLA

Cada chamado nasce com `prazo_sla` calculado da abertura conforme a prioridade, em horas corridas: **crítica 4h, alta 8h, média 24h, baixa 72h**. Trocar a prioridade no `PATCH` recalcula o prazo a partir da abertura. As respostas trazem `sla_vencido` (verdadeiro só para chamado ainda aberto depois do prazo — resolvido/fechado nunca conta como vencido), e `/estatisticas` resume quantos estão vencidos em `sla_vencidos`.

```bash
curl "http://localhost:3000/chamados?busca=conexao&ordenar=prioridade&limite=10"
```

## Exemplo

```bash
curl -X POST http://localhost:3000/chamados \
  -H "Content-Type: application/json" \
  -d '{"titulo":"Sem internet no setor financeiro","solicitante":"Maria","prioridade":"alta","categoria":"rede"}'
```

## Contexto

Projeto de portfólio que junta minha experiência com suporte técnico e o curso de Node.js/APIs: modela o fluxo real de um chamado, da abertura ao fechamento, com validação de entrada e testes.

**Autor:** João Victor Guedes de Souza — Bacharel em Tecnologia da Informação (UNIVESP), suporte de TI em Osasco/SP.
