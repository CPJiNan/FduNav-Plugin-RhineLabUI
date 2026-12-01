import {type CSSProperties, useEffect, useRef} from 'react'

const letters: Record<string, [number, string]> = {
    W: [49, 'M3 7 L13 52 L25 20 L36 52 L46 7'],
    e: [32, 'M5 37 H28 C28 26 24 21 17 21 C8 21 4 28 4 37 C4 47 10 53 18 53 Q25 53 29 48'],
    l: [12, 'M6 7 V52'],
    c: [29, 'M26 25 Q23 21 17 21 C8 21 4 28 4 37 C4 47 9 53 17 53 Q23 53 27 48'],
    o: [33, 'M17 21 C8 21 4 28 4 37 C4 47 9 53 17 53 C25 53 29 46 29 37 C29 27 25 21 17 21'],
    m: [47, 'M4 52 V22 M4 34 Q6 21 15 21 Q24 21 24 33 V52 M24 33 Q26 21 35 21 Q43 21 43 33 V52'],
    t: [22, 'M9 12 V44 Q9 55 20 52 M3 23 H19'],
    F: [32, 'M6 52 V8 H30 M6 28 H25'],
    d: [34, 'M28 7 V52 M28 37 C28 27 24 21 17 21 C8 21 4 28 4 37 C4 47 9 53 17 53 Q26 53 28 42'],
    u: [33, 'M5 22 V42 Q5 53 15 53 Q25 53 28 40 M28 22 V52'],
    N: [39, 'M5 52 V8 L34 52 V8'],
    a: [33, 'M5 26 Q10 21 18 21 Q28 21 28 32 V52 M28 34 Q6 32 4 42 Q3 52 14 53 Q23 54 28 44'],
    v: [31, 'M3 22 L15.5 52 L28 22']
}

const message = 'Welcome to FduNav'
let width = 0
const strokes = [...message].map((letter, index) => {
    const offset = width
    const glyph = letters[letter]
    width += glyph ? glyph[0] + 2 : 16
    return glyph && <path key={index} transform={`translate(${offset} 0)`} d={glyph[1]} pathLength="1"
                          style={{'--letter-delay': `${index * 55}ms`} as CSSProperties}/>
})

export function Welcome({leaving, onComplete}: { leaving: boolean; onComplete: () => void }) {
    const holdTimer = useRef(0)
    useEffect(() => () => window.clearTimeout(holdTimer.current), [])

    return <div className="shelf-welcome" data-leaving={leaving} role="status" aria-label={message}>
        <div className="welcome-pair" aria-hidden="true">
            <svg className="welcome-compass" viewBox="0 0 512 512" fill="none" stroke="currentColor"
                 strokeWidth="33" strokeLinejoin="round" strokeLinecap="round">
                <path className="compass-ring" d="M256 106a150 150 0 1 1 0 300a150 150 0 1 1 0-300" pathLength="1"/>
                <path className="compass-needle" d="M322 189l-33 100-100 33 33-100Z" pathLength="1"/>
            </svg>
            <svg className="welcome-words" viewBox={`0 0 ${width} 64`} fill="none" stroke="currentColor"
                 strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round"
                 onAnimationEnd={event => {
                     if (event.target === event.currentTarget.lastElementChild && event.animationName === 'welcome-draw') {
                         holdTimer.current = window.setTimeout(onComplete, 800)
                     }
                 }}>{strokes}</svg>
        </div>
    </div>
}
