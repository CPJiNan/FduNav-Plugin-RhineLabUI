import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {layers} from './layers'

function fileLabel() {
    const paper = document.createElement('canvas')
    paper.width = 512
    paper.height = 238
    const ctx = paper.getContext('2d')!
    ctx.fillStyle = '#e9e5db'
    ctx.fillRect(0, 0, 512, 238)
    ctx.strokeStyle = ctx.fillStyle = '#24251e'
    ctx.lineWidth = 4
    ctx.strokeRect(4, 4, 504, 230)
    ctx.font = 'bold 36px Arial'
    ctx.fillText('FDUNAV', 20, 60)
    ctx.font = '20px Arial'
    ctx.fillText('CAMPUS ARCHIVE', 20, 90)
    ctx.fillRect(18, 104, 476, 3)
    ctx.font = 'bold 67px Arial'
    ctx.fillText('NO.001', 16, 194)
    ctx.font = '52px Arial'
    ctx.fillText('∞', 423, 191)
    const texture = new THREE.CanvasTexture(paper)
    texture.colorSpace = THREE.SRGBColorSpace
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(.99, .46),
        new THREE.MeshBasicMaterial({map: texture, toneMapped: false, depthWrite: false}))
    mesh.position.set(-1.36, 3.04, .255)
    return mesh
}

export function createAssembly(canvas: HTMLCanvasElement, onReady: () => void, onError: () => void) {
    const renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'})
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#eae5e1')
    const fog = new THREE.Fog('#eae5e1', 13.5, 26.5)
    scene.fog = fog
    const room = new RoomEnvironment()
    const generator = new THREE.PMREMGenerator(renderer)
    const environment = generator.fromScene(room, .04)
    room.dispose()
    generator.dispose()
    scene.environment = environment.texture
    scene.environmentIntensity = .48
    const key = new THREE.DirectionalLight('#fff7ed', 1.4)
    key.position.set(-6, 14, -5)
    const fill = new THREE.DirectionalLight('#ffffff', .6)
    fill.position.set(7, 8, -10)
    scene.add(key, fill, new THREE.HemisphereLight('#fffaf5', '#b4a18c', .65))
    const camera = new THREE.PerspectiveCamera(34, 1, .3, 120)
    const controls = new OrbitControls(camera, canvas)
    camera.position.set(7.2, 3.8, 12)
    controls.minDistance = 5
    controls.maxDistance = 28
    controls.maxTargetRadius = 5
    controls.rotateSpeed = .65
    controls.zoomSpeed = controls.panSpeed = .7
    controls.listenToKeyEvents(canvas)
    controls.update()
    controls.saveState()

    const groups = layers.map(() => new THREE.Group())
    const plate = new THREE.Group()
    plate.add(...groups)
    plate.position.y = -1.85
    scene.add(plate)
    let glass: THREE.MeshPhysicalMaterial | undefined
    let disposed = false
    let spread = 1
    let target = 1
    let clear = true
    let raf = 0
    let last = 0
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

    function render(time: number) {
        raf = 0
        if (disposed) return
        const dt = Math.min(.05, (time - last) / 1000)
        last = time
        spread = reduced.matches ? target : THREE.MathUtils.damp(spread, target, 6, dt)
        if (Math.abs(target - spread) < .001) spread = target
        groups.forEach((group, index) => group.position.z = layers[index].depth * spread)
        fog.near = Math.max(0, camera.position.length() - 1)
        fog.far = camera.position.length() + 12
        renderer.render(scene, camera)
        if (spread !== target) draw()
    }

    function draw() {
        if (!disposed && !raf) raf = requestAnimationFrame(render)
    }

    function resize() {
        const {width, height} = canvas.getBoundingClientRect()
        if (!width || !height) return
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
        renderer.setSize(width, height, false)
        camera.aspect = width / height
        camera.zoom = Math.min(1, camera.aspect / 1.15)
        camera.updateProjectionMatrix()
        draw()
    }

    function surface(value: boolean) {
        clear = value
        if (!glass) return
        glass.roughness = clear ? .025 : .42
        glass.transmission = clear ? .985 : .9
        glass.thickness = clear ? .018 : .12
        glass.attenuationDistance = clear ? 8 : 2
        draw()
    }

    function release(object: THREE.Object3D) {
        object.traverse(child => {
            if (!(child instanceof THREE.Mesh)) return
            child.geometry.dispose()
            child.material.map?.dispose()
            child.material.dispose()
        })
    }

    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    controls.addEventListener('change', draw)
    resize()
    new GLTFLoader().load('./assets/archive-assembly.glb', ({scene: model}) => {
        if (disposed) {
            release(model);
            return
        }
        for (const child of [...model.children]) {
            if (!(child instanceof THREE.Mesh)) continue
            const group = layers.findIndex(layer => layer.id === child.userData.assemblyPart)
            if (group < 0) continue
            const material = child.material as THREE.MeshPhysicalMaterial
            const name = material.name.replace(/\.\d+$/, '')
            material.envMapIntensity = .6
            if (name === 'Frosted_Polymer') {
                glass = material
                glass.color.set('#fffdfa')
                glass.ior = 1.46
                glass.attenuationColor.set('#eee6df')
                surface(clear)
            } else if (name === 'Optical_Edges' || name === 'Subsurface_Optics') {
                material.color.set(name === 'Optical_Edges' ? '#d4c7be' : '#b9aba1')
                material.roughness = name === 'Optical_Edges' ? .26 : .48
                material.transmission = 0
            } else if (name === 'Optical_Diffuser') {
                material.color.set('#e2dad4')
                material.roughness = .7
                material.transmission = 0
            } else if (name === 'Ivory_Edges') {
                material.color.set('#f0e7df')
                material.transmission = .65
                material.thickness = .04
                material.roughness = .31
            }
            groups[group].add(child)
        }
        groups[1].add(fileLabel())
        draw()
        onReady()
    }, undefined, () => {
        if (!disposed) onError()
    })
    canvas.addEventListener('webglcontextlost', onError)
    return {
        surface,
        explode(value: boolean) {
            target = Number(value);
            draw()
        },
        reset() {
            controls.reset();
            draw()
        },
        dispose() {
            disposed = true
            cancelAnimationFrame(raf)
            observer.disconnect()
            controls.dispose()
            canvas.removeEventListener('webglcontextlost', onError)
            release(plate)
            environment.dispose()
            renderer.dispose()
            renderer.forceContextLoss()
        }
    }
}

