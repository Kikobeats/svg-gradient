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
  'visitedtext'
]

const COLOR_KEYWORDS = new Set([
  ...Object.keys(namedColors),
  ...SYSTEM_COLORS,
  'currentcolor',
  'transparent'
])

const MIN_COLOR_STOPS = 2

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

const positionsForOrientation = (orientation = DEFAULT_ORIENTATION) => {
  const positions = {
    x1: '0%',
    x2: '0%',
    y1: '0%',
    y2: '0%'
  }

  if (orientation.type === 'angular') {
    const degrees = orientation.value * DEGREES_PER_UNIT[orientation.unit]
    const anglePI = degrees * (Math.PI / 180)
    positions.x1 = Math.round(50 + Math.sin(anglePI + Math.PI) * 50) + '%'
    positions.y1 = Math.round(50 + Math.cos(anglePI) * 50) + '%'
    positions.x2 = Math.round(50 + Math.sin(anglePI) * 50) + '%'
    positions.y2 = Math.round(50 + Math.cos(anglePI + Math.PI) * 50) + '%'
    return positions
  }

  return orientation.value
    .toLowerCase()
    .split(' ')
    .reduce(
      (acc, side) => Object.assign(acc, positionsForSide(side)),
      positions
    )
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
  const { x1, x2, y1, y2 } = positionsForOrientation(orientation)

  const getColorStops = (colorStop, index) => {
    const offset = (index / (colorStops.length - 1)) * 100 + '%'
    const { stopColor, stopOpacity = 1 } = toStopPaint(colorStop)

    return `<stop offset="${offset}" style="stop-color:${stopColor};stop-opacity:${stopOpacity}" />`
  }

  const linearGradient = `<linearGradient id="lgrad" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${colorStops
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
