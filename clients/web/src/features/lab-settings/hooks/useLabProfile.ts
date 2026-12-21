import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedFetch, authedJson } from '../../../api/client'
import { pickLang } from '../../../api/enums'
import { useAuth } from '../../../context/useAuth'
import { useAuthedImage } from '../../../hooks/useAuthedImage'
import { LAB_LOGO_QUERY_KEY } from '../../../hooks/useLabLogoUrl'
import { useOnValueChange } from '../../../hooks/useOnValueChange'
import type { Lang } from '../../../i18n/translations'
import type { BrandAsset, LabProfileDto } from '../types'

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

/**
 * The lab profile as an editable draft. A fresh copy from the server replaces the draft;
 * the logo and stamp are fetched as signed-in images for the live invoice preview.
 */
export function useLabProfile(lang: Lang, notify: (message: string) => void) {
  const queryClient = useQueryClient()
  const { refreshMe } = useAuth()
  const [draft, setDraft] = useState<LabProfileDto | null>(null)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [stampUrl, setStampUrl] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['lab-profile'],
    queryFn: () => authedJson<LabProfileDto>('/api/v1/lab/profile'),
  })

  useOnValueChange(query.data, (data) => {
    if (data) setDraft(data)
  })
  useAuthedImage('/api/v1/lab/profile/logo', Boolean(query.data?.hasLogo), query.dataUpdatedAt, setLogoUrl)
  useAuthedImage('/api/v1/lab/profile/stamp', Boolean(query.data?.hasStamp), query.dataUpdatedAt, setStampUrl)

  const refreshBranding = () => {
    void queryClient.invalidateQueries({ queryKey: ['lab-profile'] })
    void queryClient.invalidateQueries({ queryKey: LAB_LOGO_QUERY_KEY })
  }

  const save = useMutation({
    mutationFn: (profile: LabProfileDto) => authedJson<LabProfileDto>('/api/v1/lab/profile', { method: 'PUT', body: JSON.stringify(profile) }),
    onSuccess: async (saved) => {
      setDraft(saved)
      void queryClient.invalidateQueries({ queryKey: ['lab-profile'] })
      await refreshMe()
      notify(pickLang(lang, 'تم حفظ ملف المعمل وتحديث الفواتير فوراً!', 'Lab profile & invoice branding saved!'))
    },
    onError: (err) => notify(errorText(err, pickLang(lang, 'ما قدرناش نحفظ ملف المعمل.', 'Save failed'))),
  })

  const uploadAsset = useMutation({
    mutationFn: async ({ kind, file }: { kind: BrandAsset; file: File }) => {
      const form = new FormData()
      form.append('file', file)
      const res = await authedFetch(`/api/v1/lab/profile/${kind}`, { method: 'POST', body: form })
      if (!res.ok) throw new Error(pickLang(lang, 'فشل رفع الصورة', 'Image upload failed'))
    },
    onSuccess: () => {
      refreshBranding()
      notify(pickLang(lang, 'تم رفع الصورة بنجاح', 'Brand image uploaded'))
    },
    onError: (err) => notify(errorText(err, pickLang(lang, 'فشل رفع الصورة', 'Image upload failed'))),
  })

  const deleteAsset = useMutation({
    mutationFn: (kind: BrandAsset) => authedJson(`/api/v1/lab/profile/${kind}`, { method: 'DELETE' }),
    onSuccess: () => {
      refreshBranding()
      notify(pickLang(lang, 'تم حذف الصورة', 'Brand image removed'))
    },
    onError: (err) => notify(errorText(err, pickLang(lang, 'ما قدرناش نحذف الصورة.', 'The image could not be removed.'))),
  })

  return { draft, setDraft, isLoading: query.isLoading, logoUrl, stampUrl, save, uploadAsset, deleteAsset }
}
