import { useEffect } from "react";

/** Keep app panels and dialogs inside the area above a mobile keyboard. */
export function useVisibleViewport() {
  useEffect(() => {
    const viewport = window.visualViewport;
    document.documentElement.classList.add("pager-app-open");
    const update = () => {
      document.documentElement.style.setProperty(
        "--pager-visible-height",
        `${Math.round(viewport?.height ?? window.innerHeight)}px`
      );
      document.documentElement.style.setProperty(
        "--pager-visible-top",
        `${Math.round(viewport?.offsetTop ?? 0)}px`
      );
    };
    update();
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      document.documentElement.classList.remove("pager-app-open");
      document.documentElement.style.removeProperty("--pager-visible-height");
      document.documentElement.style.removeProperty("--pager-visible-top");
    };
  }, []);
}
