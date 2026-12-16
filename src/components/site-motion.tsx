"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Animate without mutating attributes owned by React during streamed hydration. */
export function SiteMotion() {
  const pathname = usePathname();
  useEffect(() => {
    const motionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    if (motionPreference.matches) return;
    if (!("IntersectionObserver" in window) || !Element.prototype.animate)
      return;
    const animations = new Set<Animation>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          if (motionPreference.matches) {
            observer.unobserve(entry.target);
            return;
          }
          const animation = entry.target.animate(
            [
              { opacity: 0, transform: "translateY(16px)" },
              { opacity: 1, transform: "translateY(0)" },
            ],
            { duration: 650, easing: "cubic-bezier(.2,.7,.2,1)" },
          );
          animations.add(animation);
          animation.onfinish = () => animations.delete(animation);
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.06 },
    );
    const selector =
      ".public-section, .public-engine, .public-grid article, .public-article section, .editorial-section, .resource-strip, .admin-record, .personal-row, .account-section, .report-card";
    const observed = new WeakSet<Element>();
    function observe(element: Element) {
      if (!observed.has(element)) {
        observed.add(element);
        observer.observe(element);
      }
    }
    document.querySelectorAll(selector).forEach(observe);
    // Personal collections arrive after their requests finish.
    const updates = new MutationObserver((records) => {
      records.forEach((record) =>
        record.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return;
          if (node.matches(selector)) observe(node);
          node.querySelectorAll(selector).forEach(observe);
        }),
      );
    });
    updates.observe(document.body, { childList: true, subtree: true });
    function stopMotion() {
      if (motionPreference.matches)
        animations.forEach((animation) => animation.cancel());
    }
    motionPreference.addEventListener("change", stopMotion);
    return () => {
      observer.disconnect();
      updates.disconnect();
      motionPreference.removeEventListener("change", stopMotion);
      animations.forEach((animation) => animation.cancel());
    };
  }, [pathname]);
  return null;
}
