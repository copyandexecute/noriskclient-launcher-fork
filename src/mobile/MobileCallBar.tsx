import { VoicePanel, VoiceSelfButtons } from "../components/voice/VoicePanel";
import { isLinked } from "../lib/voice-call";
import { useVoiceStore } from "../store/voice-store";

export function useCallBarShown(): boolean {
  return useVoiceStore((s) => isLinked(s.view));
}

export function MobileCallBar({ onOpenChat }: { onOpenChat: () => void }) {
  const shown = useCallBarShown();
  return (
    <div className="mobile-call-bar fw-root" data-shown={shown}>
      <VoicePanel controls={<VoiceSelfButtons />} onOpenChat={onOpenChat} />
    </div>
  );
}
