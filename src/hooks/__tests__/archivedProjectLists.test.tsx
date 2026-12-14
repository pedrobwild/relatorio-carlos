/** Obras arquivadas não reaparecem por registros filhos em listas operacionais. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

const h = vi.hoisted(() => {
  type Call = { table: string; method: string; args: unknown[] };
  type Query = { queryFn: () => Promise<unknown> };
  const state = {
    calls: [] as Call[],
    queries: [] as Query[],
    rows: {} as Record<string, Record<string, unknown>[]>,
  };
  const supabase = {
    from: (table: string) => {
      const calls: Call[] = [];
      const b: Record<string, unknown> = {};
      for (const method of ["select", "eq", "neq", "in", "is", "or", "not", "gte", "lte", "lt", "order", "limit"]) {
        b[method] = (...args: unknown[]) => {
          const call = { table, method, args };
          calls.push(call);
          state.calls.push(call);
          return b;
        };
      }
      b.then = (resolve: (v: unknown) => unknown) => {
        let rows = state.rows[table] ?? [];
        const sel = String(calls.find((c) => c.method === "select")?.args[0] ?? "");
        // Simula a semântica PostgREST: sem inner, filtrar o embed NÃO remove o pai.
        const filter = calls.find((c) => c.method === "is" && String(c.args[0]).endsWith("deleted_at") && c.args[1] === null);
        if (filter) {
          const key = String(filter.args[0]);
          if (!key.includes(".")) rows = rows.filter((r) => r.deleted_at == null);
          else if (sel.includes("!inner")) {
            const relation = key.split(".")[0];
            rows = rows.filter((r) => {
              const parent = r[relation] as { deleted_at?: string | null } | null;
              return parent != null && parent.deleted_at == null;
            });
          }
        }
        return resolve({ data: rows, error: null });
      };
      return b;
    },
  };
  return { state, supabase };
});

vi.mock("@/integrations/supabase/client", () => ({ supabase: h.supabase }));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...await importOriginal<typeof import("@tanstack/react-query")>(),
  useQuery: (q: { queryFn: () => Promise<unknown> }) => {
    h.state.queries.push(q);
    return { data: undefined, isLoading: false };
  },
  useQueries: ({ queries }: { queries: { queryFn: () => Promise<unknown> }[] }) => {
    h.state.queries.push(...queries);
    return queries.map(() => ({ data: [], isLoading: false, isError: false, dataUpdatedAt: 0 }));
  },
  useQueryClient: () => ({}),
  useMutation: () => ({}),
  keepPreviousData: (v: unknown) => v,
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

import { internalScheduleRepo } from "@/infra/repositories/internalSchedule.repository";
import { internalNoteMentionsRepo } from "@/infra/repositories/internalNoteMentions.repository";
import { purchasesRepo } from "@/infra/repositories/purchases.repository";
import { opsRepo } from "@/infra/repositories/ops.repository";
import { useAllActivities } from "@/hooks/useAllActivities";
import { useAllNonConformities } from "@/hooks/useAllNonConformities";
import { useCsTickets } from "@/hooks/useCsTickets";
import { usePurchasesByCreationRange } from "@/hooks/usePurchasesByCreationRange";
import { useScheduleAlerts, useScheduleAlertsSummary } from "@/hooks/useScheduleAlerts";
import { useMinhaSemana } from "@/hooks/useMinhaSemana";

beforeEach(() => {
  h.state.calls = [];
  h.state.queries = [];
  h.state.rows = {};
});

function expectActiveJoin(table: string, alias: string) {
  const calls = h.state.calls.filter((c) => c.table === table);
  expect(calls.some((c) => c.method === "select" && String(c.args[0]).includes("!inner"))).toBe(true);
  expect(calls.filter((c) => c.method === "is").map((c) => c.args)).toContainEqual([`${alias}.deleted_at`, null]);
}

const parent = (id: string, deleted_at: string | null) => ({ id, name: id, status: "completed", deleted_at, project_customers: [{ customer_name: "Cliente" }] });
const fixtures = (alias: string) => [
  { id: "ativo", project_id: "p1", [alias]: parent("p1", null) },
  { id: "arquivado", project_id: "p2", [alias]: parent("p2", "2026-12-01") },
];

describe("cronograma interno: todas as listas de carteira", () => {
  it.each([
    ["calendário", () => internalScheduleRepo.listInRange("2026-12-01", "2026-12-31")],
    ["lookahead", () => internalScheduleRepo.listStartingBetween("2026-12-01", "2026-12-31")],
    ["minhas atividades", () => internalScheduleRepo.listOpenByResponsible("u1")],
    ["exceções", () => internalScheduleRepo.listUnassignedStarting("2026-12-01", "2026-12-31")],
    ["período", () => internalScheduleRepo.listOverlapping("2026-12-01", "2026-12-31")],
    ["etapas vencidas", () => internalScheduleRepo.listOpenEndingBefore("2026-12-31")],
  ] as const)("%s mantém concluída não arquivada e exclui arquivada", async (_label, run) => {
    h.state.rows.internal_schedule_items = fixtures("project");
    const r = await run();
    expect(r.error).toBeNull();
    expect(r.data.map((x) => "id" in x ? x.id : x.project_id)).toEqual(["ativo"]);
    expectActiveJoin("internal_schedule_items", "project");
  });

  it("não muda a leitura do histórico dentro da obra", async () => {
    await internalScheduleRepo.listByProject("p2");
    expect(h.state.calls.some((c) => c.method === "is" && c.args[0] === "project.deleted_at")).toBe(false);
  });
});

it("menções abertas ignoram a obra arquivada sem apagar a menção", async () => {
  h.state.rows.project_internal_note_mentions = fixtures("project");
  const r = await internalNoteMentionsRepo.listOpen();
  expect(r.data.map((x) => x.id)).toEqual(["ativo"]);
  expectActiveJoin("project_internal_note_mentions", "project");
});

it("compras do calendário ignoram arquivadas e preservam nome e cliente", async () => {
  h.state.rows.project_purchases = fixtures("project");
  const r = await purchasesRepo.listCalendar();
  expect(r.data.map((x) => x.id)).toEqual(["ativo"]);
  expect(r.data[0]).toMatchObject({ project_name: "p1", customer_name: "Cliente" });
  expectActiveJoin("project_purchases", "project");
});

it("alocações de Hoje ignoram obras arquivadas", async () => {
  h.state.rows.ops_assignments = fixtures("project");
  const r = await opsRepo.listDay("2026-12-14", "u1");
  expect(r.data.map((x) => x.id)).toEqual(["ativo"]);
  expectActiveJoin("ops_assignments", "project");
});

it.each([
  ["atividades", useAllActivities, "obra_tasks", "projects"],
  ["qualidade", useAllNonConformities, "non_conformities", "project"],
  ["tickets CS", useCsTickets, "cs_tickets", "project"],
  ["compras por data", () => usePurchasesByCreationRange("2026-12-01", "2026-12-31"), "project_purchases", "projects"],
  ["alertas", useScheduleAlerts, "project_activities", "projects"],
  ["badge de alertas", useScheduleAlertsSummary, "project_activities", "projects"],
] as const)("%s filtra arquivadas na consulta, não apenas no nome da obra", async (_label, hook, table, alias) => {
  renderHook(() => hook());
  await h.state.queries[0].queryFn();
  expectActiveJoin(table, alias);
});

it.each([
  ["NCs", 1, "non_conformities"],
  ["tickets", 2, "cs_tickets"],
  ["pendências de entrega", 6, "punch_items"],
] as const)("Minha semana: %s não reintroduzem arquivadas", async (_label, index, table) => {
  renderHook(useMinhaSemana);
  await h.state.queries[index].queryFn();
  expectActiveJoin(table, "projects");
});

it("Minha semana: assinatura pendente só aparece se a obra não está arquivada", async () => {
  h.state.rows.formalizations_public_customer = fixtures("project");
  h.state.rows.projects = [parent("p1", null), parent("p2", "2026-12-01")];
  renderHook(useMinhaSemana);
  const rows = await h.state.queries[3].queryFn() as { id: string }[];
  expect(rows.map((x) => x.id)).toEqual(["form-ativo"]);
  expect(h.state.calls.filter((c) => c.table === "projects" && c.method === "is").map((c) => c.args)).toContainEqual(["deleted_at", null]);
});
