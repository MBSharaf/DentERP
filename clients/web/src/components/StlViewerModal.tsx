import {
  ArrowsOut,
  ArrowsClockwise,
  CubeTransparent,
  DownloadSimple,
  GridFour,
  Ruler,
  X,
} from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { authedFetch, downloadAuthedFile } from '../api/client'
import type { Lang } from '../i18n/translations'

interface StlViewerModalProps {
  lang: Lang
  caseId: string
  attachment: {
    id: string
    originalFileName: string
    extension: string
    contentType: string
  }
  customDownloadUrl?: string
  allowDownload?: boolean
  onClose: () => void
}

type MaterialPreset = 'zirconia' | 'stone' | 'wireframe' | 'xray'

interface ModelStats {
  dimX: number
  dimY: number
  dimZ: number
  triangles: number
}

export function StlViewerModal({
  lang,
  caseId,
  attachment,
  customDownloadUrl,
  allowDownload = true,
  onClose,
}: StlViewerModalProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [matPreset, setMatPreset] = useState<MaterialPreset>('zirconia')
  const [autoRotate, setAutoRotate] = useState(true)
  const [fullscreen, setFullscreen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [stats, setStats] = useState<ModelStats | null>(null)

  const meshMatRef = useRef<THREE.MeshPhysicalMaterial | null>(null)
  const autoRotateRef = useRef(autoRotate)
  const rotationRef = useRef({ x: 0.25, y: 0.4, zDist: 3.6 })

  const isAr = lang === 'ar'
  const ext = attachment.extension.toLowerCase()
  const is3d = ext === '.stl' || ext === '.obj' || ext === '.ply'
  const isImage = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext)
  const isPdf = ext === '.pdf'

  const downloadPath = customDownloadUrl ?? `/api/v1/cases/${caseId}/attachments/${attachment.id}/download`

  useEffect(() => {
    autoRotateRef.current = autoRotate
  }, [autoRotate])

  useEffect(() => {
    const mat = meshMatRef.current
    if (!mat) return
    if (matPreset === 'zirconia') {
      mat.color.set('#F3EBD8')
      mat.roughness = 0.22
      mat.metalness = 0.05
      mat.clearcoat = 0.78
      mat.wireframe = false
      mat.transparent = false
      mat.opacity = 1
    } else if (matPreset === 'stone') {
      mat.color.set('#CFD8DC')
      mat.roughness = 0.78
      mat.metalness = 0.02
      mat.clearcoat = 0.08
      mat.wireframe = false
      mat.transparent = false
      mat.opacity = 1
    } else if (matPreset === 'wireframe') {
      mat.color.set('#76ABAE')
      mat.roughness = 0.35
      mat.clearcoat = 0.2
      mat.wireframe = true
      mat.transparent = false
      mat.opacity = 1
    } else {
      mat.color.set('#38BDF8')
      mat.roughness = 0.15
      mat.clearcoat = 0.5
      mat.wireframe = false
      mat.transparent = true
      mat.opacity = 0.42
    }
    mat.needsUpdate = true
  }, [matPreset])

  const setViewPreset = (view: 'occlusal' | 'anterior' | 'buccal' | 'reset') => {
    setAutoRotate(false)
    if (view === 'occlusal') rotationRef.current = { x: 1.38, y: 0, zDist: 3.3 }
    else if (view === 'anterior') rotationRef.current = { x: 0.05, y: 0, zDist: 3.4 }
    else if (view === 'buccal') rotationRef.current = { x: 0.08, y: 1.57, zDist: 3.4 }
    else {
      rotationRef.current = { x: 0.25, y: 0.4, zDist: 3.6 }
      setAutoRotate(true)
    }
  }

  useEffect(() => {
    let disposed = false
    let animId = 0
    let renderer: THREE.WebGLRenderer | null = null
    let localBlobUrl: string | null = null
    let cleanupListeners: (() => void) | null = null

    async function load() {
      try {
        setLoading(true)
        setError(null)
        const res = await authedFetch(downloadPath)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)

        if (!is3d) {
          const blob = await res.blob()
          if (disposed) return
          localBlobUrl = URL.createObjectURL(blob)
          setBlobUrl(localBlobUrl)
          setLoading(false)
          return
        }

        const buf = await res.arrayBuffer()
        if (disposed || !containerRef.current) return

        const host = containerRef.current
        const w = host.clientWidth || 760
        const h = host.clientHeight || 480

        const scene = new THREE.Scene()
        const camera = new THREE.PerspectiveCamera(40, w / h, 0.05, 1000)
        camera.position.set(0, 0.45, rotationRef.current.zDist)

        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(w, h)
        host.replaceChildren(renderer.domElement)

        scene.add(new THREE.AmbientLight('#d4e4e7', 1.0))
        const key = new THREE.DirectionalLight('#ffffff', 2.2)
        key.position.set(4, 6, 5)
        scene.add(key)
        const fill = new THREE.DirectionalLight('#b2d8db', 1.1)
        fill.position.set(-4, 2, 4)
        scene.add(fill)
        const rim = new THREE.DirectionalLight('#76ABAE', 1.5)
        rim.position.set(-5, -3, -5)
        scene.add(rim)

        const material = new THREE.MeshPhysicalMaterial({
          color: '#F3EBD8',
          roughness: 0.22,
          metalness: 0.05,
          clearcoat: 0.78,
          clearcoatRoughness: 0.16,
          side: THREE.DoubleSide,
        })
        meshMatRef.current = material

        const root = new THREE.Group()
        let triangles = 0
        let rawSize = new THREE.Vector3(1, 1, 1)

        if (ext === '.stl') {
          const geom = new STLLoader().parse(buf)
          geom.computeVertexNormals()
          geom.center()
          const pos = geom.attributes.position as THREE.BufferAttribute
          triangles = geom.index ? Math.round(geom.index.count / 3) : Math.round(pos.count / 3)
          const box = new THREE.Box3().setFromBufferAttribute(pos)
          rawSize = box.getSize(new THREE.Vector3())
          const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1
          const mesh = new THREE.Mesh(geom, material)
          mesh.scale.setScalar(2.2 / maxDim)
          root.add(mesh)
        } else if (ext === '.ply') {
          const geom = new PLYLoader().parse(buf)
          geom.computeVertexNormals()
          geom.center()
          const pos = geom.attributes.position as THREE.BufferAttribute
          triangles = geom.index ? Math.round(geom.index.count / 3) : Math.round(pos.count / 3)
          const box = new THREE.Box3().setFromBufferAttribute(pos)
          rawSize = box.getSize(new THREE.Vector3())
          const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1
          const mesh = new THREE.Mesh(geom, material)
          mesh.scale.setScalar(2.2 / maxDim)
          root.add(mesh)
        } else {
          const text = new TextDecoder().decode(buf)
          const obj = new OBJLoader().parse(text)
          obj.traverse((child) => {
            const m = child as THREE.Mesh
            if (m.isMesh) {
              m.material = material
              const pos = m.geometry?.attributes?.position
              if (pos) triangles += m.geometry.index ? Math.round(m.geometry.index.count / 3) : Math.round(pos.count / 3)
            }
          })
          const box = new THREE.Box3().setFromObject(obj)
          const center = box.getCenter(new THREE.Vector3())
          rawSize = box.getSize(new THREE.Vector3())
          const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1
          obj.position.sub(center)
          obj.scale.setScalar(2.2 / maxDim)
          root.add(obj)
        }

        setStats({
          dimX: Math.round(rawSize.x * 10) / 10,
          dimY: Math.round(rawSize.y * 10) / 10,
          dimZ: Math.round(rawSize.z * 10) / 10,
          triangles,
        })

        scene.add(root)
        setLoading(false)

        let dragging = false
        let prevX = 0
        let prevY = 0
        let lastPinchDist = 0

        const onDown = (e: PointerEvent) => {
          dragging = true
          prevX = e.clientX
          prevY = e.clientY
        }
        const onMove = (e: PointerEvent) => {
          if (!dragging) return
          rotationRef.current.y += (e.clientX - prevX) * 0.01
          rotationRef.current.x = Math.max(-1.5, Math.min(1.5, rotationRef.current.x + (e.clientY - prevY) * 0.01))
          prevX = e.clientX
          prevY = e.clientY
        }
        const onUp = () => {
          dragging = false
        }
        const onWheel = (e: WheelEvent) => {
          e.preventDefault()
          rotationRef.current.zDist = Math.max(1.4, Math.min(8.5, rotationRef.current.zDist + e.deltaY * 0.0022))
        }
        const onTouchMove = (e: TouchEvent) => {
          if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX
            const dy = e.touches[0].clientY - e.touches[1].clientY
            const dist = Math.hypot(dx, dy)
            if (lastPinchDist > 0) {
              rotationRef.current.zDist = Math.max(1.4, Math.min(8.5, rotationRef.current.zDist - (dist - lastPinchDist) * 0.012))
            }
            lastPinchDist = dist
          }
        }
        const onTouchEnd = () => {
          lastPinchDist = 0
        }
        const onResize = () => {
          if (!renderer || !containerRef.current) return
          const nw = containerRef.current.clientWidth || 720
          const nh = containerRef.current.clientHeight || 460
          camera.aspect = nw / nh
          camera.updateProjectionMatrix()
          renderer.setSize(nw, nh)
        }

        const el = renderer.domElement
        el.style.touchAction = 'none'
        el.addEventListener('pointerdown', onDown)
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
        el.addEventListener('wheel', onWheel, { passive: false })
        el.addEventListener('touchmove', onTouchMove, { passive: true })
        el.addEventListener('touchend', onTouchEnd)
        window.addEventListener('resize', onResize)

        cleanupListeners = () => {
          el.removeEventListener('pointerdown', onDown)
          window.removeEventListener('pointermove', onMove)
          window.removeEventListener('pointerup', onUp)
          el.removeEventListener('wheel', onWheel)
          el.removeEventListener('touchmove', onTouchMove)
          el.removeEventListener('touchend', onTouchEnd)
          window.removeEventListener('resize', onResize)
        }

        const tick = () => {
          if (disposed) return
          if (!dragging && autoRotateRef.current) rotationRef.current.y += 0.0045
          root.rotation.y = rotationRef.current.y
          root.rotation.x = rotationRef.current.x
          camera.position.z = rotationRef.current.zDist
          renderer?.render(scene, camera)
          animId = requestAnimationFrame(tick)
        }
        tick()
      } catch (err) {
        if (!disposed) {
          setError(err instanceof Error ? err.message : 'Preview failed')
          setLoading(false)
        }
      }
    }

    void load()
    return () => {
      disposed = true
      cancelAnimationFrame(animId)
      cleanupListeners?.()
      renderer?.dispose()
      if (localBlobUrl) URL.revokeObjectURL(localBlobUrl)
    }
  }, [downloadPath, ext, is3d])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className={`bento-card flex flex-col overflow-hidden transition-all ${
          fullscreen ? 'h-[96vh] w-[98vw]' : 'w-full max-w-5xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            <CubeTransparent weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
            <bdi dir="ltr" className="font-mono-code text-sm font-bold">
              {attachment.originalFileName}
            </bdi>
            {is3d && (
              <span className="rounded-md bg-[#76ABAE]/15 px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#2F6A6E]">
                3D CAD · {ext.replace('.', '').toUpperCase()}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {is3d && (
              <>
                <button
                  type="button"
                  onClick={() => setAutoRotate((a) => !a)}
                  className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
                >
                  <ArrowsClockwise weight="bold" size={13} />
                  {autoRotate ? (isAr ? 'إيقاف الدوران' : 'Pause') : isAr ? 'دوران تلقائي' : 'Rotate'}
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreen((f) => !f)}
                  className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
                >
                  <ArrowsOut weight="bold" size={13} />
                  {fullscreen ? (isAr ? 'تصغير' : 'Exit Full') : isAr ? 'ملء الشاشة' : 'Fullscreen'}
                </button>
              </>
            )}
            {allowDownload && (
              <button
                type="button"
                onClick={() => void downloadAuthedFile(downloadPath, attachment.originalFileName)}
                className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
              >
                <DownloadSimple weight="duotone" size={15} />
                {isAr ? 'تحميل' : lang === 'fr' ? 'Télécharger' : 'Download'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
            >
              <X weight="bold" size={15} />
            </button>
          </div>
        </div>

        {/* Dental CAD Toolbar (Material Presets + View Angles + Dimensions) */}
        {is3d && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-[11px]"
            style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)' }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold" style={{ color: 'var(--text-muted)' }}>
                {isAr ? 'الخامة:' : 'Material:'}
              </span>
              {(
                [
                  ['zirconia', isAr ? 'زيركون' : 'Zirconia'],
                  ['stone', isAr ? 'جبس ديجيتال' : 'Stone'],
                  ['wireframe', isAr ? 'شبكة' : 'Wireframe'],
                  ['xray', isAr ? 'شفاف X-Ray' : 'X-Ray'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setMatPreset(k)}
                  className="cursor-pointer rounded-lg px-2.5 py-1 font-bold transition"
                  style={{
                    background: matPreset === k ? 'var(--brand-teal)' : 'var(--bg-surface)',
                    color: matPreset === k ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  {k === 'wireframe' && <GridFour weight="bold" size={12} className="me-1 inline" />}
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold" style={{ color: 'var(--text-muted)' }}>
                {isAr ? 'الزاوية:' : 'View:'}
              </span>
              {(
                [
                  ['occlusal', isAr ? 'علوي' : 'Occlusal'],
                  ['anterior', isAr ? 'أمامي' : 'Anterior'],
                  ['buccal', isAr ? 'جانبي' : 'Buccal'],
                  ['reset', isAr ? 'إعادة ضبط' : 'Reset'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setViewPreset(k)}
                  className="btn-surface cursor-pointer rounded-lg px-2 py-1 font-bold"
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className={`relative w-full bg-[#12181E] ${fullscreen ? 'flex-1' : 'h-[470px]'}`}>
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-white/80">
              {isAr ? 'جاري تحميل النموذج ثلاثي الأبعاد...' : 'Loading 3D preview...'}
            </div>
          )}
          {error && (
            <div className="absolute inset-0 flex items-center justify-center px-4 text-center text-xs font-bold text-rose-300">
              {error}
            </div>
          )}
          {is3d && <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />}
          {isImage && blobUrl && (
            <img src={blobUrl} alt={attachment.originalFileName} loading="lazy" decoding="async" className="h-full w-full object-contain p-3" />
          )}
          {isPdf && blobUrl && <iframe title={attachment.originalFileName} src={blobUrl} className="h-full w-full" />}
          {!is3d && !isImage && !isPdf && !loading && !error && (
            <div className="flex h-full items-center justify-center text-xs text-white/75">
              {isAr ? 'اضغط على زر التحميل لعرض هذا الملف.' : 'Click Download to view this file.'}
            </div>
          )}

          {/* Dimensions & Triangles HUD */}
          {is3d && stats && !loading && (
            <div className="pointer-events-none absolute bottom-3 start-3 flex flex-wrap items-center gap-2 rounded-xl bg-black/60 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-sm">
              <Ruler weight="duotone" size={14} className="text-[#76ABAE]" />
              <bdi dir="ltr" className="font-mono-code">
                {stats.dimX} × {stats.dimY} × {stats.dimZ} mm
              </bdi>
              <span className="opacity-50">|</span>
              <bdi dir="ltr" className="font-mono-code text-[#9EC7C9]">
                {stats.triangles.toLocaleString()} tris
              </bdi>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
