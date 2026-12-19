import { describe, expect, it } from "vitest";

import { contractProblems, contractVars, inWords, looksLikeCnpj, looksLikeCpf, moneyInWords, renderContract, type AgencyData, type ContractData } from "./contract";

const data: ContractData = {
  company: "Loja Exemplo Ltda", cnpj: "11.222.333/0001-81", address: "Rua das Flores, nº 10, Bairro Centro", cep: "00000-000", city: "Recife", uf: "pe",
  repName: "Maria Exemplo", repCpf: "529.982.247-25", repFemale: true, repAddress: "", email: "contato@exemplo.com", phone: "(00) 90000-0000",
  startDate: "2027-01-05", signDate: "", planName: "Básico", postsMin: 12, postsMax: 16, recordings: 1, months: 6, dueDay: 5,
  tiers: [{ installments: 3, value: 1500 }, { installments: 3, value: 1797 }],
};
const agency = { company: "AGÊNCIA", cnpj: "1", address: "Rua A", cep: "1", city: "Cidade", uf: "MA", repName: "Fulano", repCpf: "2", repFemale: false, pixKey: "chave", template: "", plan: data } as AgencyData;

describe("valores por extenso", () => {
  it("escreve como no contrato", () => {
    expect([9891, 1500, 4500, 1797, 5391].map(moneyInWords)).toEqual([
      "nove mil, oitocentos e noventa e um reais", "mil e quinhentos reais", "quatro mil e quinhentos reais",
      "mil, setecentos e noventa e sete reais", "cinco mil, trezentos e noventa e um reais",
    ]);
    expect(moneyInWords(100.5)).toBe("cem reais e cinquenta centavos");
    expect(inWords(2, true)).toBe("duas");
    expect(inWords(21)).toBe("vinte e um");
  });
});

describe("contas do contrato", () => {
  it("calcula total, meses, vencimentos, vigência e o exemplo de rescisão", () => {
    const vars = contractVars(data, agency);
    expect(vars.total).toBe("R$ 9.891,00 (nove mil, oitocentos e noventa e um reais)");
    expect(vars.faixas.split("\n")).toEqual([
      "- I. As 3 (três) primeiras parcelas, referentes aos meses de janeiro, fevereiro e março de 2027, no valor de R$ 1.500,00 (mil e quinhentos reais) cada, totalizando R$ 4.500,00 (quatro mil e quinhentos reais);",
      "- II. As 3 (três) últimas parcelas, referentes aos meses de abril, maio e junho de 2027, no valor de R$ 1.797,00 (mil, setecentos e noventa e sete reais) cada, totalizando R$ 5.391,00 (cinco mil, trezentos e noventa e um reais).",
    ]);
    expect(vars).toMatchObject({
      primeiro_vencimento: "05/01/2027", ultimo_vencimento: "05/06/2027", inicio: "05/01/2027", fim: "04/07/2027",
      exemplo_pagamento: "5 de março", exemplo_fim: "4 de abril", exemplo_seguinte: "5 de abril", data_contrato: "05 de janeiro de 2027",
      publicacoes: "De 12 (doze) a 16 (dezesseis) publicações", diarias: "1 (uma) diária", representante_inscrito: "inscrita",
    });
    expect(vars.representante_endereco).toBe(vars.endereco);
  });

  it("vencimento antes do início passa para o mês seguinte e atravessa o ano", () => {
    const vars = contractVars({ ...data, startDate: "2027-11-20", months: 2, dueDay: 5, tiers: [{ installments: 2, value: 10 }] }, agency);
    expect(vars.primeiro_vencimento).toBe("05/12/2027");
    expect(vars.faixas).toContain("dezembro de 2027 e janeiro de 2028");
  });

  it("aponta o que falta e parcelas que não fecham com a vigência", () => {
    expect(contractProblems(data)).toEqual([]);
    const problems = contractProblems({ ...data, cnpj: " ", months: 12 });
    expect(problems).toEqual(["Falta preencher: CNPJ.", "As parcelas somam 6, e a vigência é de 12 meses."]);
  });

  it("confere os dígitos de CPF e CNPJ", () => {
    expect([looksLikeCpf("529.982.247-25"), looksLikeCpf("529.982.247-24"), looksLikeCnpj("11.222.333/0001-81"), looksLikeCnpj("11.222.333/0001-80")]).toEqual([true, false, true, false]);
  });
});

describe("modelo", () => {
  it("troca os campos, separa os blocos e avisa de campo que não existe", () => {
    const { blocks, unknown } = renderContract("# T {{a}}\n\n## C\n- item\n___\n> fim\nTexto {{b}}", { a: "1" });
    expect(blocks.map((x) => [x.kind, x.text])).toEqual([["title", "T 1"], ["heading", "C"], ["item", "item"], ["line", ""], ["center", "fim"], ["text", "Texto {{b}}"]]);
    expect(unknown).toEqual(["b"]);
  });
});
