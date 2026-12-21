import { VITA_3D_MASTER_SHADES, VITA_CLASSICAL_SHADES } from '../api/enums'

// Matches Denttag.Domain.Entities.BlockTranslucency
export const Translucency = { HtWhite: 0, StWhite: 1, Stc: 2, Multilayer: 3, ThreeDPro: 4, FourDPro: 5 } as const

export const TRANSLUCENCY_OPTIONS = [
  { value: Translucency.HtWhite, label: 'HT White' },
  { value: Translucency.StWhite, label: 'ST White' },
  { value: Translucency.Stc, label: 'STC' },
  { value: Translucency.Multilayer, label: 'Multilayer' },
  { value: Translucency.ThreeDPro, label: '3D Pro' },
  { value: Translucency.FourDPro, label: '4D Pro' },
] as const

export const VITA_SHADES = [...VITA_CLASSICAL_SHADES.map((s) => s.code), ...VITA_3D_MASTER_SHADES.map((s) => s.code)]
