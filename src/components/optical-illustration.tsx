"use client";

import Image from "next/image";
import { Aperture } from "lucide-react";
import { useRef, type PointerEvent } from "react";

export function OpticalIllustration() {
  const plate = useRef<HTMLElement>(null);

  function trackPointer(event: PointerEvent<HTMLElement>) {
    if (
      event.pointerType !== "mouse" ||
      !window.matchMedia("(prefers-reduced-motion: no-preference)").matches
    )
      return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    plate.current?.style.setProperty("--lens-x", `${x * 16}px`);
    plate.current?.style.setProperty("--lens-y", `${y * 12}px`);
  }

  function center() {
    plate.current?.style.removeProperty("--lens-x");
    plate.current?.style.removeProperty("--lens-y");
  }

  return (
    <figure
      ref={plate}
      className="hero-evidence optical-plate"
      onPointerMove={trackPointer}
      onPointerLeave={center}
    >
      <div className="optical-image">
        <Image
          src="/brand/optics.webp"
          alt=""
          width={1254}
          height={1254}
          sizes="(max-width: 760px) 100vw, 46vw"
          preload
        />
      </div>
      <figcaption>
        <Aperture size={17} aria-hidden="true" />
        <span>The market lens</span>
        <span>Illustration</span>
      </figcaption>
    </figure>
  );
}
