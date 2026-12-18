'use strict'

const GradientParser = require('gradient-parser')
const namedColors = require('color-name')
const whoops = require('whoops')

const GradientError = whoops('GradientError')

const DEFAULT_ORIENTATION = { type: 'directional', value: 'bottom' }

const SIDE_POSITIONS = {
  left: { x1: '100%' },
  top: { y1: '100%' },
  right: { x2: '100%' },
  bottom: { y2: '100%' }
}

const OPPOSITE_SIDES = {
  left: 'right',
  top: 'bottom',
  right: 'left',
  bottom: 'top'
}

const DEGREES_PER_UNIT = {
  deg: 1,
  grad: 0.9,
  rad: 180 / Math.PI,
  turn: 360
}

const ANGLE_UNIT = /[\d.](deg|grad|rad|turn)\b/gi

const VENDOR_PREFIX = /^-(webkit|moz|o|ms)-/i

const LEGACY_SIDES =
  /^(-(?:webkit|moz|o|ms)-linear-gradient ?\( ?)((?:top|right|bottom|left)(?: (?:top|right|bottom|left))?)/i

const SYSTEM_COLORS = [
  'accentcolor',
  'accentcolortext',
  'activetext',
  'buttonborder',
  'buttonface',
  'buttontext',
  'canvas',
  'canvastext',
  'field',
  'fieldtext',
  'graytext',
  'highlight',
  'highlighttext',
  'linktext',
  'mark',
  'marktext',
  'selecteditem',
  'selecteditemtext',
  'visitedtext',
  'activeborder',
  'activecaption',
  'appworkspace',
  'background',
  'buttonhighlight',
  'buttonshadow',
  'captiontext',
  'inactiveborder',
  'inactivecaption',
  'inactivecaptiontext',
  'infobackground',
  'infotext',
  'menu',
  'menutext',
  'scrollbar',
  'threeddarkshadow',
  'threedface',
  'threedhighlight',
  'threedlightshadow',
  'threedshadow',
  'window',
  'windowframe',
  'windowtext'
]

const COLOR_KEYWORDS = new Set([
  ...Object.keys(namedColors),
  ...SYSTEM_COLORS,
  'currentcolor',
  'transparent'
])

const MIN_COLOR_STOPS = 2

const MAX_STOP_POSITION = 1e6

const toStandardSides = (_, opening, sides) => {
  const endSides = sides
    .toLowerCase()
    .split(' ')
    .map(side => OPPOSITE_SIDES[side])
  return `${opening}to ${endSides.join(' ')}`
}

const normalizeCss = css =>
  String(css)
    .trim()
    .replace(/\s+/g, ' ')
    .replace(ANGLE_UNIT, angle => angle.toLowerCase())
    .replace(LEGACY_SIDES, toStandardSides)

const parseGradients = css => {
  try {
    return GradientParser.parse(css)
  } catch (cause) {
    throw new GradientError({
      message: 'Invalid CSS gradient',
      cause
    })
  }
}

const isDrawableColor = ({ type, value }) => {
  if (type === 'var') return false
  if (type === 'literal') return COLOR_KEYWORDS.has(value.toLowerCase())
  return true
}

const isDrawable = gradients =>
  gradients.length === 1 &&
  gradients[0].type === 'linear-gradient' &&
  gradients[0].colorStops.length >= MIN_COLOR_STOPS &&
  gradients[0].colorStops.every(isDrawableColor)

const fromLegacyAngle = ({ type, value, unit }) => ({
  type,
  value: 90 - value * DEGREES_PER_UNIT[unit],
  unit: 'deg'
})

const gradientParser = css => {
  const normalizedCss = normalizeCss(css)
  const gradients = parseGradients(normalizedCss)
  if (!isDrawable(gradients)) {
    throw new GradientError({
      message:
        'Only a single linear-gradient with at least two colors is supported'
    })
  }

  const { orientation, colorStops } = gradients[0]
  const isLegacyAngle =
    orientation &&
    orientation.type === 'angular' &&
    VENDOR_PREFIX.test(normalizedCss)

  return {
    orientation: isLegacyAngle ? fromLegacyAngle(orientation) : orientation,
    colorStops
  }
}

const positionsForSide = side => {
  const positions = SIDE_POSITIONS[side]
  if (!positions) {
    throw new GradientError({ message: `Invalid orientation value: ${side}` })
  }
  return positions
}

const positionsForAngle = ({ value, unit }) => {
  const degrees = value * DEGREES_PER_UNIT[unit]
  if (!Number.isFinite(degrees)) {
    throw new GradientError({ message: `Invalid orientation value: ${value}` })
  }

  const radians = degrees * (Math.PI / 180)
  const sin = Math.sin(radians)
  const cos = Math.cos(radians)
  const length = Math.abs(sin) + Math.abs(cos)
  const percentage = direction => Math.round(50 + direction * length * 50) + '%'

  return {
    x1: percentage(-sin),
    y1: percentage(cos),
    x2: percentage(sin),
    y2: percentage(-cos)
  }
}

const positionsForOrientation = (orientation = DEFAULT_ORIENTATION) => {
  if (orientation.type === 'angular') return positionsForAngle(orientation)

  return orientation.value
    .toLowerCase()
    .split(' ')
    .reduce((acc, side) => Object.assign(acc, positionsForSide(side)), {
      x1: '0%',
      x2: '0%',
      y1: '0%',
      y2: '0%'
    })
}

const toOffset = ({ type, value }) => {
  const offset = Number(value)
  const isPercentage = type === '%' && Math.abs(offset) <= MAX_STOP_POSITION
  if (isPercentage || offset === 0) return offset
  throw new GradientError({
    message: `Unsupported color stop position: ${value} (${type})`
  })
}

const toPositionedStops = colorStops =>
  colorStops.reduce((acc, colorStop) => {
    const offsets = [colorStop.length, colorStop.length2]
      .filter(Boolean)
      .map(toOffset)

    if (!offsets.length) acc.push({ colorStop })
    for (const offset of offsets) acc.push({ colorStop, offset })
    return acc
  }, [])

const resolveOffsets = stops => {
  const offsets = stops.map(({ offset }) => offset)
  const last = offsets.length - 1
  if (offsets[0] === undefined) offsets[0] = 0
  if (offsets[last] === undefined) offsets[last] = 100

  let previous = 0
  for (let index = 1; index <= last; index++) {
    if (offsets[index] === undefined) continue
    offsets[index] = Math.max(offsets[index], offsets[previous])
    const gap = index - previous
    const distance = offsets[index] - offsets[previous]
    for (let step = 1; step < gap; step++) {
      offsets[previous + step] = offsets[previous] + (step / gap) * distance
    }
    previous = index
  }

  return offsets
}

const fitGradientLine = ({ x1, y1, x2, y2 }, offsets) => {
  const start = Math.min(0, offsets[0])
  const end = Math.max(100, offsets[offsets.length - 1])
  if (start === 0 && end === 100) return { line: { x1, y1, x2, y2 }, offsets }

  const pointAt = (from, to, offset) =>
    parseFloat(from) +
    ((parseFloat(to) - parseFloat(from)) * offset) / 100 +
    '%'

  return {
    line: {
      x1: pointAt(x1, x2, start),
      y1: pointAt(y1, y2, start),
      x2: pointAt(x1, x2, end),
      y2: pointAt(y1, y2, end)
    },
    offsets: offsets.map(offset => ((offset - start) / (end - start)) * 100)
  }
}

const toStopPaint = ({ type, value }) => {
  switch (type) {
    case 'rgb':
    case 'rgba': {
      const [r, g, b, alpha = 1] = value
      return { stopColor: `rgb(${r},${g},${b})`, stopOpacity: Number(alpha) }
    }

    case 'hsl':
    case 'hsla': {
      const [h, s, l, alpha = 1] = value
      return { stopColor: `hsl(${h},${s}%,${l}%)`, stopOpacity: Number(alpha) }
    }

    case 'hex':
      return { stopColor: `#${value}` }

    default:
      return { stopColor: value }
  }
}

module.exports = (css, props = {}) => {
  if (!css) return "<linearGradient id='lgrad' />"

  const { orientation, colorStops } = gradientParser(css)
  const stops = toPositionedStops(colorStops)
  const { line, offsets } = fitGradientLine(
    positionsForOrientation(orientation),
    resolveOffsets(stops)
  )
  const { x1, x2, y1, y2 } = line

  const getColorStops = ({ colorStop }, index) => {
    const offset = offsets[index] + '%'
    const { stopColor, stopOpacity = 1 } = toStopPaint(colorStop)

    return `<stop offset="${offset}" style="stop-color:${stopColor};stop-opacity:${stopOpacity}" />`
  }

  const linearGradient = `<linearGradient id="lgrad" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops
    .map(getColorStops)
    .join('')}</linearGradient>`

  const htmlProps = Object.keys(props).reduce((acc, key) => {
    const value = props[key]
    return `${acc} ${key}="${value}"`
  }, '')

  return `
    <svg xmlns="http://www.w3.org/2000/svg" ${htmlProps}>
      <defs>
      ${linearGradient}
      </defs>
      <rect x="0" y="0" width="100%" height="100%" fill="url(#lgrad)"/>
    </svg>
    `
}

module.exports.GradientError = GradientError
