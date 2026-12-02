import { CubeTransparent, DownloadSimple, GridFour, X } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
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
  onClose: () => void
}

export function StlViewerModal({ lang, caseId, attachment, onClose }: StlViewerModalProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [wireframe, setWireframe] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const meshMatRef = useRef<THREE.MeshPhysicalMaterial | null>(null)

  const ext = attachment.extension.toLowerCase()
  const is3d = ext === '.stl' || ext === '.obj'
  const isImage = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext)
  const isPdf = ext === '.pdf'

  const downloadPath = `/api/v1/cases/${caseId}/attachments/${attachment.id}/download`

  useEffect(() => {
    if (meshMatRef.current) {
      meshMatRef.current.wireframe = wireframe
      meshMatRef.current.needsUpdate = true
    }
  }, [wireframe])

  useEffect(() => {
    let disposed = false
    let animId = 0
    let renderer: THREE.WebGLRenderer | null = null
    let localBlobUrl: string | null = null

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
        const w = host.clientWidth || 720
        const h = host.clientHeight || 440

        const scene = new THREE.Scene()
        const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 1000)
        camera.position.set(0, 0.6, 3.6)

        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(w, h)
        host.innerHTML = ''
        host.appendChild(renderer.domElement)

        scene.add(new THREE.AmbientLight('#c7dde0', 0.9))
        const key = new THREE.DirectionalLight('#ffffff', 2.2)
        key.position.set(4, 6, 5)
        scene.add(key)
        const rim = new THREE.DirectionalLight('#76ABAE', 1.6)
        rim.position.set(-5, -2, -4)
        scene.add(rim)

        const material = new THREE.MeshPhysicalMaterial({
          color: '#EFE6CE',
          roughness: 0.28,
          metalness: 0.05,
          clearcoat: 0.65,
          clearcoatRoughness: 0.18,
          wireframe,
        })
        meshMatRef.current = material

        const root = new THREE.Group()
        if (ext === '.stl') {
          const loader = new STLLoader()
          const geom = loader.parse(buf)
          geom.computeVertexNormals()
          geom.center()
          const box = new THREE.Box3().setFromBufferAttribute(geom.attributes.position as THREE.BufferAttribute)
          const size = box.getSize(new THREE.Vector3())
          const maxDim = Math.max(size.x, size.y, size.z) || 1
          const mesh = new THREE.Mesh(geom, material)
          mesh.scale.setScalar(2.1 / maxDim)
          root.add(mesh)
        } else {
          const text = new TextDecoder().decode(buf)
          const loader = new OBJLoader()
          const obj = loader.parse(text)
          obj.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              ;(child as THREE.Mesh).material = material
            }
          })
          const box = new THREE.Box3().setFromObject(obj)
          const center = box.getCenter(new THREE.Vector3())
          const size = box.getSize(new THREE.Vector3())
          const maxDim = Math.max(size.x, size.y, size.z) || 1
          obj.position.sub(center)
          obj.scale.setScalar(2.1 / maxDim)
          root.add(obj)
        }

        scene.add(root)
        setLoading(false)

        let dragging = false
        let prevX = 0
        let prevY = 0
        let rotX = 0.25
        let rotY = 0.4

        const onDown = (e: PointerEvent) => {
          dragging = true
          prevX = e.clientX
          prevY = e.clientY
        }
        const onMove = (e: PointerEvent) => {
          if (!dragging) return
          rotY += (e.clientX - prevX) * 0.01
          rotX = Math.max(-1.4, Math.min(1.4, rotX + (e.clientY - prevY) * 0.01))
          prevX = e.clientX
          prevY = e.clientY
        }
        const onUp = () => {
          dragging = false
        }
        const onWheel = (e: WheelEvent) => {
          e.preventDefault()
          camera.position.z = Math.max(1.6, Math.min(8, camera.position.z + e.deltaY * 0.002))
        }

        const el = renderer.domElement
        el.addEventListener('pointerdown', onDown)
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
        el.addEventListener('wheel', onWheel, { passive: false })

        const tick = () => {
          if (disposed) return
          if (!dragging) rotY += 0.004
          root.rotation.y = rotY
          root.rotation.x = rotX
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
      renderer?.dispose()
      if (localBlobUrl) URL.revokeObjectURL(localBlobUrl)
    }
  }, [downloadPath, ext, is3d])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="bento-card flex w-full max-w-4xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            <CubeTransparent weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
            <bdi dir="ltr" className="font-mono-code text-sm font-bold">
              {attachment.originalFileName}
            </bdi>
          </div>
          <div className="flex items-center gap-2">
            {is3d && (
              <button
                type="button"
                onClick={() => setWireframe((w) => !w)}
                className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
              >
                <GridFour weight="duotone" size={15} />
                {wireframe
                  ? lang === 'ar'
                    ? 'عرض صلب'
                    : 'Solid Mesh'
                  : lang === 'ar'
                    ? 'شبكة Wireframe'
                    : 'Wireframe'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void downloadAuthedFile(downloadPath, attachment.originalFileName)}
              className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              <DownloadSimple weight="duotone" size={15} />
              {lang === 'ar' ? 'تحميل' : 'Download'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
            >
              <X weight="bold" size={15} />
            </button>
          </div>
        </div>

        <div className="relative h-[460px] w-full bg-[#141A20]">
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-white/75">
              {lang === 'ar' ? 'جاري تحميل المعاينة...' : 'Loading preview...'}
            </div>
          )}
          {error && (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-[#FF8A65]">
              {error}
            </div>
          )}
          {is3d && <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />}
          {isImage && blobUrl && (
            <img src={blobUrl} alt={attachment.originalFileName} className="h-full w-full object-contain p-4" />
          )}
          {isPdf && blobUrl && <iframe src={blobUrl} title={attachment.originalFileName} className="h-full w-full" />}
          {!is3d && !isImage && !isPdf && !loading && (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-xs text-white/75">
              <p>
                {lang === 'ar'
                  ? `ملف ${ext.toUpperCase()} جاهز للتحميل المباشر.`
                  : `${ext.toUpperCase()} file ready for download.`}
              </p>
              <button
                type="button"
                onClick={() => void downloadAuthedFile(downloadPath, attachment.originalFileName)}
                className="btn-coral cursor-pointer rounded-xl px-4 py-2 text-xs font-bold"
              >
                {lang === 'ar' ? 'تحميل الملف الآن' : 'Download Now'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
