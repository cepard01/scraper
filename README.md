# Brique

Caça e classificação de oportunidades de revenda em marketplace brasileiro.
Spec: `docs/specs/2026-10-31-brique-vertical-design.md`
Planos: `docs/plans/`
Passagem de execução (estado atual, o que vem a seguir, decisões abertas): `docs/HANDOFF-2026-11-26.md`
Decisões deste merge: `docs/adr/0001-merge-scrapelytics.md` e `docs/adr/0002-ntfy-unico-transporte.md`

## Estado (tracker de completude)

Atualizado em 2026-12-01. Esta é a visão de conjunto; o registro detalhado de cada fatia fica em
`docs/HANDOFF-2026-11-26.md` e nas Emendas de `docs/plans/2026-11-02-brique-m5-m8.md`.
Ao fechar um item, atualize aqui — o tracker é a única lista que promete estar em dia.

### Entregue (código + suíte)

- [x] M0 — scaffold, config zod fail-fast, schema Drizzle e migrações (0000–0007)
- [x] M1 — normalização: preço pt-BR, categoria, fingerprint e dicionários
- [x] M2 — adapters OLX e MELI, fixtures, contract tests e `pnpm smoke:olx`
- [x] M3 — valuation, score e gate determinístico
- [x] M4 — pipeline completa, scheduler serial e `run`
- [x] M5 — camada de IA (OmniRoute): cache, lote, budget, fila e ladder de reparo
- [x] M6 — painel Next com sete rotas
- [x] M7 — ntfy, dedupe, digest e saúde de fonte
- [x] M8 — `purchase`/`sale`, `core/pnl`, delta medido e liquidez `own`
- [x] Fases A–D do plano M5–M8 (A1–A5, B1–B6, C1–C6, D1–D6) com emenda de medição
- [x] Suíte offline no HEAD: 65 arquivos / 558 testes verdes, `pnpm typecheck` exit 0,
      `pnpm --filter @brique/web build` com sete rotas
- [x] guard de `int()` nas actions web: rejeita float e inteiro inseguro
      (pin em `tests/web-action-int.test.ts`)

### Aberto (não bloqueia o uso local)

- [ ] `pnpm db:migrate` no banco real para aplicar 0006/0007 (o `./data/` ainda está atrás)
- [ ] `pnpm smoke:meli` com `MELI_ACCESS_TOKEN`
- [ ] `pnpm omniroute:setup` com pools ativos + `pnpm smoke:ai` (throughput/acurácia reais)
- [ ] medição do `SIGTERM` sob `systemd` (quando a VPS existir)
- [ ] `deltaMode=measured` ativo: exige ≥20 vendas por categoria
- [ ] calibração de campo do dicionário de autopeça
- [ ] taxa de falso positivo da §16.6 após uma semana de uso

### Critérios de aceite da spec (§16)

| # | Critério | Estado |
|---|---|---|
| 16.1 | ≥3 monitores ativos e `lastYield` crescendo | parcial — precisa uso real |
| 16.2 | 100 anúncios vistos ⇒ 0 chamadas de IA | provado em stub; não medido ao vivo |
| 16.3 | 5 anúncios-armadilha na ordem esperada | ✅ fixtures/snapshot |
| 16.4 | 3 compras + 2 vendas ao centavo | mecanismo ✅; giro real pendente |
| 16.5 | push ntfy <60 s, sem duplicar | ✅ fechado em 2026-11-26 |
| 16.6 | falso positivo após 1 semana ⇒ floors recalibrados | pendente por definição |

### Fora de escopo desta spec (§17 — costuras declaradas)

- [ ] Facebook Marketplace / Enjoei
- [ ] negociação autônoma com IA (`negotiate.chat`)
- [ ] VPS 24/7 (Postgres, `systemd`, segredos em gerenciador próprio)
- [ ] matching semântico por embeddings
- [ ] `soldAwareProvider` (§5.1) — depende do spike do MELI

**Leitura do percentual:** ~95% do escopo desta spec (M0–M8); ~85% dos critérios de aceite
fechados ponta a ponta. As costuras da §17 não entram nessa conta.

## Rodar

    pnpm install
    cp .env.example .env      # DATABASE_URL basta; sem MELI_ACCESS_TOKEN o ML fica desligado
    pnpm db:migrate
    pnpm seed:demo            # popula o SQLite do .env com o feed do dia 1 e 3 monitores
    pnpm seed:watches         # opcional: importa os 2 watches do ../Scrapelytics/watches.yaml
    pnpm worker               # varre os monitores e imprime a fila ranqueada
    pnpm web                  # painel em 127.0.0.1:WEB_PORT (3000 por default)

