'use strict'

const test = require('ava').default

const svgLinearGradient = require('../src')

const { GradientError } = require('../src')

test('rgba', t => {
  t.snapshot(
    svgLinearGradient(
      'linear-gradient(90deg, rgba(153,218,255,1) 0%, rgba(0,128,128,1) 100%)'
    )
  )
})

test('hex', t => {
  t.snapshot(
    svgLinearGradient(
      'linear-gradient(90deg, rgba(153,218,255,1) 0%, rgba(0,128,128,1) 100%)'
    )
  )
})

test('directional', t => {
  t.snapshot(svgLinearGradient('linear-gradient(to bottom, #4A00E0, #8E2DE2)'))
})

test('throw an error if the gradient is not valid', t => {
  const error = t.throws(() =>
    svgLinearGradient(
      'linear-gradient(to%20right%2C%20%23000046%2C%20%231cb5e0)'
    )
  )

  t.is(error.message, 'Invalid CSS gradient')
  t.truthy(error.cause)
  t.true(error instanceof GradientError)
})

const vectorOf = svg => {
  const [, x1, y1, x2, y2] = svg.match(
    /x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"/
  )
  return { x1, y1, x2, y2 }
}

test('without a direction, the gradient goes to bottom', t => {
  t.deepEqual(vectorOf(svgLinearGradient('linear-gradient(red, blue)')), {
    x1: '0%',
    y1: '0%',
    x2: '0%',
    y2: '100%'
  })
})

test('a corner direction goes from the opposite corner', t => {
  t.deepEqual(
    vectorOf(svgLinearGradient('linear-gradient(to top right, red, blue)')),
    {
      x1: '0%',
      y1: '100%',
      x2: '100%',
      y2: '0%'
    }
  )
  t.deepEqual(
    vectorOf(svgLinearGradient('linear-gradient(to bottom left, red, blue)')),
    {
      x1: '100%',
      y1: '0%',
      x2: '0%',
      y2: '100%'
    }
  )
})

test('a corner direction is the same in either order', t => {
  t.deepEqual(
    vectorOf(svgLinearGradient('linear-gradient(to left top, red, blue)')),
    vectorOf(svgLinearGradient('linear-gradient(to top left, red, blue)'))
  )
})

test('a direction is case insensitive', t => {
  t.deepEqual(
    vectorOf(svgLinearGradient('linear-gradient(TO Top RIGHT, red, blue)')),
    vectorOf(svgLinearGradient('linear-gradient(to top right, red, blue)'))
  )
})

test('throw an error for a direction it cannot draw', t => {
  const error = t.throws(() =>
    svgLinearGradient('linear-gradient(center, red, blue)')
  )
  t.true(error instanceof GradientError)
})

for (const css of [
  'repeating-linear-gradient(red, blue)',
  'radial-gradient(red, blue)',
  'linear-gradient(red)',
  'linear-gradient(red, blue), linear-gradient(green, yellow)'
]) {
  test(`throw an error for a gradient it cannot draw: ${css}`, t => {
    const error = t.throws(() => svgLinearGradient(css))
    t.true(error instanceof GradientError)
  })
}
