import { useEffect, useRef, type ReactNode } from "react";
import { attachUiTranslator } from "./uiAutoTranslate";

/** Conteneur dont le texte d'interface suit la langue choisie (voir uiAutoTranslate). */
export function UiTranslated({
  as: Tag = "div",
  className,
  children,
}: {
  as?: "div" | "section";
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => (ref.current ? attachUiTranslator(ref.current) : undefined), []);
  return (
    <Tag ref={ref as never} className={className}>
      {children}
    </Tag>
  );
}
