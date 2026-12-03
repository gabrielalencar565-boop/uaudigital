import type { IgAutomation } from "./types";

export type IgTemplatePatch = Pick<IgAutomation,
  "name" | "keywords" | "match_mode" | "public_replies" | "dm_text" | "dm_button_label" | "require_follow" |
  "not_following_text" | "not_following_button_label" | "final_text" | "final_link_label">;

export interface IgTemplate {
  key: string;
  title: string;
  description: string;
  popular?: boolean;
  tags: string[];
  patch: IgTemplatePatch;
}

const NOT_FOLLOWING = "Parece que você ainda não me segue 🙈 Segue o perfil e toca no botão de novo que eu libero!";

export const IG_TEMPLATES: IgTemplate[] = [
  {
    key: "link-por-dm",
    title: "Enviar links automaticamente por DM",
    description: "Envie um link sempre que alguém comentar em uma publicação ou reel.",
    popular: true,
    tags: ["Direcionar tráfego"],
    patch: {
      name: "Link por DM",
      keywords: ["link", "quero"],
      match_mode: "contains",
      public_replies: ["Te enviei no direct! 📩", "Olha seu direct 👀", "Mandei por mensagem 💌"],
      dm_text: "Oi! Vi seu comentário 💛 Toca no botão abaixo que eu te mando o link.",
      dm_button_label: "Quero o link",
      require_follow: false,
      not_following_text: NOT_FOLLOWING,
      not_following_button_label: "Já te segui",
      final_text: "Aqui está! 👇",
      final_link_label: "Acessar",
    },
  },
  {
    key: "mais-seguidores",
    title: "Aumente seus seguidores com comentários",
    description: "Só libera o link para quem segue o perfil. Quem ainda não segue recebe um convite pra seguir.",
    popular: true,
    tags: ["Aumente seus seguidores", "Engaje seu público"],
    patch: {
      name: "Link só para seguidores",
      keywords: ["quero", "eu quero"],
      match_mode: "contains",
      public_replies: ["Te enviei no direct! 📩", "Confere seu direct 👀"],
      dm_text: "Oi! Que bom que você se interessou 💛 Toca no botão abaixo e eu libero o link pra você.",
      dm_button_label: "Liberar o link",
      require_follow: true,
      not_following_text: NOT_FOLLOWING,
      not_following_button_label: "Já te segui",
      final_text: "Valeu por seguir! Aqui está o que você pediu 👇",
      final_link_label: "Acessar",
    },
  },
  {
    key: "material-gratuito",
    title: "Material gratuito (só para seguidores)",
    description: "Entregue um e-book, aula ou lista em troca do comentário e do follow.",
    tags: ["Aumente seus seguidores", "Direcionar tráfego"],
    patch: {
      name: "Material gratuito",
      keywords: ["material", "ebook", "quero o material"],
      match_mode: "contains",
      public_replies: ["Enviei o material no seu direct! 📚", "Olha seu direct, mandei por lá 👀"],
      dm_text: "Oi! Seu material está pronto 🎁 Toca no botão abaixo pra receber.",
      dm_button_label: "Receber material",
      require_follow: true,
      not_following_text: NOT_FOLLOWING,
      not_following_button_label: "Já te segui",
      final_text: "Aqui está o seu material 🎁",
      final_link_label: "Baixar material",
    },
  },
  {
    key: "link-produto",
    title: "Enviar link de produto ou oferta",
    description: "Quem comenta o código recebe o link direto da oferta ou do WhatsApp de vendas.",
    tags: ["Direcionar tráfego"],
    patch: {
      name: "Link de produto",
      keywords: ["eu quero", "preço", "comprar"],
      match_mode: "contains",
      public_replies: ["Te chamei no direct com todos os detalhes! 🛍️", "Olha seu direct 👀"],
      dm_text: "Oi! Obrigado pelo interesse 🙌 Toca no botão abaixo pra ver os detalhes e garantir o seu.",
      dm_button_label: "Ver detalhes",
      require_follow: false,
      not_following_text: NOT_FOLLOWING,
      not_following_button_label: "Já te segui",
      final_text: "Aqui está o link 👇",
      final_link_label: "Ver oferta",
    },
  },
];
