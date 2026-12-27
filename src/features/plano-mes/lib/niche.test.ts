import { describe, expect, it } from "vitest";
import { guessNiche, referenceLinks } from "./niche";

describe("guessNiche", () => {
  it("usa as legendas quando o nome não diz o ramo", () => {
    expect(guessNiche("Sorriso Center", ["Seu sorriso merece", "Dente sensível?", "Clareamento dental"])).toBe("odontologia");
  });
  it("o nome vale mais que as legendas", () => {
    expect(guessNiche("Ótica Mateus", ["sorriso", "sorriso", "sorriso"])).toBe("ótica");
  });
  it("não chuta com pouca pista", () => {
    expect(guessNiche("Laylla", ["Que dia lindo", "Um sorriso", null])).toBe("");
  });
});

describe("referenceLinks", () => {
  it("monta a hashtag sem espaço nem acento", () => {
    expect(referenceLinks("construção civil")[0].url).toBe("https://www.instagram.com/explore/tags/construcaocivil/");
  });
});
