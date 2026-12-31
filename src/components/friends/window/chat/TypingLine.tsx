import { Trans } from "react-i18next";
import { useTypingStore } from "../../../../store/typing-store";

export function TypingLine({ chatId, nameOf }: { chatId: string | undefined; nameOf: (uuid: string) => string }) {
  const typing = useTypingStore((s) => (chatId ? s.friends[chatId] : undefined));

  return (
    <div className="fw-typing fw-meta" aria-live="polite">
      {typing && (
        <>
          <span className="fw-typing-dots" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          <span className="truncate">
            <Trans i18nKey="chat.typing" values={{ name: nameOf(typing) }} components={{ name: <b className="fw-ink" /> }} />
          </span>
        </>
      )}
    </div>
  );
}
