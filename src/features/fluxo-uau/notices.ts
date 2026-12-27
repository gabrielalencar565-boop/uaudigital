import { addDays, format, subDays } from "date-fns";

import { businessDaysOfWeek, fixedDeadline, isBusinessDay, previousBusinessDay, weekOfDay } from "./calendar";
import { FLUXO_CONFIG } from "./config";

export type Sector = "social" | "video" | "design" | "gestao" | "geral";
export type NoticeLevel = "grave" | "atrasado" | "atencao";
export type NoticeIcon = "planejamento" | "aprovacao" | "falha" | "buraco" | "agendar" | "captacao" | "edicao" | "design" | "magic" | "tarefa" | "ajuste" | "pessoa" | "instagram" | "contrato" | "feriado";

export type Notice = {
  id: string;
  sector: Sector;
  level: NoticeLevel;
  icon: NoticeIcon;
  title: string;
  message: string;
  /** Número grande do cartão e o texto ao lado dele. */
  figure?: { value: string; label: string };
  /** Clientes envolvidos, mostrados em bolinhas. */
  who?: string[];
  /** Trechos do que cada cliente escreveu. */
  previews?: { who: string; post: string; text: string }[];
  /** Linhas extras mostradas na lista completa. */
  details?: string[];
  /** Rota que abre o assunto. */
  to?: string;
};

const RANK: Record<NoticeLevel, number> = { grave: 3, atrasado: 2, atencao: 1 };
export const byUrgency = (list: Notice[]) => [...list].sort((a, b) => RANK[b.level] - RANK[a.level]);

const key = (date: Date) => format(date, "yyyy-MM-dd");
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const figure = (n: number, one: string, many: string) => ({ value: String(n), label: n === 1 ? one : many });
const names = (list: string[]) => (list.length > 2 ? `${list.slice(0, 2).join(", ")} e mais ${list.length - 2}` : list.join(" e "));

/** N dias úteis antes da data. */
function businessDaysBefore(date: Date, n: number): Date {
  let day = date;
  for (let i = 0; i < n; i++) day = previousBusinessDay(subDays(day, 1));
  return day;
}

type Stage = { done: number; total: number; pct: number };

/** Prazos do ciclo do Magic: só valem quando o ciclo é o do mês em que se está. */
export function deadlineNotices(input: {
  today: Date;
  magicDay: number;
  overallPct: number;
  stages: Record<"captacao" | "edicao_videos" | "design" | "agendamento", Stage>;
}): Notice[] {
  const date = previousBusinessDay(input.today);
  const year = date.getFullYear();
  const month0 = date.getMonth();
  const at = (day: number) => fixedDeadline(year, month0, day);
  const out: Notice[] = [];
  const clients = (s: Stage) => `${s.done} de ${s.total} clientes`;

  // prazo fixo: avisa antes (atenção) e depois vira grave
  const deadline = (id: "captacao" | "edicao_videos" | "agendamento", sector: Sector, icon: NoticeIcon, label: string, warn: Date, due: Date) => {
    const stage = input.stages[id];
    if (!stage.total || stage.pct >= 100 || date < warn) return;
    const late = date >= due;
    out.push({ id, sector, icon, level: late ? "grave" : "atencao", title: label, to: "/magic-number", figure: figure(stage.total - stage.done, `cliente falta em ${label.toLowerCase()} (dia ${due.getDate()})`, `clientes faltam em ${label.toLowerCase()} (dia ${due.getDate()})`), message: late ? `${label} não fechou: ${clients(stage)}. Prazo era dia ${due.getDate()}.` : `${label}: ${clients(stage)}. Prazo dia ${due.getDate()}.` });
  };
  deadline("captacao", "video", "captacao", "Captação", at(15), at(18));
  deadline("edicao_videos", "video", "edicao", "Edição de vídeo", businessDaysBefore(at(24), 2), at(24));
  deadline("agendamento", "social", "agendar", "Agendamento", businessDaysBefore(at(26), 2), at(26));

  // design: 25, 50, 75 e 100% nas semanas 1 a 4
  const design = input.stages.design;
  const due = at(24);
  if (design.total && design.pct < 100) {
    const week = weekOfDay(date.getDate());
    const target = (w: number) => Math.min(100, w * 25);
    const base = { id: "design", sector: "design" as const, icon: "design" as const, title: "Design", to: "/magic-number", figure: { value: `${design.pct}%`, label: `do design feito (prazo dia ${due.getDate()})` } };
    const useful = week <= 5 ? businessDaysOfWeek(year, month0, week) : [];
    if (date >= due) out.push({ ...base, level: "grave", message: `Design não fechou: ${design.pct}% feito. Prazo era dia ${due.getDate()}.` });
    else if (week > 1 && design.pct < target(week - 1)) out.push({ ...base, level: "atrasado", message: `Design em ${design.pct}%. A semana ${week - 1} pedia ${target(week - 1)}%.` });
    else if (date.getDate() >= (useful[useful.length - 2] ?? 32) && design.pct < target(week)) out.push({ ...base, level: "atencao", message: `Design em ${design.pct}%. A semana ${week} pede ${target(week)}%.` });
  }

  const magic = at(input.magicDay);
  if (input.overallPct < 100 && date >= businessDaysBefore(magic, 1)) {
    out.push({ id: "magic", sector: "geral", icon: "magic", level: date >= magic ? "grave" : "atencao", title: "Magic Number", to: "/magic-number", figure: { value: `${input.overallPct}%`, label: `do Magic Number (Dia D ${format(magic, "dd/MM")})` }, message: `Magic Number em ${input.overallPct}%. Dia D é ${format(magic, "dd/MM")}.` });
  }
  return out;
}

