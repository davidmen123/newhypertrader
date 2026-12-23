export default function BrandLogo({ className = "" }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="PnLNote"
      className={`inline-block h-[24px] w-[140px] shrink-0 bg-current text-[#12231e] dark:text-[#f7f5ee] ${className}`}
      style={{
        maskImage: "url('/pnlnote-wordmark.png')",
        maskRepeat: "no-repeat",
        maskPosition: "center",
        maskSize: "106% auto",
        WebkitMaskImage: "url('/pnlnote-wordmark.png')",
        WebkitMaskRepeat: "no-repeat",
        WebkitMaskPosition: "center",
        WebkitMaskSize: "106% auto",
      }}
    />
  );
}
