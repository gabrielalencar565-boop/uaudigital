export type IgMatchMode = "contains" | "exact";

export interface IgAutomation {
  id: string;
  client_id: string;
  name: string;
  active: boolean;
  media_id: string | null;
  media_label: string;
  keywords: string[];
  match_mode: IgMatchMode;
  public_replies: string[];
  dm_text: string;
  dm_button_label: string;
  require_follow: boolean;
  not_following_text: string;
  not_following_button_label: string;
  final_text: string;
  final_link: string;
  final_link_label: string;
  runs: number;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
}

export type IgLogStatus = "comment_received" | "dm_sent" | "button_clicked" | "not_following" | "link_sent" | "failed";

export interface IgLogEntry {
  id: string;
  automation_id: string;
  ig_user_id: string;
  ig_username: string | null;
  comment_text: string | null;
  status: IgLogStatus;
  error: string | null;
  created_at: string;
}

export const LOG_STATUS_LABEL: Record<IgLogStatus, string> = {
  comment_received: "Comentário recebido",
  dm_sent: "DM enviada",
  button_clicked: "Clicou no botão",
  not_following: "Ainda não segue",
  link_sent: "Link enviado",
  failed: "Falhou",
};

export const NEW_AUTOMATION_DEFAULTS = {
  name: "Nova automação",
  keywords: [] as string[],
  public_replies: ["Te enviei no direct! 📩", "Olha seu direct 👀"],
  dm_text: "Oi! Vi seu comentário 💛 Toca no botão abaixo que eu te mando o link.",
};

/** Mesma regra que o recebedor de webhook vai usar: ignora maiúsculas e acentos. */
export function normalize(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

export function matchesKeyword(comment: string, keywords: string[], mode: IgMatchMode): boolean {
  const c = normalize(comment);
  return keywords.some((k) => {
    const kw = normalize(k);
    if (!kw) return false;
    return mode === "exact" ? c === kw : c.includes(kw);
  });
}
