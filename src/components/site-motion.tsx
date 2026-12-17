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
        const siblings = new Map<Element, number>();
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          if (motionPreference.matches) {
            observer.unobserve(entry.target);
            return;
          }
          const parent = entry.target.parentElement;
          const order = parent ? (siblings.get(parent) ?? 0) : 0;
          if (parent) siblings.set(parent, order + 1);
          const animation = entry.target.animate(
            [
              { opacity: 0.55, translate: "0 12px" },
              { opacity: 1, translate: "0 0" },
            ],
            {
              duration: 480,
              delay: Math.min(order, 3) * 52,
              fill: "backwards",
              easing: "cubic-bezier(.16,1,.3,1)",
            },
          );
          animations.add(animation);
          animation.onfinish = animation.oncancel = () =>
            animations.delete(animation);
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.06 },
    );
    const selector =
      ".public-section > h2, .public-engine, .public-grid article, .public-article section, .editorial-section, .resource-strip a, .admin-record, .personal-row, .account-section .panel-head, .report-card";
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
          if (!(node instanceof HTMLElement)) return;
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
