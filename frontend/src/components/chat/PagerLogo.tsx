import Image from "next/image";

type PagerLogoProps = {
  variant: "mark" | "horizontal";
  height: number;
  className?: string;
  priority?: boolean;
};

const artwork = {
  mark: { src: "/branding/pager-mark.svg", aspectRatio: 1 },
  horizontal: { src: "/branding/pager-wordmark.svg", aspectRatio: 250 / 90 },
} as const;

export function PagerLogo({ variant, height, className, priority = false }: PagerLogoProps) {
  const { src, aspectRatio } = artwork[variant];

  if (variant === "mark") {
    // The supplied 140px canvas has transparent padding around the 85x97px mark.
    // Crop only that padding so `height` refers to the visible symbol.
    const imageSize = (height * 140) / 97;
    return (
      <span className={className} role="img" aria-label="Pager" style={{ display: "inline-block", position: "relative", width: height, height, overflow: "hidden", flexShrink: 0 }}>
        <Image src={src} alt="" width={140} height={140} priority={priority} unoptimized style={{ position: "absolute", width: imageSize, height: imageSize, left: height * 0.062 - (imageSize * 29) / 140, top: -(imageSize * 22) / 140, maxWidth: "none" }} />
      </span>
    );
  }

  return (
    <Image
      src={src}
      alt="Pager"
      width={Math.round(height * aspectRatio)}
      height={height}
      className={className}
      priority={priority}
      unoptimized
      style={{ display: "block", width: "auto", height, maxWidth: "100%" }}
    />
  );
}
