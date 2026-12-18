'use strict'

const test = require('ava').default

const namedColors = require('color-name')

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
  'linear-gradient(red, blue), linear-gradient(green, yellow)',
  'linear-gradient(var(--brand), blue)',
  'linear-gradient(red, blu)',
  'linear-gradient(constructor, blue)',
  '   '
]) {
  test(`throw an error for a gradient it cannot draw: ${JSON.stringify(
    css
  )}`, t => {
    const error = t.throws(() => svgLinearGradient(css))
    t.true(error instanceof GradientError)
  })
}

const stopsOf = svg =>
  [...svg.matchAll(/stop-color:([^;]+);stop-opacity:([^"]+)"/g)].map(
    ([, color, opacity]) => `${color} ${opacity}`
  )

const assertSameVector = (t, css, expected) =>
  t.deepEqual(
    vectorOf(svgLinearGradient(css)),
    vectorOf(svgLinearGradient(expected)),
    css
  )

test('any run of whitespace separates the words of a direction', t => {
  for (const direction of [
    'to  top right',
    'to top  right',
    'to\n\ttop\nright'
  ]) {
    const svg = svgLinearGradient(`linear-gradient(${direction}, red, blue)`)
    t.deepEqual(stopsOf(svg), ['red 1', 'blue 1'], direction)
    t.deepEqual(vectorOf(svg), {
      x1: '0%',
      y1: '100%',
      x2: '100%',
      y2: '0%'
    })
  }
})

test('every angle unit is converted to degrees', t => {
  for (const angle of [
    '100grad',
    '1.5707963rad',
    '0.25turn',
    '90DEG',
    '.25TURN'
  ]) {
    assertSameVector(
      t,
      `linear-gradient(${angle}, red, blue)`,
      'linear-gradient(90deg, red, blue)'
    )
  }
})

test('a vendor prefixed direction names where the gradient starts', t => {
  for (const [legacy, standard] of [
    ['top', 'to bottom'],
    ['bottom', 'to top'],
    ['left', 'to right'],
    ['RIGHT', 'to left'],
    ['0deg', '90deg'],
    ['90deg', '0deg'],
    ['0.25turn', '0deg']
  ]) {
    for (const prefix of ['webkit', 'moz', 'o', 'ms']) {
      assertSameVector(
        t,
        `-${prefix}-linear-gradient(${legacy}, red, blue)`,
        `linear-gradient(${standard}, red, blue)`
      )
    }
  }
})

test('a vendor prefixed gradient keeps the default and "to" directions', t => {
  assertSameVector(
    t,
    '-webkit-linear-gradient(red, blue)',
    'linear-gradient(red, blue)'
  )
  for (const direction of ['to top', ' TO top']) {
    assertSameVector(
      t,
      `-webkit-linear-gradient(${direction}, red, blue)`,
      'linear-gradient(to top, red, blue)'
    )
  }
})

test('throw an error for a vendor prefixed center direction', t => {
  t.throws(
    () => svgLinearGradient('-webkit-linear-gradient(center, red, blue)'),
    {
      instanceOf: GradientError,
      message: 'Invalid orientation value: center'
    }
  )
})

test('every color notation keeps its color and opacity', t => {
  for (const [color, stop] of [
    ['#f00', '#f00 1'],
    ['rgb(1, 2, 3)', 'rgb(1,2,3) 1'],
    ['rgb(1 2 3 / 0.5)', 'rgb(1,2,3) 0.5'],
    ['rgba(1, 2, 3)', 'rgb(1,2,3) 1'],
    ['rgba(1, 2, 3, .5)', 'rgb(1,2,3) 0.5'],
    ['hsl(120, 50%, 25%)', 'hsl(120,50%,25%) 1'],
    ['hsl(120 50% 25% / 0.5)', 'hsl(120,50%,25%) 0.5'],
    ['hsla(120, 50%, 25%)', 'hsl(120,50%,25%) 1'],
    ['hsla(120, 50%, 25%, 0.5)', 'hsl(120,50%,25%) 0.5'],
    ['RebeccaPurple', 'RebeccaPurple 1'],
    ['transparent', 'transparent 1'],
    ['currentColor', 'currentColor 1'],
    ['CanvasText', 'CanvasText 1']
  ]) {
    const svg = svgLinearGradient(`linear-gradient(${color}, blue)`)
    t.deepEqual(stopsOf(svg), [stop, 'blue 1'], color)
  }
})

test('a vendor prefixed direction tolerates surrounding whitespace', t => {
  assertSameVector(
    t,
    ' \n -webkit-linear-gradient (top, red, blue)',
    'linear-gradient(to bottom, red, blue)'
  )
})

test('every CSS color keyword is accepted', t => {
  const systemColors = `AccentColor AccentColorText ActiveText ButtonBorder
    ButtonFace ButtonText Canvas CanvasText Field FieldText GrayText Highlight
    HighlightText LinkText Mark MarkText SelectedItem SelectedItemText
    VisitedText ActiveBorder ActiveCaption AppWorkspace Background
    ButtonHighlight ButtonShadow CaptionText InactiveBorder InactiveCaption
    InactiveCaptionText InfoBackground InfoText Menu MenuText Scrollbar
    ThreeDDarkShadow ThreeDFace ThreeDHighlight ThreeDLightShadow ThreeDShadow
    Window WindowFrame WindowText`.split(/\s+/)

  for (const color of [
    ...Object.keys(namedColors),
    ...systemColors,
    'transparent',
    'currentColor'
  ]) {
    const svg = svgLinearGradient(`linear-gradient(${color}, blue)`)
    t.is(stopsOf(svg)[0], `${color} 1`)
  }
})

test('a vendor prefixed corner names the corner the gradient starts at', t => {
  for (const [legacy, standard] of [
    ['left top', 'to right bottom'],
    ['top left', 'to right bottom'],
    ['BOTTOM  Right', 'to top left'],
    ['right\nbottom', 'to left top']
  ]) {
    assertSameVector(
      t,
      `-webkit-linear-gradient(${legacy}, red, blue)`,
      `linear-gradient(${standard}, red, blue)`
    )
  }
})

test('throw an error for a vendor prefixed corner of opposite sides', t => {
  t.throws(
    () => svgLinearGradient('-webkit-linear-gradient(top bottom, red, blue)'),
    { instanceOf: GradientError }
  )
})

test('an unprefixed side keyword keeps naming where the gradient ends', t => {
  assertSameVector(
    t,
    'linear-gradient(top, red, blue)',
    'linear-gradient(to top, red, blue)'
  )
})

const offsetsOf = svg =>
  [...svg.matchAll(/offset="([^"]+)"/g)].map(([, offset]) => offset)

test('color stop positions follow the CSS fix-up rules', t => {
  for (const [stops, offsets] of [
    ['red 90%, blue 100%', ['90%', '100%']],
    ['red, lime, blue', ['0%', '50%', '100%']],
    ['red 20%, lime, blue', ['20%', '60%', '100%']],
    ['red, lime, blue 50%', ['0%', '25%', '50%']],
    ['red, lime 10%, blue, white', ['0%', '10%', '55%', '100%']],
    ['red 60%, lime 40%, blue', ['60%', '60%', '100%']],
    ['red 10% 30%, blue', ['10%', '30%', '100%']],
    ['red 0px, blue 100%', ['0%', '100%']]
  ]) {
    const svg = svgLinearGradient(`linear-gradient(${stops})`)
    t.deepEqual(offsetsOf(svg), offsets, stops)
  }
})

test('a double position repeats the color', t => {
  const svg = svgLinearGradient('linear-gradient(red 10% 30%, blue)')
  t.deepEqual(stopsOf(svg), ['red 1', 'red 1', 'blue 1'])
})

test('positions outside the box extend the gradient line', t => {
  for (const [stops, vector, offsets] of [
    ['red, blue 200%', ['0%', '0%', '200%', '0%'], ['0%', '100%']],
    ['red -100%, blue', ['-100%', '0%', '100%', '0%'], ['0%', '100%']],
    [
      'red -50%, lime 50%, blue 150%',
      ['-50%', '0%', '150%', '0%'],
      ['0%', '50%', '100%']
    ]
  ]) {
    const svg = svgLinearGradient(`linear-gradient(to right, ${stops})`)
    const { x1, y1, x2, y2 } = vectorOf(svg)
    t.deepEqual([x1, y1, x2, y2], vector, stops)
    t.deepEqual(offsetsOf(svg), offsets, stops)
  }

  const vertical = svgLinearGradient('linear-gradient(red -100%, blue 200%)')
  t.deepEqual(vectorOf(vertical), {
    x1: '0%',
    y1: '-100%',
    x2: '0%',
    y2: '200%'
  })
})

for (const position of ['10px', '2em', 'calc(10% + 1px)', 'top']) {
  test(`throw an error for a color stop position it cannot draw: ${position}`, t => {
    t.throws(
      () => svgLinearGradient(`linear-gradient(red ${position}, blue)`),
      { instanceOf: GradientError, message: /Unsupported color stop position/ }
    )
  })
}

test('an angle reaches the corners like CSS does', t => {
  for (const [angle, expected] of [
    ['45deg', ['0%', '100%', '100%', '0%']],
    ['135deg', ['0%', '0%', '100%', '100%']],
    ['225deg', ['100%', '0%', '0%', '100%']],
    ['30deg', ['16%', '109%', '84%', '-9%']],
    ['-90deg', ['100%', '50%', '0%', '50%']]
  ]) {
    const { x1, y1, x2, y2 } = vectorOf(
      svgLinearGradient(`linear-gradient(${angle}, red, blue)`)
    )
    t.deepEqual([x1, y1, x2, y2], expected, angle)
  }
})

test('the largest stop position still draws finite coordinates', t => {
  const svg = svgLinearGradient('linear-gradient(red, blue 1000000%)')
  t.is(vectorOf(svg).y2, '1000000%')
  t.notRegex(
    svgLinearGradient('linear-gradient(red -1000000%, blue 1000000%)'),
    /Infinity|NaN/
  )
})

for (const huge of ['1000001%', '-1000001%', `1${'0'.repeat(400)}%`]) {
  test(`throw an error for a huge stop position: ${huge.slice(0, 12)}`, t => {
    t.throws(() => svgLinearGradient(`linear-gradient(red, blue ${huge})`), {
      instanceOf: GradientError,
      message: /Unsupported color stop position/
    })
  })
}

test('throw an error for an angle too large to draw', t => {
  t.throws(
    () =>
      svgLinearGradient(`linear-gradient(1${'0'.repeat(400)}deg, red, blue)`),
    { instanceOf: GradientError, message: /Invalid orientation value/ }
  )
})
