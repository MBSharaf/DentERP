import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'

export type CrownStageIndex = 0 | 1 | 2 | 3

interface DentalCrown3DProps {
  /** 0 = CAD Design, 1 = CAM Milling, 2 = Layering, 3 = Final Glaze */
  stage: CrownStageIndex
  /** Optional VITA shade hex (e.g. #EFE6CE for A2) applied in Layering/Glazing stages */
  shadeHex?: string
  /** Allow drag-to-orbit 360° */
  interactive?: boolean
  /** Compact mode for Case Workstation shade preview */
  compact?: boolean
  className?: string
}

interface StageLook {
  color: string
  rough: number
  coat: number
  wire: number
  ring: number
  scan: number
  trans: number
  metal: number
}

// Tailored strictly to Denttag palette (#76ABAE Clinical Teal, #303841 Slate, #FF5722 Coral Laser, Porcelain)
const STAGE_LOOKS: StageLook[] = [
  // 0: CAD Design — luminous translucent clinical teal glass + precision wireframe + coral scan plane
  { color: '#76ABAE', rough: 0.08, coat: 1.0, wire: 0.58, ring: 0.25, scan: 0.95, trans: 0.85, metal: 0.05 },
  // 1: CAM Milling — matte milled zirconia blank + twin rotating CNC toolpath rings
  { color: '#F3F2EE', rough: 0.9, coat: 0.05, wire: 0.0, ring: 1.0, scan: 0.15, trans: 0.0, metal: 0.02 },
  // 2: Ceramic Layering — warm satin dentin ceramic with subtle translucency
  { color: '#EBDAC0', rough: 0.42, coat: 0.35, wire: 0.0, ring: 0.12, scan: 0.0, trans: 0.08, metal: 0.0 },
  // 3: Final Glaze — mirror-clearcoat glossy porcelain matched to VITA shade
  { color: '#F4ECDA', rough: 0.11, coat: 1.0, wire: 0.0, ring: 0.0, scan: 0.0, trans: 0.04, metal: 0.0 },
]

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function createAnatomicalCrownGeometry(radial = 96, profile = 38): THREE.LatheGeometry {
  const pts = [
    [0.6, -0.42],
    [0.68, -0.3],
    [0.78, -0.1],
    [0.81, 0.08],
    [0.79, 0.24],
    [0.71, 0.36],
    [0.57, 0.44],
    [0.39, 0.46],
    [0.2, 0.42],
    [0.0, 0.38],
  ].map(([x, y]) => new THREE.Vector2(x, y))

  const geo = new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(profile), radial)
  const pos = geo.attributes.position
  const v = new THREE.Vector3()

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const theta = Math.atan2(v.z, v.x)
    const r = Math.hypot(v.x, v.z)
    // Anatomical mesio-distal molar proportion
    v.x *= 1.1
    v.z *= 0.93
    // Four occlusal cusps + central developmental groove
    const top = smoothstep(0.15, 0.46, v.y)
    const cusp = Math.pow(0.5 + 0.5 * Math.cos(4 * theta + Math.PI / 4), 1.65)
    const ridge = smoothstep(0.05, 0.55, r) * (1 - smoothstep(0.62, 0.8, r))
    v.y += top * ridge * cusp * 0.145 - top * (1 - smoothstep(0.0, 0.25, r)) * 0.042
    v.y += top * 0.014 * Math.sin(theta * 7 + r * 9)
    pos.setXYZ(i, v.x, v.y, v.z)
  }

  geo.computeVertexNormals()
  geo.center()
  return geo
}

function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene()
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(12, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0x161d24, side: THREE.BackSide }),
  )
  envScene.add(room)

  const addPanel = (
    w: number,
    h: number,
    color: number,
    position: [number, number, number],
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    )
    mesh.position.set(...position)
    mesh.lookAt(0, 0, 0)
    envScene.add(mesh)
  }

  // Overhead clinical softbox + Clinical Teal side fill + warm subtle Coral edge accent
  addPanel(7, 2.5, 0xffffff, [0, 5.2, 0.5])
  addPanel(2.6, 4.5, 0x9fd0d3, [5.0, 1.4, 2.2])
  addPanel(2.4, 3.6, 0x76abae, [-5.0, 0.6, -2.0])
  addPanel(1.6, 2.2, 0xff8a65, [0.5, -3.5, 4.5])

  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTex = pmrem.fromScene(envScene, 0.04).texture
  pmrem.dispose()
  return envTex
}

