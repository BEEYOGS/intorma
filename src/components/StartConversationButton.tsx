"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, MessageSquare } from "lucide-react";
import { startConversation } from "@/app/chat-actions";

/** Tombol server action yang membuka (atau membuat) percakapan lalu berpindah ke sana. */
export function StartConversationButton({
  label = "Hubungi tim",
  className = "btn btn-ghost min-h-12 text-xs sm:min-h-10",
}: {
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      className={className}
      onClick={() => {
        start(async () => {
          const result = await startConversation();
          if (result.ok) router.push(result.href);
        });
      }}
    >
      {pending ? (
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
      ) : (
        <MessageSquare aria-hidden className="size-4" />
      )}
      {label}
    </button>
  );
}
