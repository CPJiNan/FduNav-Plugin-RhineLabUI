import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import type {Cell, ShelfSections} from './shelf-sections'

const smooth = (value: number) => {
    const t = T.MathUtils.clamp(value, 0, 1)
    return t * t * t * (10 + t * (-15 + 6 * t))
}
const same = (a: Cell, b: Cell | null) => !!b && a.row === b.row && a.slot === b.slot
const mix = T.MathUtils.lerp

function advance(value: number, velocity: number, goal: number, dt: number) {
    const offset = value - goal
    const rate = 8
    const impulse = velocity + rate * offset
    const decay = Math.exp(-rate * dt)
    return {value: goal + (offset + impulse * dt) * decay, velocity: (velocity - rate * impulse * dt) * decay}
}

function field(slot: number, row: number) {
    const age = 1.51 - Math.abs(slot) * .065
    const shoulder = Math.max(-.42, 2.15 - .17 * (Math.hypot(slot, 1) - 1))
    return shoulder * (smooth(age / .62) + .18 * Math.sin(age * 5.1) * Math.exp(-Math.max(0, age) * 1.3) * smooth(age / .16))
        * (.25 + .75 * Math.exp(-.5 * (row / .55) ** 2))
}

export function createShelf(canvas: HTMLCanvasElement, initial: Cell, sections: ShelfSections, ready: () => void, failed: () => void) {
    const {entryMeta, sectionAt} = sections
    const renderer = new T.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'})
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    const scene = new T.Scene()
    const paper = new T.Color(getComputedStyle(canvas).getPropertyValue('--shelf-paper').trim())
    scene.background = paper
    const fog = new T.Fog(paper, 140, 165)
    scene.fog = fog
    const room = new RoomEnvironment()
    const generator = new T.PMREMGenerator(renderer)
    const environment = generator.fromScene(room, .04)
    generator.dispose()
    room.dispose()
    scene.environment = environment.texture
    scene.environmentIntensity = .48
    const key = new T.DirectionalLight('#fff8f2', 1.4)
    key.position.set(-6, 14, -5)
    const fill = new T.DirectionalLight('white', .6)
    fill.position.set(7, 8, -10)
    scene.add(key, fill, new T.HemisphereLight('#fff9f4', '#b39b85', .65))

    const camera = new T.PerspectiveCamera(4, 1, 1, 220)
    const detailedCard = new T.Group()
    scene.add(detailedCard)
    const batches: T.InstancedMesh<T.BufferGeometry, T.MeshPhysicalMaterial>[] = []
    const shellParts = ['Frosted_Polymer', 'Ivory_Edges', 'Titanium_Fasteners', 'Index_Inlay', 'Optical_Diffuser']
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const modelBounds = new T.Box3()
    const box = new T.Box3()
    const position = new T.Vector3()
    const hit = new T.Vector3()
    const raycaster = new T.Raycaster()
    const frustum = new T.Frustum()
    const projection = new T.Matrix4()
    const matrix = new T.Matrix4()
    const visible: Array<Cell & { x: number; y: number; z: number }> = []
    const hoverLifts = new Map<string, number>()
    const labelCanvas = document.createElement('canvas')
    labelCanvas.width = 512
    labelCanvas.height = 238
    const ink = labelCanvas.getContext('2d')!
    const label = new T.CanvasTexture(labelCanvas)
    label.colorSpace = T.SRGBColorSpace
    const plateLabel = new T.Mesh(new T.PlaneGeometry(.99, .46), new T.MeshBasicMaterial({
        map: label,
        transparent: true,
        depthWrite: false,
        toneMapped: false
    }))
    plateLabel.position.set(-1.36, 3.04, .255)
    detailedCard.add(plateLabel)
    let cell = initial
    const focus = {...cell}
    const velocity = {row: 0, slot: 0}
    let destination = initial
    let waveStart = -Infinity
    let idleTimer = 0
    let hover: Cell | null = null
    let last = 0
    let frame = 0
    let disposed = false
    let loaded = false
    let progress = 0
    let target = 0
    let finish: (() => void) | undefined
    let entrance: { start: number; done: () => void } | null = null
    const direction = new T.Vector3()
    const entranceDirection = new T.Vector3(-.79, .61, .045).normalize()
    const arrayDirection = new T.Vector3(-Math.sin(59 * Math.PI / 180) * Math.cos(19 * Math.PI / 180),
        Math.sin(19 * Math.PI / 180), Math.cos(59 * Math.PI / 180) * Math.cos(19 * Math.PI / 180))
    const front = new T.Vector3(-.025, .018, 1).normalize()

    let printedNumber = 0
    let openingLift = 0

    function updateLabel(card: Cell) {
        const {entry, number} = sectionAt(card)
        if (printedNumber === number) return
        printedNumber = number
        ink.fillStyle = '#ebe7dd'
        ink.fillRect(0, 0, 512, 238)
        ink.strokeStyle = ink.fillStyle = '#252620'
        ink.strokeRect(3, 3, 506, 232)
        ink.font = 'bold 36px Arial'
        ink.fillText('FDUNAV', 15, 54)
        ink.font = '24px sans-serif'
        ink.textAlign = 'right'
        ink.fillText(entryMeta(entry).label, 497, 54, 330)
        ink.textAlign = 'left'
        ink.fillRect(15, 88, 482, 2)
        ink.font = '64px Arial'
        ink.fillText('NO.' + String(number).padStart(3, '0'), 14, 184)
        label.needsUpdate = true
    }

    function draw(now: number) {
        frame = 0
        if (!loaded || disposed || document.hidden) return
        const dt = T.MathUtils.clamp((now - last) / 1000, 0, .35)
        last = now
        const step = reduced.matches ? 1 : dt / 1.55
        progress += Math.sign(target - progress) * Math.min(Math.abs(target - progress), step)
        const pull = smooth(progress / .58)
        const zoom = smooth((progress - .22) / .78)
        plateLabel.material.opacity = 1 - smooth((zoom - .64) / .36)
        for (const axis of ['row', 'slot'] as const) {
            const next = advance(focus[axis], velocity[axis], destination[axis], dt)
            focus[axis] = reduced.matches ? destination[axis] : next.value
            velocity[axis] = reduced.matches ? 0 : next.velocity
        }
        const width = canvas.clientWidth, height = canvas.clientHeight
        if (!width || !height) return
        camera.aspect = width / height
        const arrival = entrance && !reduced.matches ? smooth((now - entrance.start) / 1750) : 1
        const span = mix(mix(9.4, 7.33, arrival) * Math.max(1, (16 / 9) / camera.aspect), Math.min(3.66, 4.85 / camera.aspect), zoom)
        const distance = mix(140, 72, zoom)
        direction.copy(entranceDirection).lerp(arrayDirection, arrival).lerp(front, zoom).normalize()
        const seconds = now / 1000
        const age = (now - waveStart) / 1000
        const cellPosition = (row: number, slot: number) => {
            let y = -4.6 + field(slot - focus.slot, row - focus.row)
            if (!reduced.matches && pull < 1) {
                const idle = .075 * Math.sin(seconds * Math.PI / 4 + slot * .3 - row * .45)
                    + .027 * Math.sin(seconds * Math.PI * 2 / 13 - slot * .17 + row * .3)
                let ripple = 0
                if (age < 2.8) {
                    const phase = Math.hypot(slot - cell.slot, (row - cell.row) * 2.2) - age * 8
                    ripple = .8 * smooth(age / .2) * Math.exp(-age * 1.15 - .5 * (phase / 3.4) ** 2) * Math.cos(phase * .58)
                }
                y += (idle + ripple) * (1 - pull)
            }
            return position.set((row - focus.row) * 5.2, y, (slot - focus.slot) * .62 - 2.17)
        }
        let moving = false
        const hoveredKey = hover ? hover.row + ':' + hover.slot : ''
        if (hoveredKey && !hoverLifts.has(hoveredKey)) hoverLifts.set(hoveredKey, 0)
        for (const [id, lift] of hoverLifts) {
            const goal = id === hoveredKey ? .85 : 0
            const next = mix(lift, goal, reduced.matches ? 1 : 1 - Math.exp(-14 * dt))
            if (Math.abs(next - goal) > .001) moving = true
            if (goal === 0 && next < .001) hoverLifts.delete(id)
            else hoverLifts.set(id, next)
        }
        const inTransition = target === 1 || progress > 0
        const detailCell = inTransition ? cell : hover
        detailedCard.visible = detailCell !== null
        const aim = new T.Vector3(-1.091, -.045, .481)
        if (detailCell) {
            updateLabel(detailCell)
            detailedCard.position.copy(cellPosition(detailCell.row, detailCell.slot))
            detailedCard.position.y += inTransition ? mix(openingLift, 4.05, pull) : hoverLifts.get(hoveredKey) ?? 0
            aim.lerp(position.copy(detailedCard.position).add(new T.Vector3(0, 1.85, 0)), zoom)
        }
        camera.position.copy(aim).addScaledVector(direction, distance)
        camera.lookAt(aim)
        camera.fov = T.MathUtils.radToDeg(2 * Math.atan(span / (2 * distance)))
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        fog.near = distance + mix(5, -1, zoom)
        fog.far = distance + mix(25, 12, zoom)
        frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
        visible.length = 0
        const rowCenter = Math.round(focus.row), slotCenter = Math.round(focus.slot)
        let count = 0
        if (zoom < .995) {
            for (let row = rowCenter - 7; row <= rowCenter + 7; row++) {
                for (let slot = slotCenter - 45; slot <= slotCenter + 45; slot++) {
                    const detailed = detailCell?.row === row && detailCell.slot === slot
                    cellPosition(row, slot)
                    if (detailed) position.copy(detailedCard.position)
                    else position.y += hoverLifts.get(row + ':' + slot) ?? 0
                    box.copy(modelBounds).translate(position)
                    if (!frustum.intersectsBox(box) || position.distanceTo(camera.position) > fog.far + 4) continue
                    visible.push({row, slot, x: position.x, y: position.y, z: position.z})
                    if (detailed) continue
                    matrix.makeTranslation(position.x, position.y, position.z)
                    batches[0].setMatrixAt(count++, matrix)
                }
            }
        }
        for (const batch of batches) batch.count = count
        batches[0].instanceMatrix.needsUpdate = true
        renderer.render(scene, camera)
        if (entrance && arrival === 1) {
            const done = entrance.done
            entrance = null
            done()
        }
        if (target === 1 && progress === 1 && finish) {
            const done = finish
            finish = undefined
            done()
        }
        const scrolling = Math.abs(focus.slot - destination.slot) + Math.abs(focus.row - destination.row) > .001
        if (entrance || moving || progress !== target || scrolling || (!reduced.matches && target === 0 && age < 2.8)) {
            frame = requestAnimationFrame(draw)
        } else if (!target && !reduced.matches) {
            idleTimer = window.setTimeout(() => {
                idleTimer = 0;
                frame = requestAnimationFrame(draw)
            }, 55)
        }
    }

    function schedule() {
        window.clearTimeout(idleTimer)
        if (!frame && !disposed && loaded && !document.hidden) {
            last = performance.now()
            frame = requestAnimationFrame(draw)
        }
    }

    function resize() {
        renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
        renderer.setSize(Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight), false)
        schedule()
    }

    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    reduced.addEventListener('change', schedule)
    document.addEventListener('visibilitychange', schedule)
    const loader = new GLTFLoader()
    void loader.loadAsync('./assets/archive-cassette.glb').then(({scene: model}) => {
        model.updateMatrixWorld(true)
        model.traverse(object => {
            if (!(object instanceof T.Mesh)) return
            const geometry = object.geometry as T.BufferGeometry
            const material = object.material as T.MeshPhysicalMaterial
            if (disposed) {
                geometry.dispose();
                material.dispose();
                return
            }
            const name = material.name.split('.')[0]
            if (name === 'Carbon_Ink') {
                geometry.dispose();
                material.dispose();
                return
            }
            geometry.applyMatrix4(object.matrixWorld)
            geometry.computeBoundingBox()
            modelBounds.union(geometry.boundingBox!)
            material.envMapIntensity = .6
            if (name === 'Frosted_Polymer') {
                material.color.set('#fffdfa')
                material.transmission = .98
                material.roughness = .045
                material.thickness = .035
                material.ior = 1.46
            }
            if (name === 'Optical_Diffuser') {
                material.color.set('#e2dad4');
                material.transmission = 0
            }
            if (name === 'Optical_Edges' || name === 'Subsurface_Optics') material.transmission = 0
            detailedCard.add(new T.Mesh(geometry, material))
            if (!shellParts.includes(name)) return
            const arrayMaterial = material.clone()
            if (name === 'Frosted_Polymer') {
                arrayMaterial.color.set('#f6eee0')
                arrayMaterial.transmission = .78
                arrayMaterial.roughness = .28
                arrayMaterial.thickness = .12
            }
            if (name === 'Ivory_Edges') {
                arrayMaterial.color.set('#f9f4e5');
                arrayMaterial.transmission = 0
            }
            if (name === 'Optical_Diffuser') arrayMaterial.color.set('#775e47')
            if (name === 'Index_Inlay') arrayMaterial.color.set('#e4d6c5')
            const batch = new T.InstancedMesh(geometry, arrayMaterial, 15 * 91)
            batch.frustumCulled = false
            if (batches.length) batch.instanceMatrix = batches[0].instanceMatrix
            batches.push(batch)
            scene.add(batch)
        })
        if (disposed) return
        loaded = true
        resize()
        ready()
    }).catch(() => {
        if (!disposed) failed()
    })
    canvas.addEventListener('webglcontextlost', failed)
    return {
        enter(done: () => void) {
            entrance = {start: performance.now(), done}
            schedule()
        },
        endEntrance() {
            if (!entrance) return
            entrance = null
            schedule()
        },
        select(next: Cell, track = next) {
            if (!same(next, cell)) waveStart = performance.now()
            cell = next
            destination = track
            schedule()
        },
        hover(next: Cell | null) {
            if (next ? same(next, hover) : !hover) return
            hover = next
            schedule()
        },
        pick(x: number, y: number): Cell | null {
            const rect = canvas.getBoundingClientRect()
            raycaster.setFromCamera(new T.Vector2(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height), camera)
            let closest: Cell | null = null, distance = Infinity
            for (const item of visible) {
                box.copy(modelBounds).translate(position.set(item.x, item.y, item.z))
                if (!raycaster.ray.intersectBox(box, hit)) continue
                const d = hit.distanceToSquared(raycaster.ray.origin)
                if (d < distance) {
                    distance = d;
                    closest = item
                }
            }
            return closest && {row: closest.row, slot: closest.slot}
        },
        surface(open: boolean, done?: () => void) {
            if (open && target === 0) openingLift = hoverLifts.get(cell.row + ':' + cell.slot) ?? 0
            if (!open) openingLift = 0
            target = Number(open)
            finish = done
            hover = null
            last = performance.now()
            schedule()
        },
        dispose() {
            disposed = true
            observer.disconnect()
            document.removeEventListener('visibilitychange', schedule)
            reduced.removeEventListener('change', schedule)
            window.clearTimeout(idleTimer)
            cancelAnimationFrame(frame)
            canvas.removeEventListener('webglcontextlost', failed)
            for (const batch of batches) {
                batch.material.dispose();
                batch.dispose()
            }
            detailedCard.traverse(object => {
                if (object instanceof T.Mesh) {
                    object.geometry.dispose();
                    object.material.dispose()
                }
            })
            label.dispose()
            environment.dispose()
            renderer.dispose()
            renderer.forceContextLoss()
        }
    }
}