export function DentalCrown3D({
  stage,
  shadeHex,
  interactive = true,
  compact = false,
  className = '',
}: DentalCrown3DProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<number>(stage)
  const shadeRef = useRef<string | undefined>(shadeHex)
  const [webglFailed, setWebglFailed] = useState(false)

  useEffect(() => {
    stageRef.current = stage
  }, [stage])

  useEffect(() => {
    shadeRef.current = shadeHex
  }, [shadeHex])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      // No WebGL here: show the static fallback on the next frame.
      requestAnimationFrame(() => setWebglFailed(true))
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.display = 'block'
    renderer.domElement.setAttribute('aria-hidden', 'true')
    host.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const envTex = createStudioEnvironment(renderer)
    scene.environment = envTex

    const camera = new THREE.PerspectiveCamera(compact ? 30 : 31, 1, 0.1, 50)
    camera.position.set(0, 1.85, compact ? 3.85 : 3.95)
    camera.lookAt(0, -0.05, 0)

    scene.add(new THREE.HemisphereLight(0xf5f5f5, 0x1e262e, 0.7))
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.3)
    keyLight.position.set(3.2, 4.5, 3.2)
    scene.add(keyLight)

    const tealRim = new THREE.DirectionalLight(0x76abae, 2.2)
    tealRim.position.set(-3.5, 1.4, -2.6)
    scene.add(tealRim)

    const coralAccent = new THREE.PointLight(0xff5722, 1.1, 8)
    coralAccent.position.set(2.4, -1.2, 2.2)
    scene.add(coralAccent)

    // Main sculpted crown mesh
    const crownGeo = createAnatomicalCrownGeometry()
    const crownMat = new THREE.MeshPhysicalMaterial({
      color: STAGE_LOOKS[0].color,
      roughness: 0.1,
      metalness: 0.04,
      transparent: true,
      side: THREE.DoubleSide,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      thickness: 0.95,
      ior: 1.48,
      iridescence: 0.35,
      iridescenceIOR: 1.32,
    })
    const crownMesh = new THREE.Mesh(crownGeo, crownMat)

    // CAD Wireframe lattice overlay (Design stage)
    const wireGeo = createAnatomicalCrownGeometry(36, 13)
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x9fd0d3,
      wireframe: true,
      transparent: true,
      opacity: 0.5,
    })
    const wireMesh = new THREE.Mesh(wireGeo, wireMat)
    wireMesh.scale.setScalar(1.006)

    // Twin precision CNC Milling orbital rings
    const ringTealGeo = new THREE.TorusGeometry(1.24, 0.011, 10, 140)
    const ringTealMat = new THREE.MeshBasicMaterial({
      color: 0x76abae,
      transparent: true,
      opacity: 0,
    })
    const ringTeal = new THREE.Mesh(ringTealGeo, ringTealMat)
    ringTeal.rotation.x = Math.PI / 2.25

    const ringCoralGeo = new THREE.TorusGeometry(1.08, 0.008, 10, 120)
    const ringCoralMat = new THREE.MeshBasicMaterial({
      color: 0xff5722,
      transparent: true,
      opacity: 0,
    })
    const ringCoral = new THREE.Mesh(ringCoralGeo, ringCoralMat)
    ringCoral.rotation.x = Math.PI / 2.7
    ringCoral.rotation.y = 0.5

    // Vertical laser scan ring sweeping smoothly in CAD Design stage
    const scanRingGeo = new THREE.TorusGeometry(0.96, 0.012, 10, 110)
    const scanRingMat = new THREE.MeshBasicMaterial({
      color: 0xff5722,
      transparent: true,
      opacity: 0,
    })
    const scanRing = new THREE.Mesh(scanRingGeo, scanRingMat)
    scanRing.rotation.x = Math.PI / 2

    // Subtle floating clinical studio dust particles
    const particleCount = compact ? 18 : 34
    const particlePositions = new Float32Array(particleCount * 3)
    for (let i = 0; i < particleCount; i++) {
      const radius = 1.25 + Math.random() * 0.9
      const angle = Math.random() * Math.PI * 2
      particlePositions[i * 3] = Math.cos(angle) * radius
      particlePositions[i * 3 + 1] = (Math.random() - 0.5) * 1.6
      particlePositions[i * 3 + 2] = Math.sin(angle) * radius
    }
    const particlesGeo = new THREE.BufferGeometry()
    particlesGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3))
    const particlesMat = new THREE.PointsMaterial({
      color: 0x9fd0d3,
      size: compact ? 0.03 : 0.036,
      transparent: true,
      opacity: 0.55,
      sizeAttenuation: true,
    })
    const particles = new THREE.Points(particlesGeo, particlesMat)

    const rootGroup = new THREE.Group()
    rootGroup.add(crownMesh, wireMesh, ringTeal, ringCoral, scanRing)
    scene.add(rootGroup)
    scene.add(particles)

    // Animation & orbit state
    const cA = new THREE.Color()
    const cB = new THREE.Color()
    let currentStage = stageRef.current
    let elapsed = 0
    let dragging = false
    let dragStartX = 0
    let dragStartY = 0
    let velY = 0
    let velX = 0
    let tiltTargetX = 0
    let tiltTargetZ = 0
    let visible = true
    let rafId = 0
    let lastTime = performance.now()

    const applyStageLook = (s: number) => {
      const clamped = Math.max(0, Math.min(3, s))
      const i = Math.min(3, Math.floor(clamped))
      const j = Math.min(3, i + 1)
      const frac = clamped - i

      const lookA = { ...STAGE_LOOKS[i] }
      const lookB = { ...STAGE_LOOKS[j] }

      // Tint Layering / Glazing dynamically to live VITA shade if provided
      if (shadeRef.current) {
        if (i >= 2) lookA.color = shadeRef.current
        if (j >= 2) lookB.color = shadeRef.current
      }

      const mix = (k: Exclude<keyof StageLook, 'color'>) =>
        lookA[k] + (lookB[k] - lookA[k]) * frac

      crownMat.color.copy(cA.set(lookA.color)).lerp(cB.set(lookB.color), frac)
      crownMat.roughness = mix('rough')
      crownMat.clearcoat = mix('coat')
      crownMat.metalness = mix('metal')
      crownMat.transmission = mix('trans')
      crownMat.iridescence = 0.38 * mix('trans')
      crownMat.depthWrite = crownMat.transmission < 0.5

      wireMat.opacity = mix('wire')
      wireMesh.visible = wireMat.opacity > 0.01

      const ringAlpha = mix('ring')
      ringTealMat.opacity = ringAlpha * 0.88
      ringCoralMat.opacity = ringAlpha * 0.72
      ringTeal.visible = ringAlpha > 0.01
      ringCoral.visible = ringAlpha > 0.01

      const scanAlpha = mix('scan')
      scanRingMat.opacity = scanAlpha * 0.85
      scanRing.visible = scanAlpha > 0.01
    }

    const resize = () => {
      const w = host.clientWidth
      const h = host.clientHeight
      if (!w || !h) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      if (reducedMotion) {
        applyStageLook(stageRef.current)
        renderer.render(scene, camera)
      }
    }

    const renderFrame = (dt: number) => {
      elapsed += dt
      currentStage = reducedMotion
        ? stageRef.current
        : currentStage + (stageRef.current - currentStage) * Math.min(1, dt * 4.5)

      applyStageLook(currentStage)

      if (!reducedMotion) {
        // Gentle levitation + auto-spin + drag inertia
        rootGroup.position.y = Math.sin(elapsed * 1.45) * 0.06
        rootGroup.rotation.y += (dragging ? 0 : dt * 0.42) + velY
        rootGroup.rotation.x +=
          (tiltTargetX - rootGroup.rotation.x) * Math.min(1, dt * 3.5) + velX
        rootGroup.rotation.z +=
          (tiltTargetZ - rootGroup.rotation.z) * Math.min(1, dt * 3.5)

        velY *= 0.92
        velX *= 0.92

        // Animated rings & vertical laser scan
        ringTeal.rotation.z += dt * 1.35
        ringCoral.rotation.z -= dt * 1.9
        scanRing.position.y = Math.sin(elapsed * 2.1) * 0.42
        const sPulse = 0.82 + 0.16 * Math.cos(elapsed * 2.1)
        scanRing.scale.set(sPulse, sPulse, 1)

        particles.rotation.y -= dt * 0.14
      } else {
        rootGroup.rotation.set(0.12, 0.55 + currentStage * 0.7, 0)
      }

      renderer.render(scene, camera)
    }

    const tick = (now: number) => {
      rafId = 0
      if (!visible || document.hidden) return
      const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000))
      lastTime = now
      renderFrame(dt)
      rafId = requestAnimationFrame(tick)
    }

    const startLoop = () => {
      if (!reducedMotion && !rafId) {
        lastTime = performance.now()
        rafId = requestAnimationFrame(tick)
      }
    }

    // Drag to orbit 360° + subtle hover parallax
    const onPointerDown = (e: PointerEvent) => {
      if (!interactive) return
      dragging = true
      dragStartX = e.clientX
      dragStartY = e.clientY
      host.setPointerCapture(e.pointerId)
    }

    const onPointerMove = (e: PointerEvent) => {
      if (dragging) {
        const dx = e.clientX - dragStartX
        const dy = e.clientY - dragStartY
        dragStartX = e.clientX
        dragStartY = e.clientY
        velY = dx * 0.011
        velX = dy * 0.006
        return
      }
      const rect = host.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
        tiltTargetX = Math.max(-0.35, Math.min(0.35, ny * 0.24))
        tiltTargetZ = Math.max(-0.22, Math.min(0.22, -nx * 0.15))
      }
    }

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return
      dragging = false
      try {
        host.releasePointerCapture(e.pointerId)
      } catch {
        // Ignore if pointer already released
      }
    }

    const onPointerLeave = () => {
      if (!dragging) {
        tiltTargetX = 0
        tiltTargetZ = 0
      }
    }

    const ro = new ResizeObserver(resize)
    ro.observe(host)

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) startLoop()
    })
    io.observe(host)

    const onVisibility = () => {
      if (!document.hidden) startLoop()
    }
    document.addEventListener('visibilitychange', onVisibility)

    if (interactive) {
      host.addEventListener('pointerdown', onPointerDown)
      host.addEventListener('pointermove', onPointerMove, { passive: true })
      host.addEventListener('pointerup', onPointerUp)
      host.addEventListener('pointercancel', onPointerUp)
      host.addEventListener('pointerleave', onPointerLeave)
    }

    resize()
    applyStageLook(stageRef.current)
    if (reducedMotion) {
      renderer.render(scene, camera)
    } else {
      startLoop()
    }

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      host.removeEventListener('pointerdown', onPointerDown)
      host.removeEventListener('pointermove', onPointerMove)
      host.removeEventListener('pointerup', onPointerUp)
      host.removeEventListener('pointercancel', onPointerUp)
      host.removeEventListener('pointerleave', onPointerLeave)
      crownGeo.dispose()
      crownMat.dispose()
      wireGeo.dispose()
      wireMat.dispose()
      ringTealGeo.dispose()
      ringTealMat.dispose()
      ringCoralGeo.dispose()
      ringCoralMat.dispose()
      scanRingGeo.dispose()
      scanRingMat.dispose()
      particlesGeo.dispose()
      particlesMat.dispose()
      envTex.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [compact, interactive])

  if (webglFailed) {
    return (
      <div className={`flex items-center justify-center ${className}`}>
        <svg viewBox="0 0 160 140" className="h-32 w-36" fill="none" aria-hidden="true">
          <ellipse cx="80" cy="112" rx="54" ry="12" stroke="#76ABAE" strokeWidth="1.2" strokeDasharray="4 3" opacity="0.65" />
          <path
            d="M28 74 C24 44, 46 22, 64 30 C74 34, 86 34, 96 30 C114 22, 136 44, 132 74 C129 96, 114 110, 80 110 C46 110, 31 96, 28 74 Z"
            fill="rgba(118,171,174,0.22)"
            stroke="#9FD0D3"
            strokeWidth="1.8"
          />
        </svg>
      </div>
    )
  }

  return (
    <div
      ref={hostRef}
      className={`select-none ${interactive ? 'cursor-grab active:cursor-grabbing' : ''} ${className}`}
      style={{ touchAction: 'none' }}
    />
  )
}