export type Publication = { client_id: string; publish_date: string; status: string; instagram_status: string | null; title?: string | null; client_feedback?: string | null };

/** Aprovação, falha de publicação e buraco no calendário dos clientes informados. */
export function publicationNotices(today: Date, publications: Publication[], clients: Map<string, string>): Notice[] {
  const mine = publications.filter((p) => clients.has(p.client_id));
  const now = key(today);
  const who = (list: Publication[]) => [...new Set(list.map((p) => clients.get(p.client_id)!))];
  const open = (p: Publication) => p.instagram_status !== "published";
  const out: Notice[] = [];
  const add = (notice: Omit<Notice, "sector" | "to">) => out.push({ ...notice, sector: "social", to: "/calendario-editorial" });

  const failed = mine.filter((p) => p.instagram_status === "failed" && p.publish_date >= key(subDays(today, 3)) && p.publish_date <= now);
  if (failed.length) add({ id: "falha", icon: "falha", level: "grave", title: "Falhou ao publicar", figure: figure(failed.length, "post falhou ao publicar", "posts falharam ao publicar"), who: who(failed), message: `${plural(failed.length, "post falhou", "posts falharam")} ao publicar: ${names(who(failed))}.`, details: who(failed) });

  const waiting = mine.filter((p) => open(p) && p.status === "aguardando_aprovacao" && p.publish_date >= now && p.publish_date <= key(addDays(today, 3)));
  if (waiting.length) {
    const urgent = waiting.some((p) => p.publish_date <= key(addDays(today, 1)));
    add({ id: "aprovacao", icon: "aprovacao", level: urgent ? "atrasado" : "atencao", title: "Aprovação travada", figure: figure(waiting.length, "post sai em até 3 dias sem aprovação", "posts saem em até 3 dias sem aprovação"), who: who(waiting), message: `${plural(waiting.length, "post sai", "posts saem")} em até 3 dias sem aprovação: ${names(who(waiting))}.`, details: who(waiting) });
  }

  const changes = mine.filter((p) => open(p) && p.status === "alteracao_solicitada" && p.publish_date >= now);
  if (changes.length) add({ id: "alteracao", icon: "ajuste", level: "atencao", title: "Cliente pediu alteração", figure: figure(changes.length, "post com alteração pedida pelo cliente", "posts com alteração pedida pelo cliente"), who: who(changes), previews: changes.map((p) => ({ who: clients.get(p.client_id)!, post: p.title?.trim() || "Post", text: p.client_feedback?.trim() || "Sem texto: veja no calendário." })), message: `Cliente pediu alteração em ${plural(changes.length, "post", "posts")}: ${names(who(changes))}.`, details: who(changes) });

  // quem usa o calendário (teve post no último mês) e não tem nada nos próximos 5 dias
  const active = new Set(mine.filter((p) => p.publish_date >= key(subDays(today, 30))).map((p) => p.client_id));
  const covered = new Set(mine.filter((p) => p.publish_date >= now && p.publish_date <= key(addDays(today, 4))).map((p) => p.client_id));
  const empty = [...active].filter((id) => !covered.has(id)).map((id) => clients.get(id)!);
  if (empty.length) add({ id: "buraco", icon: "buraco", level: "atencao", title: "Calendário com buraco", figure: figure(empty.length, "cliente sem nada agendado nos próximos 5 dias", "clientes sem nada agendado nos próximos 5 dias"), who: empty, message: `Sem nada agendado nos próximos 5 dias: ${names(empty)}.`, details: empty });
  return out;
}

