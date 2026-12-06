interface BrandMarkProps {
  size?: number
}

export function BrandMark({ size = 38 }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      role="img"
      aria-label="Denttag"
      className="shrink-0"
    >
      <rect width="40" height="40" rx="11" fill="#303841" />
      <path
        d="M12.5 12.2C14.6 10.4 17 11.1 20 12.2C23 11.1 25.4 10.4 27.5 12.2C29.8 14.2 29.2 18.2 28 21.4C27.1 23.8 26.6 26.8 25.4 28.6C24.6 29.8 23.2 29.7 22.7 28.2L21.5 24C21.1 22.8 18.9 22.8 18.5 24L17.3 28.2C16.8 29.7 15.4 29.8 14.6 28.6C13.4 26.8 12.9 23.8 12 21.4C10.8 18.2 10.2 14.2 12.5 12.2Z"
        fill="#76ABAE"
      />
      <circle cx="29.5" cy="10.5" r="3.2" fill="#FF5722" />
    </svg>
  )
}

/** Product name lockup: "تاج" in Arabic UI, "Dent" + teal "tag" in English. */
export function BrandWordmark({ lang }: { lang: 'ar' | 'en' }) {
  if (lang === 'ar') return <span style={{ color: 'var(--brand-teal)' }}>تاج</span>
  return (
    <>
      Dent<span style={{ color: 'var(--brand-teal)' }}>tag</span>
    </>
  )
}
