import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import modelUrl from '../character-assets/reconstructed/kitten-reference.glb?inline'

const turnAngle = degrees => (degrees % 360 + 360) % 360

function faceAt(angle) {
  if (angle < 14 || angle > 346) return 'front'
  if (angle < 54) return 'left'
  if (angle > 307) return 'right'
  return ''
}

function release(object) {
  const materials = new Set()
  const textures = new Set()
  object.traverse(node => {
    if (!node.isMesh) return
    node.geometry.dispose()
    for (const material of [node.material].flat()) {
      materials.add(material)
      if (material.map) textures.add(material.map)
    }
  })
  for (const material of materials) material.dispose()
  for (const texture of textures) {
    texture.image?.close?.()
    texture.dispose()
  }
}

export function useKittenOrbit(canvas, portrait, target) {
  const wake = useRef(null)

  useEffect(() => {
    const surface = canvas.current
    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas: surface, alpha: true, antialias: true, powerPreference: 'low-power' })
    } catch {
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65))
    renderer.setClearColor(0, 0)
    const scene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20)
    camera.position.set(0, 1.97, 8)
    camera.lookAt(0, 1.97, 0)
    const pivot = new THREE.Group()
    scene.add(pivot)

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    let current = 0
    let previousTime = 0
    let frame = 0
    let model
    let disposed = false
    let contextLost = false
    let viewport
    let drawnViewport = ''

    function requestRender() {
      if (!frame && model && !disposed && !contextLost) frame = requestAnimationFrame(render)
    }

    function render(time) {
      frame = 0
      if (disposed || contextLost) return
      if (viewport && viewport.key !== drawnViewport) {
        const { width, height, ratio, key } = viewport
        const halfHeight = Math.max(2.08, 1.04 * height / width)
        const halfWidth = halfHeight * width / height
        camera.left = -halfWidth
        camera.right = halfWidth
        camera.top = halfHeight
        camera.bottom = -halfHeight
        camera.updateProjectionMatrix()
        renderer.setDrawingBufferSize(width, height, ratio)
        drawnViewport = key
      }
      const dt = previousTime ? Math.min(40, time - previousTime) : 16
      const delta = target.current - current
      current = Math.abs(delta) < .09 || reduced ? target.current : current + delta * (1 - Math.exp(-dt / 33))
      pivot.rotation.y = THREE.MathUtils.degToRad(-current)
      renderer.render(scene, camera)
      // Hide the fallback after the first successful 3D draw.
      surface.dataset.ready = 'true'
      const angle = turnAngle(current)
      portrait.current.dataset.degrees = Math.round(angle) % 360
      portrait.current.dataset.face = faceAt(angle)
      previousTime = current !== target.current ? time : 0
      if (previousTime) requestRender()
    }

    const resize = new ResizeObserver(() => {
      const width = surface.clientWidth
      const height = surface.clientHeight
      if (!width || !height) return
      const ratio = Math.min(window.devicePixelRatio || 1, 1.65)
      viewport = { width, height, ratio, key: `${width}:${height}:${ratio}` }
      requestRender()
    })
    resize.observe(surface)

    function lost(event) {
      event.preventDefault()
      contextLost = true
      surface.dataset.ready = 'false'
    }

    function restored() {
      contextLost = false
      drawnViewport = ''
      requestRender()
    }

    surface.addEventListener('webglcontextlost', lost)
    surface.addEventListener('webglcontextrestored', restored)
    wake.current = requestRender
    new GLTFLoader().loadAsync(modelUrl).then(gltf => {
      if (disposed) {
        release(gltf.scene)
        return
      }
      model = gltf.scene
      pivot.add(model)
      requestRender()
    }).catch(() => {})

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      wake.current = null
      resize.disconnect()
      surface.removeEventListener('webglcontextlost', lost)
      surface.removeEventListener('webglcontextrestored', restored)
      if (model) release(model)
      renderer.dispose()
    }
  }, [canvas, portrait, target])

  return wake
}
