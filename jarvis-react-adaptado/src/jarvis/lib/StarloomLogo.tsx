/**
 * Marca do Caju CEO em SVG (sem binário). Conceito original: iayushch/jarvis-ai-react,
 * crédito no README e no rodapé do app.
 */
export function StarloomMark({ height = 28, color = 'currentColor', title }: { height?: number; color?: string; title?: string }) {
  return (
    <svg role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} width={height} height={height} viewBox="0 0 48 48" style={{ flexShrink: 0 }}>
      <circle cx="24" cy="24" r="20" fill="none" stroke="#FF2D95" strokeWidth="3" />
      <circle cx="24" cy="24" r="13" fill="none" stroke="#7C3AED" strokeWidth="2.5" />
      <circle cx="24" cy="24" r="5" fill={color} />
    </svg>
  )
}
