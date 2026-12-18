import { useState } from "react";
import { Smile } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

// Cada grupo cabe inteiro na grade, sem rolagem (a rolagem de um popover dentro do diálogo do post fica travada).
const GROUPS = [
  { icon: "😀", name: "Carinhas", items: "😀 😃 😄 😁 😅 😂 🤣 🙂 😉 😊 😍 🥰 😘 😎 🤩 🥳 😋 😜 🤔 🤫 🤭 😏 😌 😴 🥺 😢 😭 😤 😡 🤯 😱 😳 🙄 🫠 🤗 🫡" },
  { icon: "👏", name: "Gestos", items: "👍 👎 👏 🙌 🙏 🤝 💪 👊 ✌️ 🤞 🤟 👌 🤌 🫶 👋 🤙 ☝️ 👆 👇 👈 👉 ✋ 🖐️ ✍️ 👀 🧠 🗣️ 👤 👥 🙋 🤷 🤦 💁 🕺 💃 🏃" },
  { icon: "❤️", name: "Símbolos", items: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💖 💯 ✨ ⭐ 🌟 🔥 ⚡ 💥 🎯 ✅ ✔️ ❌ ⚠️ ❗ ❓ ➡️ ⬇️ ⬆️ 🔗 📍 🔔 📌 🆕 🆓 🔝 ▶️ ▪️ 🔸" },
  { icon: "🚀", name: "Negócios", items: "🚀 📈 📉 📊 💰 💸 💳 🛒 🛍️ 🎁 🏷️ 📢 📣 💬 📲 📱 💻 📷 📸 🎥 🎬 🎙️ 🎧 📅 ⏰ ⏳ 📝 📚 💡 🔑 🏆 🥇 👑 💎 🧩 🛠️" },
  { icon: "🎉", name: "Temas", items: "🎉 🎊 🎈 🎂 🍾 🥂 🎄 🎅 🎆 🎇 🐰 🎃 ☀️ 🌙 🌈 ☔ 🌸 🌿 🍀 🌎 🏠 🏢 🚗 ✈️ 🍕 🍔 🍰 ☕ 🍺 🍷 🥗 💅 💇 🏋️ 🦷 🐶" },
].map((g) => ({ ...g, items: g.items.split(" ") }));

export function CaptionEmojiPicker({ onPick, onClose, disabled }: { onPick: (emoji: string) => void; onClose: () => void; disabled?: boolean }) {
  const [group, setGroup] = useState(0);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          title="Adicionar emoji na legenda"
          className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
        >
          <Smile className="h-3.5 w-3.5" /> Emoji
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[272px] space-y-2 p-2"
        // ao fechar, o cursor volta para a legenda (e não para o botão)
        onCloseAutoFocus={(e) => { e.preventDefault(); onClose(); }}
      >
        <div className="flex justify-between">
          {GROUPS.map((g, i) => (
            <button
              key={g.name}
              type="button"
              title={g.name}
              aria-label={g.name}
              aria-pressed={i === group}
              onClick={() => setGroup(i)}
              className={cn("grid h-8 w-11 place-items-center rounded-md text-base", i === group ? "bg-muted" : "opacity-60 hover:opacity-100")}
            >
              {g.icon}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-6 gap-1 border-t border-border/50 pt-2">
          {GROUPS[group].items.map((emoji) => (
            <button key={emoji} type="button" onClick={() => onPick(emoji)} className="grid h-9 place-items-center rounded-md text-xl leading-none hover:bg-muted">
              {emoji}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
