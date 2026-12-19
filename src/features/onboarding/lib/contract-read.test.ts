import { describe, expect, it } from "vitest";

import { readContract, readMissing } from "./contract-read";

// dados inventados, na mesma redação do contrato
const text = `IDENTIFICAÇÃO DAS PARTES CONTRATANTE: LOJA EXEMPLO LTDA, pessoa jurídica de direito privado, inscrita no CNPJ
nº 11.222.333/0001-81, com sede na Rua das Flores, nº 10, Bairro Centro, CEP 00000-000, no município de Recife – PE,
neste ato representada por MARIA EXEMPLO DA SILVA, inscrita no CPF nº 529.982.247-25, residente e domiciliada na Rua das Flores,
nº 10, Bairro Centro, CEP 00000-000, no município de Recife – PE, e-mail: contato@exemplo.com, telefone/WhatsApp: (00) 90000-0000.
CONTRATADA: AGÊNCIA LTDA, inscrita no CNPJ nº 99.999.999/0001-99.
1.1 ... conforme o plano UAU Start. 2.2 II. De 12 (doze) a 16 (dezesseis) publicações; III. 1 (uma) diária de gravação, nos termos.
6.1 Pela prestação, a CONTRATANTE pagará, durante os 6 (seis) meses, o valor total de R$ 9.891,00, dividido em 6 (seis) parcelas
mensais, da seguinte forma: I. As 3 (três) primeiras parcelas, referentes aos meses de janeiro, fevereiro e março de 2027, no valor
de R$ 1.500,00 (mil e quinhentos reais) cada, totalizando R$ 4.500,00; II. As 3 (três) últimas parcelas, referentes aos meses de
abril, maio e junho de 2027, no valor de R$ 1.797,00 (mil) cada, totalizando R$ 5.391,00.
6.2 As parcelas vencerão todo dia 5 (cinco) de cada mês. 11.1 vigência de 6 (seis) meses, contados a partir de 05/01/2027, com término.
Recife – PE, 20 de dezembro de 2026. CONTRATANTE`;

describe("ler o contrato anexado", () => {
  it("preenche os campos do cliente, do plano e do pagamento", () => {
    expect(readContract(text)).toEqual({
      company: "LOJA EXEMPLO LTDA", cnpj: "11.222.333/0001-81", address: "Rua das Flores, nº 10, Bairro Centro", cep: "00000-000", city: "Recife", uf: "PE",
      repName: "MARIA EXEMPLO DA SILVA", repFemale: true, repCpf: "529.982.247-25", repAddress: "", email: "contato@exemplo.com", phone: "(00) 90000-0000",
      planName: "UAU Start", postsMin: 12, postsMax: 16, recordings: 1, months: 6, dueDay: 5, startDate: "2027-01-05", signDate: "2026-12-20",
      tiers: [{ installments: 3, value: 1500 }, { installments: 3, value: 1797 }],
    });
  });

  it("outro documento não preenche nada", () => {
    expect(readContract("Recibo de pagamento referente a serviços.")).toEqual({});
  });

  it("diz o que o arquivo não traz", () => {
    expect(readMissing(readContract(text))).toEqual([]);
    const semPlano = text.replace("conforme o plano UAU Start.", "").replace(/III\. 1 \(uma\) diária[^.]*\./, "");
    expect(readMissing(readContract(semPlano))).toEqual(["nome do plano", "diárias"]);
  });
});
