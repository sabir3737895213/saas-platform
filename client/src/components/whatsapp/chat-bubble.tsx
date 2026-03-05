import { Bot, User } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface ChatBubbleProps {
  sender: "BOT" | "USER";
  content: string;
  createdAt: string | Date;
}

export function ChatBubble({ sender, content, createdAt }: ChatBubbleProps) {
  const isBot = sender === "BOT";
  return (
    <div className={`flex items-end gap-2 ${isBot ? "flex-row" : "flex-row-reverse"}`}>
      <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mb-1 ${
        isBot ? "bg-primary/10" : "bg-muted"
      }`}>
        {isBot
          ? <Bot className="w-3.5 h-3.5 text-primary" />
          : <User className="w-3.5 h-3.5 text-muted-foreground" />}
      </div>
      <div className={`max-w-[75%] px-3 py-2 rounded-2xl text-sm ${
        isBot
          ? "bg-muted text-foreground rounded-bl-sm"
          : "bg-primary text-primary-foreground rounded-br-sm"
      }`}>
        <p className="whitespace-pre-wrap break-words">{content}</p>
        <p className={`text-[10px] mt-1 ${isBot ? "text-muted-foreground" : "text-primary-foreground/70"}`}>
          {formatDistanceToNow(new Date(createdAt), { addSuffix: true })}
        </p>
      </div>
    </div>
  );
}
