import Image from "next/image";

export function BrandMark() {
  return (
    <Image
      className="actual-brand-mark"
      src="/brand/crowdzero-mark.png"
      width={48}
      height={48}
      alt=""
    />
  );
}
