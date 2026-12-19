import { contractVars, renderContract, type AgencyData, type ContractData } from "./contract";

/** O PDF pronto, com o nome do cliente no arquivo. O gerador de PDF só é baixado quando precisa. */
export async function contractFile(data: ContractData, agency: AgencyData): Promise<File> {
  const { blocks, unknown } = renderContract(agency.template, contractVars(data, agency));
  if (unknown.length) throw new Error(`O modelo tem campos que não existem: ${unknown.join(", ")}.`);
  const { contractPdf } = await import("./contract-pdf");
  const name = data.company.trim().replace(/[\\/:*?"<>|]+/g, " ");
  return new File([contractPdf(blocks).output("blob")], `Contrato - ${name}.pdf`, { type: "application/pdf" });
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(url);
}
