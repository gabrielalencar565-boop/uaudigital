import { describe, expect, it } from "vitest";
import { myClientIds } from "./my-clients";

const squads = [{ id: "atlas", leader_id: "ana" }, { id: "valhalla", leader_id: null }];
const members = [{ squad_id: "atlas", user_id: "bia" }, { squad_id: "valhalla", user_id: "bia" }];
const links = [
  { squad_id: "atlas", client_id: "c1" },
  { squad_id: "valhalla", client_id: "c2" },
  { squad_id: "valhalla", client_id: "c1" },
  { squad_id: "atlas", client_id: "inativo" },
];
const active = ["c1", "c2", "c3"];

describe("myClientIds", () => {
  it("junta os clientes dos squads em que a pessoa está, sem repetir nem trazer inativo", () => {
    expect(myClientIds("bia", active, squads, members, links)).toEqual(["c1", "c2"]);
  });

  it("conta quem só é líder do squad", () => {
    expect(myClientIds("ana", active, squads, members, links)).toEqual(["c1"]);
  });

  it("fica vazio sem pessoa ou sem squad", () => {
    expect(myClientIds(null, active, squads, members, links)).toEqual([]);
    expect(myClientIds("caio", active, squads, members, links)).toEqual([]);
  });
});
