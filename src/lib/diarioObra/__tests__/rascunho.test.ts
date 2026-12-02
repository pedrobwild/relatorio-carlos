import { describe, it, expect, beforeEach } from "vitest";
import { estadoInicial, type DiarioState } from "@/lib/diarioObra/regras";
import {
  lerRascunho,
  limparRascunho,
  rascunhoTinhaFotos,
  salvarRascunho,
} from "@/lib/diarioObra/rascunho";

const emAndamento = (): DiarioState => ({
  ...estadoInicial(),
  obraId: "obra-1",
  tela: "etapas",
  nomes: "João e Pedro",
  etapas: {
    e1: {
      status: null,
      fotoId: "foto-1",
      tipo: null,
      agendada: false,
      dataMedicao: null,
      fornecedorId: null,
      fornecedorNome: null,
    },
  },
});

describe("rascunho do diário de obra", () => {
  beforeEach(() => localStorage.clear());

  it("devolve o relato em andamento, sem as fotos", () => {
    salvarRascunho("u1", emAndamento(), "2026-12-02");
    expect(rascunhoTinhaFotos("u1")).toBe(true);
    const lido = lerRascunho("u1", "2026-12-02");
    expect(lido?.obraId).toBe("obra-1");
    expect(lido?.tela).toBe("etapas");
    expect(lido?.nomes).toBe("João e Pedro");
    expect(lido?.etapas.e1.fotoId).toBeNull();
  });

  it("é por pessoa e só vale no dia em que foi salvo", () => {
    salvarRascunho("u1", emAndamento(), "2026-12-02");
    expect(lerRascunho("u2", "2026-12-02")).toBeNull();
    expect(lerRascunho("u1", "2026-12-03")).toBeNull();
    // rascunho vencido é apagado
    expect(lerRascunho("u1", "2026-12-02")).toBeNull();
  });

  it("não guarda relato sem obra nem já enviado, e limpar apaga", () => {
    salvarRascunho("u1", estadoInicial(), "2026-12-02");
    expect(lerRascunho("u1", "2026-12-02")).toBeNull();

    salvarRascunho("u1", emAndamento(), "2026-12-02");
    salvarRascunho("u1", { ...emAndamento(), tela: "ok" }, "2026-12-02");
    expect(lerRascunho("u1", "2026-12-02")).toBeNull();

    salvarRascunho("u1", emAndamento(), "2026-12-02");
    limparRascunho("u1");
    expect(lerRascunho("u1", "2026-12-02")).toBeNull();
  });
});
