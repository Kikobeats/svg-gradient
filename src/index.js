'use strict'

const GradientParser = require('gradient-parser')
const whoops = require('whoops')

const GradientError = whoops('GradientError')

const DEFAULT_ORIENTATION = { type: 'directional', value: 'bottom' }

const SIDE_POSITIONS = {
  left: { x1: '100%' },
  top: { y1: '100%' },
  right: { x2: '100%' },
  bottom: { y2: '100%' }
}

const MIN_COLOR_STOPS = 2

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

const isDrawable = gradients =>
  gradients.length === 1 &&
  gradients[0].type === 'linear-gradient' &&
  gradients[0].colorStops.length >= MIN_COLOR_STOPS

const gradientParser = css => {
  const gradients = parseGradients(css)
  if (!isDrawable(gradients)) {
    throw new GradientError({
      message:
        'Only a single linear-gradient with at least two colors is supported'
    })
  }
  return gradients[0]
}

const positionsForSide = side => {
  const positions = SIDE_POSITIONS[side]
  if (!positions) { throw new GradientError({ message: `Invalid orientation value: ${side}` }) }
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
    const anglePI = orientation.value * (Math.PI / 180)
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

module.exports = (css, props = {}) => {
  if (!css) return "<linearGradient id='lgrad' />"

  const { orientation, colorStops } = gradientParser(css)
  const { x1, x2, y1, y2 } = positionsForOrientation(orientation)

  const getColorStops = (colorStop, index) => {
    const offset = (index / (colorStops.length - 1)) * 100 + '%'
    let stopColor = 'rgb(0,0,0)'
    let stopOpacity = 1.0

    switch (colorStop.type) {
      case 'rgb': {
        const [r, g, b] = colorStop.value
        stopColor = `rgb(${r},${g},${b})`
        break
      }

      case 'rgba': {
        const [r, g, b, a] = colorStop.value
        stopColor = `rgb(${r},${g},${b})`
        stopOpacity = Number(a)
        break
      }

      case 'hex': {
        stopColor = `#${colorStop.value}`
        break
      }

      case 'literal': {
        stopColor = colorStop.value
        break
      }
    }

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
