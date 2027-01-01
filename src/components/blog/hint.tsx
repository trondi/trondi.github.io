"use client";

import * as Tooltip from "@radix-ui/react-tooltip";
import { createContext, ReactNode, useContext, useId, useRef, useState } from "react";

const HintGroupContext = createContext<{
  active: string | null;
  setActive: React.Dispatch<React.SetStateAction<string | null>>;
} | null>(null);

/** 안에 있는 Hint 중 한 번에 하나만 열리게 묶는다. Hint는 반드시 이 안에서 써야 한다. */
export function HintGroup({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<string | null>(null);

  return (
    <HintGroupContext.Provider value={{ active, setActive }}>
      <Tooltip.Provider disableHoverableContent>{children}</Tooltip.Provider>
    </HintGroupContext.Provider>
  );
}

/**
 * hover, 키보드 포커스, 탭으로 모두 열리는 설명창.
 *
 * Radix의 기본 hover 처리는 설명창 위의 마우스도 머무는 것으로 본다. 대상이 촘촘하면 설명창이
 * 옆 대상을 덮어 그쪽 설명이 열리지 않는다. 그래서 hover는 직접 처리하고, 설명창은 마우스를
 * 통과시킨다(globals.css의 data-click-through). 설명창 안에 링크나 버튼은 넣을 수 없다.
 */
export function Hint({
  title,
  description,
  className = "",
  children,
}: {
  title?: ReactNode;
  description: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const group = useContext(HintGroupContext);
  if (!group) throw new Error("Hint는 HintGroup 안에서 써야 한다.");

  const { active, setActive } = group;
  const id = useId();
  const hoveredRef = useRef(false);

  const open = () => setActive(id);
  const close = () => setActive((current) => (current === id ? null : current));

  return (
    <Tooltip.Root
      open={active === id}
      onOpenChange={(next) => {
        if (next) open();
        // 스크롤 등으로 닫으라는 요청이 와도 마우스가 올라가 있으면 유지한다.
        else if (!hoveredRef.current) close();
      }}
    >
      <Tooltip.Trigger asChild>
        <button
          type="button"
          onPointerEnter={(event) => {
            if (event.pointerType === "touch") return;
            hoveredRef.current = true;
            open();
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "touch") return;
            hoveredRef.current = false;
            close();
          }}
          // Radix의 hover 처리와 누르면 닫히는 동작을 막는다.
          onPointerMove={(event) => event.preventDefault()}
          onPointerDown={(event) => event.preventDefault()}
          onClick={(event) => {
            event.preventDefault();
            open();
          }}
          className={`cursor-help focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
        >
          {children}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side="top"
          sideOffset={6}
          // 위쪽은 고정 헤더에 가리지 않을 만큼 띄운다.
          collisionPadding={{ top: 72, right: 12, bottom: 12, left: 12 }}
          onEscapeKeyDown={close}
          data-click-through
          className="z-50 max-w-[18rem] rounded-lg border border-border bg-popover px-3 py-2 text-left text-[13px] leading-5 text-popover-foreground shadow-lg"
        >
          {title && <strong className="mb-0.5 block font-semibold">{title}</strong>}
          {description}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
