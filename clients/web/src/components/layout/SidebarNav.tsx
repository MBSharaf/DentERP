import type React from 'react'
import { CaretDown, type IconComponent } from '../icons'

// Sidebar groups, sidebar entries and the mobile bottom bar.

export function SidebarDropdownGroup({
  label,
  collapsed,
  open,
  onToggle,
  children,
}: {
  label: string
  collapsed: boolean
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  if (collapsed) {
    return (
      <nav className="flex flex-col items-center space-y-1.5 border-t border-[var(--border-hairline)] pt-2 first:border-t-0 first:pt-0">
        {children}
      </nav>
    )
  }

  return (
    <nav className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-2)]/60 p-1.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs font-extrabold transition-colors hover:bg-[var(--bg-surface-hover)]"
        style={{ color: 'var(--ink-primary)' }}
      >
        <span>{label}</span>
        <CaretDown
          size={12}
          className={`transition-transform duration-150 ${open ? 'rotate-0' : '-rotate-90 rtl:rotate-90'}`}
          style={{ color: 'var(--ink-muted)' }}
        />
      </button>
      {open && <div className="mt-1 space-y-0.5">{children}</div>}
    </nav>
  )
}

export function SidebarButton({
  active,
  collapsed,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean
  collapsed: boolean
  icon: IconComponent
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
      className={`flex cursor-pointer items-center rounded-lg text-[13px] font-medium transition-colors ${
        collapsed ? 'size-11 justify-center' : 'w-full gap-3 px-3 py-2'
      } ${active ? '' : 'hover:bg-surface-hover hover:text-ink'}`}
      style={{
        color: active ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
        background: active ? 'var(--nav-active-bg)' : undefined,
      }}
    >
      <Icon size={collapsed ? 18 : 16} className="shrink-0" />
      {!collapsed && <span className="truncate">{label}</span>}
    </button>
  )
}

export function BottomTab({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean
  icon: IconComponent
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-w-[54px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 transition"
      style={{ color: active ? 'var(--brand-teal-ink)' : 'var(--ink-muted)' }}
    >
      <Icon size={21} />
      <span className="text-[10px] font-bold leading-tight">{label}</span>
    </button>
  )
}
