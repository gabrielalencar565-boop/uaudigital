/**
 * Contrato do onboarding: campos do cliente + modelo de texto da agência → blocos prontos para o PDF.
 * O texto do modelo e os dados das partes vêm do banco; aqui ficam só as contas e a formatação.
 */

export type Tier = { installments: number; value: number };

export type PlanFields = {
  planName: string;
  postsMin: number;
  postsMax: number;
  recordings: number;
  months: number;
  dueDay: number;
  tiers: Tier[];
};

export type ClientFields = {
  company: string;
  cnpj: string;
  address: string;
  cep: string;
  city: string;
  uf: string;
  repName: string;
  repCpf: string;
  repFemale: boolean;
  /** vazio = o mesmo endereço da empresa */
  repAddress: string;
  email: string;
  phone: string;
  startDate: string;
  /** vazio = a data de início */
  signDate: string;
};

export type ContractData = ClientFields & PlanFields;

/** Contrato ainda sem os dados do cliente, já com o plano padrão. */
export const blankContract = (plan: PlanFields, startDate: string): ContractData => ({
  company: "", cnpj: "", address: "", cep: "", city: "", uf: "", repName: "", repCpf: "", repFemale: false, repAddress: "", email: "", phone: "",
  startDate, signDate: "", ...plan,
});

export type AgencyData = {
  company: string;
  cnpj: string;
  address: string;
  cep: string;
  city: string;
  uf: string;
  repName: string;
  repCpf: string;
  repFemale: boolean;
  pixKey: string;
  template: string;
  plan: PlanFields;
};

const UNITS = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const TENS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const HUNDREDS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Número por extenso (até 999.999.999); `feminine` para "uma diária", "duas parcelas". */
export function inWords(n: number, feminine = false): string {
  if (n >= 1_000_000) {
    const millions = Math.floor(n / 1_000_000);
    const rest = n % 1_000_000;
    const head = `${inWords(millions)} ${millions === 1 ? "milhão" : "milhões"}`;
    return rest ? `${head}${rest < 100 || rest % 100 === 0 ? " e " : ", "}${inWords(rest, feminine)}` : head;
  }
  if (n >= 1000) {
    const thousands = Math.floor(n / 1000);
    const rest = n % 1000;
    const head = thousands === 1 ? "mil" : `${inWords(thousands, feminine)} mil`;
    return rest ? `${head}${rest < 100 || rest % 100 === 0 ? " e " : ", "}${inWords(rest, feminine)}` : head;
  }
  if (n === 100) return "cem";
  if (n > 100) {
    const rest = n % 100;
    let head = HUNDREDS[Math.floor(n / 100)];
    if (feminine && n >= 200) head = head.replace(/os$/, "as");
    return rest ? `${head} e ${inWords(rest, feminine)}` : head;
  }
  if (n >= 20) return n % 10 ? `${TENS[Math.floor(n / 10)]} e ${inWords(n % 10, feminine)}` : TENS[n / 10];
  if (feminine && n === 1) return "uma";
  if (feminine && n === 2) return "duas";
  return UNITS[n];
}

export function money(value: number) {
  const [whole, cents] = value.toFixed(2).split(".");
  return `R$ ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${cents}`;
}

export function moneyInWords(value: number) {
  const total = Math.round(value * 100);
  const whole = Math.floor(total / 100);
  const cents = total % 100;
  const reais = whole ? `${inWords(whole)}${whole % 1_000_000 === 0 ? " de" : ""} ${whole === 1 ? "real" : "reais"}` : "";
  const coins = cents ? `${inWords(cents)} ${cents === 1 ? "centavo" : "centavos"}` : "";
  return [reais, coins].filter(Boolean).join(" e ") || "zero real";
}

const pad = (n: number) => String(n).padStart(2, "0");
const parts = (key: string) => key.split("-").map(Number) as [number, number, number];
const toKey = (date: Date) => date.toISOString().slice(0, 10);

/** Soma meses mantendo o dia; dia que não existe no mês vira o último dia dele. */
export function addMonths(key: string, months: number, day = parts(key)[2]) {
  const [y, m] = parts(key);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return toKey(new Date(Date.UTC(y, m - 1 + months, Math.min(day, last))));
}

const minusOneDay = (key: string) => toKey(new Date(Date.parse(`${key}T12:00:00Z`) - 86400000));
export const brDate = (key: string) => key.split("-").reverse().join("/");
const longDate = (key: string) => { const [y, m, d] = parts(key); return `${pad(d)} de ${MONTHS[m - 1]} de ${y}`; };
const dayMonth = (key: string) => { const [, m, d] = parts(key); return `${d} de ${MONTHS[m - 1]}`; };

