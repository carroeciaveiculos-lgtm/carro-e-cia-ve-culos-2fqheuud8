import type { Tag } from '@/lib/lead-tags'
import { classesDaTag } from '@/lib/lead-tags'
import { cn } from '@/lib/utils'

export function TagChip({ tag, className }: { tag: Tag; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded px-1.5 h-4 text-[9px] font-medium break-words',
        classesDaTag(tag.cor).chip,
        className,
      )}
    >
      {tag.nome}
    </span>
  )
}
