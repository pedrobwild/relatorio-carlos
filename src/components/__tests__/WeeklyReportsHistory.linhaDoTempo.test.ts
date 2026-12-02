/**
 * A linha do tempo de relatórios semanais não pode congelar na data prevista
 * de entrega enquanto a obra ainda está em andamento: obra atrasada deixava
 * de ganhar semanas e o cliente parava de ver atualização.
 */
import { describe, it, expect } from "vitest";
import { generateWeeklyReports } from "@/components/WeeklyReportsHistory";
import type { Activity } from "@/types/report";

const atividade = (o: Partial<Activity>): Activity =>
  ({
    description: "Atividade",
    plannedStart: "2026-10-05",
    plannedEnd: "2026-10-16",
    actualStart: "",
    actualEnd: "",
    weight: 1,
    ...o,
  }) as Activity;

describe("generateWeeklyReports — teto na data de entrega", () => {
  const inicio = "2026-10-05"; // segunda
  const entregaPrevista = "2026-10-16"; // sexta da 2ª semana
  const hoje = "2026-11-13"; // sexta da 6ª semana

  it("obra em andamento e atrasada continua ganhando semanas até hoje", () => {
    const semanas = generateWeeklyReports(
      inicio,
      hoje,
      [atividade({ actualStart: "2026-10-05" })],
      entregaPrevista,
    );
    expect(semanas).toHaveLength(6);
    expect(semanas.at(-1)?.weekNumber).toBe(6);
  });

  it("obra concluída para na entrega (não gera semanas vazias depois)", () => {
    const semanas = generateWeeklyReports(
      inicio,
      hoje,
      [atividade({ actualStart: "2026-10-05", actualEnd: "2026-10-16" })],
      entregaPrevista,
    );
    expect(semanas).toHaveLength(2);
  });

  it("obra concluída depois do previsto vai até o término real", () => {
    const semanas = generateWeeklyReports(
      inicio,
      hoje,
      [atividade({ actualStart: "2026-10-05", actualEnd: "2026-10-30" })],
      entregaPrevista,
    );
    expect(semanas).toHaveLength(4);
  });
});
