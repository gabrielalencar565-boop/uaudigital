import { describe, expect, it } from "vitest";
import { buildClientGoalRows, buildGoalAlerts, type ClientGoalRow } from "./client-goals";

const client = (id: string, name: string) => ({ id, name, logo_url: null });
const post = (client_id: string, day: string, reach: number) =>
  ({ client_id, ig_media_id: `${client_id}-${day}-${reach}`, content_type: "reels", posted_at: `2027-02-${day}T15:00:00Z`, reach }) as never;
const snap = (client_id: string, day: string) => ({ client_id, snapshot_date: `2027-02-${day}`, reach: 10, views: 10 }) as never;

describe("buildClientGoalRows", () => {
  const clients = [client("a", "Ana"), client("b", "Bia"), client("c", "Caio"), client("d", "Duda")];
  const targets = { posts_fortes: 4, corte: 1000 };

  it("põe quem está atrás primeiro, depois quem não tem plano", () => {
    const rows = buildClientGoalRows(
      clients,
      [
        { client_id: "a", month: "2027-02-01", targets },
        { client_id: "b", month: "2027-02-01", targets },
        { client_id: "c", month: "2027-03-01", targets },
      ],
      [snap("a", "14"), snap("b", "14")],
      [post("a", "02", 5000), post("a", "03", 5000), post("a", "04", 5000), post("b", "02", 100)],
      "2027-02-14",
    );
    expect(rows.map((r) => [r.client.name, r.state])).toEqual([
      ["Bia", "atras"],
      ["Duda", "sem_plano"],
      ["Ana", "no_ritmo"],
      ["Caio", "a_comecar"],
    ]);
    expect(rows.find((r) => r.client.id === "a")?.goal).toMatchObject({ current: 3, target: 4 });
  });

  it("antes do mês começar, mostra o próximo plano", () => {
    const [row] = buildClientGoalRows([clients[0]], [{ client_id: "a", month: "2027-02-01", targets }], [], [], "2026-12-23");
    expect(row).toMatchObject({ state: "a_comecar", month: "2027-02-01" });
  });

  it("plano sem número nenhum não vira meta", () => {
    const [row] = buildClientGoalRows([clients[0]], [{ client_id: "a", month: "2027-02-01", targets: { corte: 1000 } }], [], [], "2026-12-23");
    expect(row.state).toBe("sem_meta");
  });
});

describe("buildGoalAlerts", () => {
  // meta de 10 no meio do mês: menos de 2,5 é grave, menos de 5 é atenção
  const goal = (current: number) => ({ target: 10, current, pace: 0.5, status: current >= 5 ? "no_ritmo" : "atras" });
  const row = (name: string, state: ClientGoalRow["state"], current: number | null = null) =>
    ({
      client: client(name, name),
      state,
      month: "2027-02-01",
      goal: current === null ? null : goal(current),
      goals: current === null ? [] : [{ ...goal(current), ...(state === "a_comecar" && { status: "a_comecar" }) }],
      supportBehind: 0,
    }) as ClientGoalRow;

  it("meta de apoio atrasada também entra, mesmo com a principal em dia", () => {
    const [alert] = buildGoalAlerts([{ ...row("apoio", "no_ritmo", 6), goals: [goal(6), goal(1)] } as ClientGoalRow]);
    expect(alert.level).toBe("grave");
  });

  it("mostra só o que falta, do mais grave ao mais leve", () => {
    const alerts = buildGoalAlerts([
      row("sem plano", "sem_plano"),
      row("pouco atrás", "atras", 4),
      row("em dia", "no_ritmo", 6),
      row("muito atrás", "atras", 1),
      row("futuro", "a_comecar", 0),
    ]);
    expect(alerts.map((a) => [a.client.name, a.level])).toEqual([
      ["muito atrás", "grave"],
      ["pouco atrás", "atencao"],
      ["sem plano", "sem_plano"],
    ]);
  });
});
