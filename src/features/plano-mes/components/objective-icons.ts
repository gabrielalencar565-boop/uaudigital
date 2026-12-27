import { Heart, Megaphone, MessageCircle, UserPlus } from "lucide-react";

import type { ObjectiveType } from "../lib/month-plan";

export const OBJECTIVE_ICONS: Record<ObjectiveType, typeof Heart> = { servico: Megaphone, contatos: MessageCircle, seguidores: UserPlus, engajar: Heart };