const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`);

/** "janeiro, fevereiro e março de 2027", separando os anos quando atravessa a virada. */
function monthList(keys: string[]) {
  const years = [...new Set(keys.map((k) => parts(k)[0]))];
  return list(years.map((y) => `${list(keys.filter((k) => parts(k)[0] === y).map((k) => MONTHS[parts(k)[1] - 1]))} de ${y}`));
}

/** Vencimentos: o primeiro é o dia escolhido no mês de início (ou no seguinte, se já passou). */
export function dueDates(data: Pick<ContractData, "startDate" | "dueDay" | "months">) {
  const inStartMonth = addMonths(data.startDate, 0, data.dueDay);
  const offset = inStartMonth < data.startDate ? 1 : 0;
  return Array.from({ length: data.months }, (_, i) => addMonths(data.startDate, i + offset, data.dueDay));
}

export const contractTotal = (tiers: Tier[]) => tiers.reduce((sum, t) => sum + Math.round(t.value * 100) * t.installments, 0) / 100;
export const contractEnd = (startDate: string, months: number) => minusOneDay(addMonths(startDate, months));

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

function tierLines(data: ContractData) {
  const due = dueDates(data);
  let used = 0;
  return data.tiers.map((tier, i) => {
    const keys = due.slice(used, used + tier.installments);
    used += tier.installments;
    const n = tier.installments;
    const position = data.tiers.length === 1 ? "" : i === 0 ? "primeiras " : i === data.tiers.length - 1 ? "últimas " : "seguintes ";
    const lead = n === 1
      ? `A ${position.replace(/s $/, " ")}parcela, referente ao mês de ${monthList(keys)}, no valor de ${money(tier.value)} (${moneyInWords(tier.value)})`
      : `As ${n} (${inWords(n, true)}) ${position}parcelas, referentes aos meses de ${monthList(keys)}, no valor de ${money(tier.value)} (${moneyInWords(tier.value)}) cada, totalizando ${money(tier.value * n)} (${moneyInWords(tier.value * n)})`;
    return `- ${ROMAN[i]}. ${lead}${i === data.tiers.length - 1 ? "." : ";"}`;
  }).join("\n");
}

const count = (n: number, singular: string, plural: string, feminine = false) => `${n} (${inWords(n, feminine)}) ${n === 1 ? singular : plural}`;

/** O que impede de gerar o contrato, em frases para mostrar na tela. */
export function contractProblems(data: ContractData): string[] {
  const problems: string[] = [];
  const required: [keyof ClientFields, string][] = [
    ["company", "Razão social"], ["cnpj", "CNPJ"], ["address", "Endereço"], ["cep", "CEP"], ["city", "Cidade"], ["uf", "UF"],
    ["repName", "Nome do representante"], ["repCpf", "CPF do representante"], ["email", "E-mail"], ["phone", "Telefone"], ["startDate", "Data de início"],
  ];
  const missing = required.filter(([key]) => !String(data[key]).trim()).map(([, label]) => label);
  if (missing.length) problems.push(`Falta preencher: ${list(missing)}.`);
  if (!data.planName.trim()) problems.push("Informe o nome do plano.");
  if (!(data.months >= 1 && data.months <= 60)) problems.push("A vigência deve ser de 1 a 60 meses.");
  if (!(data.dueDay >= 1 && data.dueDay <= 31)) problems.push("O dia de vencimento deve ser de 1 a 31.");
  const installments = data.tiers.reduce((sum, t) => sum + t.installments, 0);
  if (installments !== data.months) problems.push(`As parcelas somam ${installments}, e a vigência é de ${data.months} meses.`);
  if (data.tiers.some((t) => !(t.value > 0) || !(t.installments >= 1))) problems.push("Preencha a quantidade e o valor de cada faixa de parcelas.");
  return problems;
}

export function contractVars(data: ContractData, agency: AgencyData): Record<string, string> {
  const due = dueDates(data);
  // o exemplo de rescisão usa o 3º vencimento (ou o último, em contratos curtos)
  const example = due[Math.min(2, due.length - 1)];
  const person = (female: boolean) => ({ inscrito: female ? "inscrita" : "inscrito", domiciliado: female ? "domiciliada" : "domiciliado" });
  const rep = person(data.repFemale);
  const address = `${data.address.trim()}, CEP ${data.cep.trim()}, no município de ${data.city.trim()} – ${data.uf.trim().toUpperCase()}`;
  return {
    empresa: data.company.trim().toUpperCase(),
    cnpj: data.cnpj.trim(),
    endereco: address,
    representante: data.repName.trim().toUpperCase(),
    representante_nome: data.repName.trim(),
    representante_inscrito: rep.inscrito,
    representante_domiciliado: rep.domiciliado,
    representante_cpf: data.repCpf.trim(),
    representante_endereco: data.repAddress.trim() || address,
    email: data.email.trim(),
    telefone: data.phone.trim(),
    agencia: agency.company,
    agencia_cnpj: agency.cnpj,
    agencia_endereco: `${agency.address}, CEP ${agency.cep}, no município de ${agency.city} – ${agency.uf}`,
    agencia_representante: agency.repName,
    agencia_inscrito: person(agency.repFemale).inscrito,
    agencia_cpf: agency.repCpf,
    agencia_cidade: `${agency.city} – ${agency.uf}`,
    pix: agency.pixKey,
    plano: data.planName.trim(),
    publicacoes: data.postsMin === data.postsMax
      ? count(data.postsMax, "publicação", "publicações", true)
      : `De ${data.postsMin} (${inWords(data.postsMin, true)}) a ${data.postsMax} (${inWords(data.postsMax, true)}) publicações`,
    diarias: count(data.recordings, "diária", "diárias", true),
    vigencia: count(data.months, "mês", "meses"),
    total: `${money(contractTotal(data.tiers))} (${moneyInWords(contractTotal(data.tiers))})`,
    quantidade_parcelas: count(data.months, "parcela mensal", "parcelas mensais e sucessivas", true),
    faixas: tierLines(data),
    dia_vencimento: `${data.dueDay} (${inWords(data.dueDay)})`,
    primeiro_vencimento: brDate(due[0]),
    ultimo_vencimento: brDate(due[due.length - 1]),
    inicio: brDate(data.startDate),
    fim: brDate(contractEnd(data.startDate, data.months)),
    exemplo_pagamento: dayMonth(example),
    exemplo_fim: dayMonth(minusOneDay(addMonths(example, 1))),
    exemplo_seguinte: dayMonth(addMonths(example, 1)),
    data_contrato: longDate(data.signDate || data.startDate),
  };
}

export type BlockKind = "title" | "heading" | "text" | "item" | "center" | "line";
export type Block = { kind: BlockKind; text: string };

const MARKS: [string, BlockKind][] = [["# ", "title"], ["## ", "heading"], ["- ", "item"], ["> ", "center"]];

/**
 * Modelo em texto simples, uma linha por parágrafo: "# " título, "## " cláusula, "- " item,
 * "> " centralizado, "___" linha de assinatura, **negrito** e {{campo}}.
 */
export function renderContract(template: string, vars: Record<string, string>): { blocks: Block[]; unknown: string[] } {
  const unknown = new Set<string>();
  const filled = template.replace(/\{\{\s*(\w+)\s*\}\}/g, (whole, key: string) => {
    if (key in vars) return vars[key];
    unknown.add(key);
    return whole;
  });
  const blocks = filled.split("\n").map((l) => l.trim()).filter(Boolean).map((l): Block => {
    if (l === "___") return { kind: "line", text: "" };
    const mark = MARKS.find(([prefix]) => l.startsWith(prefix));
    return mark ? { kind: mark[1], text: l.slice(mark[0].length) } : { kind: "text", text: l };
  });
  return { blocks, unknown: [...unknown] };
}

// verificação dos dígitos: só avisa, não trava (CNPJ com letras existe desde 2026)
function checkDigits(digits: string, size: number, weights: (length: number) => number[]) {
  if (digits.length !== size || /^(\d)\1+$/.test(digits)) return false;
  return [size - 2, size - 1].every((length) => {
    const sum = weights(length).reduce((acc, w, i) => acc + w * Number(digits[i]), 0);
    const rest = (sum * 10) % 11 % 10;
    return rest === Number(digits[length]);
  });
}
export const looksLikeCpf = (text: string) => checkDigits(text.replace(/\D/g, ""), 11, (n) => Array.from({ length: n }, (_, i) => n + 1 - i));
export const looksLikeCnpj = (text: string) =>
  /[A-Za-z]/.test(text.replace(/[.\-/\s]/g, "")) || checkDigits(text.replace(/\D/g, ""), 14, (n) => Array.from({ length: n }, (_, i) => ((n - 1 - i) % 8) + 2));
