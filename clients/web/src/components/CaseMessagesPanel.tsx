import { ChatCircleDots, DownloadSimple, Lock, Paperclip, PaperPlaneTilt } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedFetch, authedJson, downloadAuthedFile } from '../api/client'
import { pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'

export interface CaseMessageItem {
  id: string
  caseId: string
  senderType: number // 0 = LabStaff, 1 = Doctor
  senderName: string
  body: string
  isInternalLabNote: boolean
  hasAttachment: boolean
  attachmentFileName?: string | null
  createdAtUtc: string
}

function fmtDateTime(iso: string, lang: Lang) {
  const loc = lang === 'ar' ? 'ar-EG' : lang === 'fr' ? 'fr-FR' : 'en-GB'
  return new Date(iso).toLocaleString(loc, { dateStyle: 'short', timeStyle: 'short' })
}

/**
 * Lab-side Case Messaging with strict separation between:
 *  - Doctor Chat (visible in Doctor Portal)
 *  - Internal Lab Staff Notes (NEVER shown to Doctor)
 */
export function CaseMessagesPanel({ lang, caseId }: { lang: Lang; caseId: string }) {
  const queryClient = useQueryClient()
  const [channel, setChannel] = useState<'doctor' | 'internal'>('doctor')
  const [body, setBody] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)

  const isInternal = channel === 'internal'
  const queryKey = ['case-messages', caseId, channel]

  const messagesQuery = useQuery({
    queryKey,
    queryFn: () => authedJson<CaseMessageItem[]>(`/api/v1/cases/${caseId}/messages?internalOnly=${isInternal}`),
  })

  const sendMutation = useMutation({
    mutationFn: async (vars: { text: string; attachment: File | null }) => {
      const fd = new FormData()
      fd.append('body', vars.text)
      fd.append('isInternalLabNote', String(isInternal))
      if (vars.attachment) fd.append('attachment', vars.attachment)
      const res = await authedFetch(`/api/v1/cases/${caseId}/messages`, { method: 'POST', body: fd })
      if (!res.ok) {
        const b = (await res.json().catch(() => null)) as { detail?: string } | null
        throw new Error(b?.detail ?? 'Failed to send message')
      }
    },
    // Optimistic UI: show the lab message immediately before the API responds, rollback if it fails
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey })
      const prev = queryClient.getQueryData<CaseMessageItem[]>(queryKey)
      setBody('')
      setFile(null)
      setError(null)
      queryClient.setQueryData<CaseMessageItem[]>(queryKey, (old = []) => [
        ...old,
        {
          id: `optimistic-${Date.now()}`,
          caseId,
          senderType: 0,
          senderName: pickLang(lang, 'المعمل', 'Lab', 'Labo'),
          body: vars.text,
          isInternalLabNote: isInternal,
          hasAttachment: Boolean(vars.attachment),
          attachmentFileName: vars.attachment?.name ?? null,
          createdAtUtc: new Date().toISOString(),
        },
      ])
      return { prev, text: vars.text, attachment: vars.attachment }
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev)
      if (ctx) {
        setBody(ctx.text)
        setFile(ctx.attachment)
      }
      setError(e instanceof Error ? e.message : 'Error')
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey })
    },
  })

  const msgs = messagesQuery.data ?? []

  return (
    <div className="space-y-3">
      {/* Channel Toggle */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setChannel('doctor')}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${channel === 'doctor' ? 'btn-coral' : 'btn-surface'}`}
        >
          <ChatCircleDots weight="duotone" size={15} />
          {pickLang(lang, 'محادثة الطبيب (مرئية في البوابة)', 'Doctor Conversation (Portal Visible)', 'Discussion Dentiste (Portail)')}
        </button>
        <button
          type="button"
          onClick={() => setChannel('internal')}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${channel === 'internal' ? 'btn-coral' : 'btn-surface'}`}
        >
          <Lock weight="duotone" size={15} />
          {pickLang(lang, 'ملاحظات داخلية للمعمل (سرية)', 'Internal Lab Notes (Private)', 'Notes Internes Labo (Privées)')}
        </button>
      </div>

      {isInternal && (
        <div className="rounded-xl px-3 py-2 text-[11px] font-bold" style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}>
          🔒 {pickLang(lang, 'هذه الملاحظات داخلية لموظفي المعمل فقط ولن تظهر للطبيب أبداً.', 'Strictly internal lab staff notes — never visible in the Doctor Portal.', 'Notes strictement internes au laboratoire — jamais visibles sur le portail dentiste.')}
        </div>
      )}

      {/* Messages Feed */}
      <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border p-3" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
        {msgs.length === 0 ? (
          <p className="py-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(lang, 'لا توجد رسائل بعد.', 'No messages yet.', 'Aucun message pour le moment.')}
          </p>
        ) : (
          msgs.map((m) => {
            const fromDoctor = m.senderType === 1
            return (
              <div
                key={m.id}
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs ${fromDoctor ? 'me-auto' : 'ms-auto'}`}
                style={{
                  backgroundColor: isInternal
                    ? 'var(--semantic-warning-bg)'
                    : fromDoctor
                      ? 'var(--bg-surface-1)'
                      : 'var(--bg-teal-tint)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="mb-1 flex items-center justify-between gap-3 text-[10px]">
                  <span className="font-black">
                    {fromDoctor ? '🩺 ' : isInternal ? '🔒 ' : '🏭 '}
                    {m.senderName}
                  </span>
                  <span style={{ color: 'var(--ink-muted)' }}>{fmtDateTime(m.createdAtUtc, lang)}</span>
                </div>
                {m.body && <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>}
                {m.hasAttachment && (
                  <button
                    type="button"
                    onClick={() => void downloadAuthedFile(`/api/v1/cases/${caseId}/messages/${m.id}/attachment`, m.attachmentFileName ?? 'attachment')}
                    className="mt-1.5 inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold underline"
                    style={{ color: 'var(--brand-teal-ink)' }}
                  >
                    <DownloadSimple size={13} /> {m.attachmentFileName}
                  </button>
                )}
              </div>
            )
          })
        )}
      </div>

      {error && <p className="text-xs font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>{error}</p>}

      {/* Composer */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            // isComposing: Enter that confirms an Arabic/IME candidate must not send; isPending: no double send.
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !sendMutation.isPending && (body.trim() || file)) {
              e.preventDefault()
              sendMutation.mutate({ text: body.trim(), attachment: file })
            }
          }}
          placeholder={
            isInternal
              ? pickLang(lang, 'اكتب ملاحظة داخلية للفنيين...', 'Write an internal lab note...', 'Écrire une note interne...')
              : pickLang(lang, 'اكتب رسالة للطبيب...', 'Write a message to the doctor...', 'Écrire un message au dentiste...')
          }
          className="min-w-[200px] flex-1 rounded-xl border px-3 py-2 text-xs outline-none"
          style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
        />
        <label className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold">
          <Paperclip size={14} />
          <span className="max-w-[90px] truncate">{file ? file.name : pickLang(lang, 'ملف', 'File', 'Fichier')}</span>
          <input type="file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <button
          type="button"
          disabled={(!body.trim() && !file) || sendMutation.isPending}
          onClick={() => sendMutation.mutate({ text: body.trim(), attachment: file })}
          className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
        >
          <PaperPlaneTilt weight="fill" size={14} />
          {pickLang(lang, 'إرسال', 'Send', 'Envoyer')}
        </button>
      </div>
    </div>
  )
}
