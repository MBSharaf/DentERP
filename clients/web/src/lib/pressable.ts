import type { KeyboardEvent } from 'react'

/**
 * Props that make a non-button element (a card, a table row) work like a button:
 * reachable with Tab, announced as a button, and activated with Enter or Space.
 * Nested buttons and links keep their own keys because only the element's own events are handled.
 */
export function pressable(onPress: () => void) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    onClick: onPress,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.target !== event.currentTarget) return
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        onPress()
      }
    },
  }
}