export type OpenTask = { stage_current: string; due_date: string | null; assignee_id: string | null };

/** Tarefas em aberto de uma pessoa: vencidas, devolvidas para ajuste e dia sobrecarregado. */
export function taskNotices(today: Date, tasks: OpenTask[], userId: string, sector: Sector): Notice[] {
  const mine = tasks.filter((t) => t.assignee_id === userId);
  const now = key(today);
  const out: Notice[] = [];
  const add = (notice: Omit<Notice, "sector" | "to">) => out.push({ ...notice, sector, to: "/pauta" });

  const late = mine.filter((t) => t.due_date && t.due_date.slice(0, 10) < now);
  if (late.length) add({ id: "vencidas", icon: "tarefa", level: "atrasado", title: "Tarefas vencidas", figure: figure(late.length, "tarefa sua vencida", "tarefas suas vencidas"), message: `Você tem ${plural(late.length, "tarefa vencida", "tarefas vencidas")}.` });

  const back = mine.filter((t) => t.stage_current === "alteracoes");
  if (back.length) add({ id: "ajustes", icon: "ajuste", level: "atencao", title: "Voltou para ajuste", figure: figure(back.length, "entrega voltou para você", "entregas voltaram para você"), message: `${plural(back.length, "entrega voltou", "entregas voltaram")} para você.` });

  const perDay = new Map<string, number>();
  for (const t of mine) {
    const day = t.due_date?.slice(0, 10);
    if (day && day >= now && day <= key(addDays(today, 6))) perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }
  const heavy = [...perDay].filter(([, n]) => n >= FLUXO_CONFIG.diaCheio).sort()[0];
  if (heavy) add({ id: "carga", icon: "pessoa", level: "atencao", title: "Dia cheio", figure: { value: String(heavy[1]), label: `entregas suas vencem em ${heavy[0].slice(8)}/${heavy[0].slice(5, 7)}` }, message: `${heavy[1]} entregas suas vencem em ${heavy[0].slice(8)}/${heavy[0].slice(5, 7)}.` });
  return out;
}

/** Feriado em dia de semana nos próximos 4 dias. */
export function holidayNotice(today: Date): Notice[] {
  for (let i = 1; i <= 4; i++) {
    const day = addDays(today, i);
    if (day.getDay() !== 0 && day.getDay() !== 6 && !isBusinessDay(day)) {
      return [{ id: "feriado", sector: "geral", icon: "feriado", level: "atencao", title: "Feriado chegando", message: `Dia ${format(day, "dd/MM")} não tem expediente: antecipe o que vence nele.` }];
    }
  }
  return [];
}
