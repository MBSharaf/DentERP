import type { IconDefinition } from '@fortawesome/free-solid-svg-icons'
import type { ComponentType, SVGProps } from 'react'

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'ref' | 'children'> {
  /** Square box size in px or any CSS length. Defaults to the current font size. */
  size?: number | string
  /** Accessible name. Without one the icon is decorative and hidden from screen readers. */
  title?: string
}

export type IconComponent = ComponentType<IconProps>

/** Minimal shape both Font Awesome definitions and our hand-drawn icons share. */
interface IconShape {
  width: number
  height: number
  path: string
  evenOdd?: boolean
}

function fromFontAwesome(def: IconDefinition): IconShape {
  const [width, height, , , path] = def.icon
  return { width, height, path: Array.isArray(path) ? path.join(' ') : path }
}

function buildIcon({ width, height, path, evenOdd }: IconShape, displayName: string): IconComponent {
  function Icon({ size = '1em', title, color, style, ...rest }: IconProps) {
    const labelled = Boolean(title || rest['aria-label'])
    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={size}
        height={size}
        fill="currentColor"
        focusable="false"
        aria-hidden={labelled ? undefined : true}
        role={labelled ? 'img' : undefined}
        style={color ? { color, ...style } : style}
        {...rest}
      >
        {title ? <title>{title}</title> : null}
        <path d={path} fillRule={evenOdd ? 'evenodd' : undefined} />
      </svg>
    )
  }
  Icon.displayName = displayName
  return Icon
}

/** Wraps a Font Awesome Free definition as a React icon component. */
export function faIcon(def: IconDefinition, displayName: string): IconComponent {
  return buildIcon(fromFontAwesome(def), displayName)
}

/** Wraps a hand-drawn 512×512 path (solid style, even-odd cut-outs) as a React icon component. */
export function customIcon(path: string, displayName: string): IconComponent {
  return buildIcon({ width: 512, height: 512, path, evenOdd: true }, displayName)
}
