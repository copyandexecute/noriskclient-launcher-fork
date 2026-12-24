import { useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/utils";
import { readableInk } from "../../lib/color";
import { Logo } from "../ui/Logo";
import { NavButton } from "../ui/nav/NavButton";
import { NavTooltip } from "../ui/nav/NavTooltip";
import { CreditsModal } from "../modals/CreditsModal";
import { useThemeStore } from "../../store/useThemeStore";

const ITEM_HEIGHT = 48;
const LABELED_ITEM_HEIGHT = 60;
const ITEM_GAP = 6;
const TOOLTIP_GAP = 12;

interface NavItem {
  id: string;
  icon: string;
  label: string;
  isAction?: boolean;
}

interface VerticalNavbarProps {
  className?: string;
  items: NavItem[];
  activeItem: string;
  onItemClick: (id: string) => void;
}

interface HoveredItem {
  label: string;
  top: number;
  left: number;
}

export function VerticalNavbar({ className, items, activeItem, onItemClick }: VerticalNavbarProps) {
  const accent = useThemeStore((state) => state.accentColor.value);
  const showNavLabels = useThemeStore((state) => state.showNavLabels);
  const [hovered, setHovered] = useState<HoveredItem | null>(null);
  const [showCreditsModal, setShowCreditsModal] = useState(false);

  const pages = items.filter((item) => !item.isAction);
  const actions = items.filter((item) => item.isAction);
  const activeIndex = pages.findIndex((item) => item.id === activeItem);
  const pageHeight = showNavLabels ? LABELED_ITEM_HEIGHT : ITEM_HEIGHT;

  const showTooltip = (label: string, target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    setHovered({ label, top: rect.top + rect.height / 2, left: rect.right + TOOLTIP_GAP });
  };

  const renderItem = (item: NavItem, height: number, label?: string) => (
    <div key={item.id} className="relative" style={{ height }}>
      <NavButton
        icon={item.icon}
        label={label}
        isActive={item.id === activeItem}
        activeInk={readableInk(accent)}
        onClick={() => onItemClick(item.id)}
        onMouseEnter={label ? undefined : (event) => showTooltip(item.label, event.currentTarget)}
        onMouseLeave={() => setHovered(null)}
        aria-label={item.label}
      />
    </div>
  );

  return (
    <>
      <nav className={cn("flex w-[88px] shrink-0 flex-col px-2.5 pb-3", className)}>
        <div className="flex h-16 shrink-0 items-center justify-center" data-tauri-drag-region>
          <Logo size="sm" onClick={() => setShowCreditsModal(true)} />
        </div>

        <div className="relative mt-2 flex flex-1 flex-col" style={{ gap: ITEM_GAP }}>
          <span
            aria-hidden
            className={cn(
              "absolute inset-x-0 top-0 rounded-md transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              activeIndex < 0 && "opacity-0",
            )}
            style={{
              height: pageHeight,
              transform: `translateY(${Math.max(0, activeIndex) * (pageHeight + ITEM_GAP)}px)`,
              backgroundColor: accent,
              boxShadow: "inset 0 -3px 0 rgba(0,0,0,0.22)",
            }}
          />
          {pages.map((item) => renderItem(item, pageHeight, showNavLabels ? item.label : undefined))}
        </div>

        {actions.map((item) => renderItem(item, ITEM_HEIGHT))}
      </nav>

      {hovered &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[9999] -translate-y-1/2"
            style={{ top: hovered.top, left: hovered.left }}
          >
            <NavTooltip className="animate-in fade-in slide-in-from-left-2 duration-200">{hovered.label}</NavTooltip>
          </div>,
          document.body,
        )}

      <CreditsModal isOpen={showCreditsModal} onClose={() => setShowCreditsModal(false)} />
    </>
  );
}
