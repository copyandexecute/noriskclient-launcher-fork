import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";

interface FollowRuleChoiceProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

export function FollowRuleChoice<T extends string>({ options, value, onChange }: FollowRuleChoiceProps<T>) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2 font-minecraft" role="radiogroup" aria-label={t("follow.question")}>
      <p className="text-sm text-white/70 mb-3">{t("follow.question")}</p>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left text-sm transition-colors",
            value === option.value ? "border-accent bg-white/10 text-white" : "border-white/10 bg-black/20 text-white/70 hover:text-white",
          )}
        >
          <Icon icon={value === option.value ? "solar:check-circle-bold" : "solar:record-linear"} className="w-5 h-5 flex-shrink-0" />
          {option.label}
        </button>
      ))}
    </div>
  );
}
