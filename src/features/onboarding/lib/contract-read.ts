/**
 * Lê o texto de um contrato no modelo da agência e devolve os campos que der para reconhecer.
 * O que não for encontrado fica de fora: o formulário continua com o que já tinha.
 */
import type { ContractData, Tier } from "./contract";

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

const number = (text: string) => Number(text.replace(/\./g, "").replace(",", "."));
const isoDate = (br: string) => br.split("/").reverse().join("-");

export function readContract(raw: string): Partial<ContractData> {
  const text = raw.replace(/\s+/g, " ").replace(/ ([,.;:])/g, "$1");
  const found: Partial<ContractData> = {};
  const take = (source: string, pattern: RegExp) => source.match(pattern)?.[1]?.trim();
  const put = <K extends keyof ContractData>(key: K, value: ContractData[K] | undefined) => {
    if (value !== undefined && value !== "" && value !== 0) found[key] = value;
  };

  const start = text.search(/CONTRATANTE\s*:/);
  const end = text.search(/CONTRATADA\s*:/);
  // o trecho do cliente vai até começar o da agência, para não pegar o CNPJ errado
  const client = start >= 0 && end > start ? text.slice(start, end) : "";
  if (client) {
    put("company", take(client, /CONTRATANTE\s*:\s*(.+?),\s*(?:pessoa|inscrit|brasileir|com sede|portador)/i));
    put("cnpj", take(client, /CNPJ\s*(?:sob\s*o\s*)?(?:n[º°o.]*)?\s*(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/i));
    const seat = client.match(/com sede (?:na|no|à|em)\s+(.+?),\s*CEP\s*(\d{2}\.?\d{3}-?\d{3}),?\s*no munic[ií]pio de\s+(.+?)\s*[–—/-]\s*([A-Z]{2})\b/i);
    if (seat) {
      put("address", seat[1].trim());
      put("cep", seat[2]);
      put("city", seat[3].trim());
      put("uf", seat[4].toUpperCase());
    }
    const rep = client.match(/representad[ao] (?:neste ato )?por\s+(.+?),\s*(?:\w+,\s*)*?(inscrit[oa])/i);
    if (rep) {
      put("repName", rep[1].trim());
      found.repFemale = /a$/i.test(rep[2]);
    }
    put("repCpf", take(client, /CPF\s*(?:sob\s*o\s*)?(?:n[º°o.]*)?\s*(\d{3}\.?\d{3}\.?\d{3}-?\d{2})/i));
    const home = take(client, /residente e domiciliad[oa] (?:na|no|à|em)\s+(.+?),\s*(?:e-?mail|telefone)/i);
    // o mesmo endereço da empresa fica em branco, como no formulário
    if (home) found.repAddress = found.address && home.startsWith(found.address) ? "" : home;
    put("email", take(client, /([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/));
    put("phone", take(client, /(?:telefone|whatsapp)[^:]{0,20}:\s*(\+?[\d(][\d() .-]{7,18}\d)/i));
  }

  put("planName", take(text, /conforme o plano\s+(.+?)\.(?:\s|$)/i));
  const posts = text.match(/De (\d+) \([^)]*\) a (\d+) \([^)]*\) publica/i);
  const single = take(text, /(\d+) \([^)]*\) publica/i);
  put("postsMin", Number(posts?.[1] ?? single ?? 0));
  put("postsMax", Number(posts?.[2] ?? single ?? 0));
  put("recordings", Number(take(text, /(\d+) \([^)]*\) di[áa]rias? de grava/i) ?? 0));
  put("months", Number(take(text, /vig[êe]ncia de (\d+)\s*\(/i) ?? take(text, /durante os (\d+)\s*\(/i) ?? 0));
  put("dueDay", Number(take(text, /todo dia (\d{1,2})\b/i) ?? 0));
  const from = take(text, /contados a partir de (\d{2}\/\d{2}\/\d{4})/i);
  if (from) found.startDate = isoDate(from);

  const tiers: Tier[] = [];
  const list = text.split(/da seguinte forma\s*:/i)[1]?.split(/\b6\.2\b/)[0];
  if (list) {
    for (const m of list.matchAll(/(?:\bAs (\d+)\b|\bA\b)[^;]*?parcelas?\b[^;]*?no valor de R\$\s*([\d.]+,\d{2})/g)) {
      tiers.push({ installments: Number(m[1] ?? 1), value: number(m[2]) });
    }
  }
  if (!tiers.length) {
    const flat = text.match(/(\d+) \([^)]*\) parcelas[^.;]*? de R\$\s*([\d.]+,\d{2})/i);
    if (flat) tiers.push({ installments: Number(flat[1]), value: number(flat[2]) });
  }
  if (tiers.length) found.tiers = tiers;

  // a data do rodapé é a última escrita por extenso
  const dates = [...text.matchAll(new RegExp(`(\\d{1,2}) de (${MONTHS.join("|")}) de (\\d{4})`, "gi"))];
  const last = dates[dates.length - 1];
  if (last) {
    const signed = `${last[3]}-${String(MONTHS.indexOf(last[2].toLowerCase()) + 1).padStart(2, "0")}-${last[1].padStart(2, "0")}`;
    found.signDate = signed === found.startDate ? "" : signed;
  }
  return found;
}

/** Quantos campos do cliente e do plano vieram, para dizer se a leitura serviu. */
export const readCount = (found: Partial<ContractData>) => Object.values(found).filter((v) => v !== "" && v !== false).length;

const LABELS: [keyof ContractData, string][] = [
  ["company", "razão social"], ["cnpj", "CNPJ"], ["address", "endereço"], ["repName", "nome de quem assina"], ["repCpf", "CPF"], ["email", "e-mail"], ["phone", "telefone"],
  ["planName", "nome do plano"], ["postsMax", "publicações"], ["recordings", "diárias"], ["months", "vigência"], ["dueDay", "dia de vencimento"], ["startDate", "data de início"], ["tiers", "valores"],
];

/** Os campos que o arquivo não traz, pelo nome que aparece na tela. */
export const readMissing = (found: Partial<ContractData>) => LABELS.filter(([key]) => !(key in found)).map(([, label]) => label);