`NTFY_TOPIC` em `.env` liga as notificações de oferta (com `NTFY_BASE_URL` opcional).
Sem tópico o worker continua rodando e registra a entrega como falha — nunca como sucesso.
Nada de tópico em log, banco de settings ou diff.

Para receber no celular: o `ntfy.sh` não tem cadastro — o tópico é a credencial. Gere um sufixo
aleatório (32 hex serve), subscreva nele no app Android/iOS ou na web app do ntfy e cole o mesmo
valor em `NTFY_TOPIC`. No Android, ligue *Instant delivery*: sem ela o Firebase pode atrasar
minutos e o critério de push em < 60 s não vale. Títulos com caracteres fora de Latin-1 são
codificados em RFC 2047 antes do POST, porque `fetch` recusa esses bytes em header.
`seed:watches` é idempotente (label + source + query) e o YAML não é lido em runtime.

## Comandos

    pnpm test            # suíte inteira, sem rede
    pnpm typecheck
    pnpm smoke:olx "iphone 15"    # exige rede; deve mostrar parserVersion olx-rsc-2026-11
    pnpm smoke:meli  "iphone 12"  # exige MELI_ACCESS_TOKEN
    pnpm fixtures:record "iphone 15"   # grava flight RSC real; falha se a fonte degradar
    pnpm --filter @brique/web build    # checa o build de produção do painel

    pnpm buy -- "iPhone 12 128GB" --paid 980 --listing 42   # 980 = R$ 980,00; sem --listing exige --category
    pnpm sell -- 7 --sold 1650 --platform meli               # imprime taxa, líquido, lucro e ROI
    pnpm pnl [--month 2026-10] [--category celular]          # realizado; estoque sempre global

## Como ler a saída

`R$/dia` é margem estimada dividida pela liquidez estimada — é o número que ordena a fila.
`n` é o tamanho da amostra de comparáveis; `conf` é a confiança (§5.3 da spec).
`n=0` ou `conf=low` significa referência fraca, não oportunidade melhor.
Enquanto `deltaMode=fixed`, `R$/dia` e `margem` da fila seguem otimistas pelo `delta`; `pnl` é o que mede o resultado realizado.

## Parser e alertas

O parser OLX lê o flight RSC (`self.__next_f.push`) primeiro; `__NEXT_DATA__` e cards HTML são
fallbacks. `parserVersion = olx-rsc-2026-11` identifica os anúncios gravados.
`requireWords` (em `MonitorParams`) barra resultados fuzzy antes do upsert e conta em
`run.rejected`; `listing.eligible = false` tira comparáveis da amostra de preço.
O alerta via ntfy usa a mediana elegível, ou o teto manual `manualCeilingCents` no cold start, e
respeita `decideAlert` (gate, confiança, queda mínima de 10%). Uma entrega por cruzada; falha de
transporte vira `deal_alert.status = failed` e a passada segue.

## Painel

`pnpm web` lê o mesmo `.env` da raiz e abre em `127.0.0.1`, sem auth (costura da VPS).
`DATABASE_URL` relativo é resolvido a partir da raiz do workspace, não do `cwd` do Next
(`apps/web`): worker, seeds e painel abrem o mesmo arquivo. Rotas:
`/`, `/deals`, `/listing/[id]`, `/monitors`, `/inventory`, `/pnl`, `/settings`. As telas leem os
mesmos repositórios do worker; toda escrita passa por `packages/core/src/repo/actions.ts`, com
retry em `SQLITE_BUSY`. Margem, ROI e dias em estoque vêm de `core/pnl`, nunca de SQL de tela.

`/settings` mostra só se ntfy/ML/OmniRoute estão configurados — valores de `.env` não voltam ao
navegador. Favorito é coluna própria em `listing` (`favorite`, migração `0005`) e não confunde com
`shortlisted`, que é estado do gate.

## Estrutura

    packages/core      domínio, banco, valuation, score — nunca acessa marketplace
    packages/scrapers  um SourceAdapter por fonte; único lugar que conhece cada site
    packages/worker    scheduler serial + pipeline + saída de terminal
    apps/web           painel Next (server components + form actions)
