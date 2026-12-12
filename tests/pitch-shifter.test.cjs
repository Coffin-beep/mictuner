const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { test } = require('node:test')

function loadPitchProcessor() {
  const processors = new Map()
  const sandbox = {
    AudioWorkletProcessor: class AudioWorkletProcessor {},
    Float32Array,
    Math,
    sampleRate: 48_000,
    registerProcessor: (name, processor) => processors.set(name, processor),
  }
  const source = fs.readFileSync(path.join(__dirname, '../public/audio/pitch-shifter-processor.js'), 'utf8')
  vm.runInNewContext(source, sandbox, { filename: 'pitch-shifter-processor.js' })
  return processors.get('mictune-pitch-shifter')
}

function measurePitch(processorClass, semitones) {
  const processor = new processorClass()
  const sampleRate = 48_000
  const blockSize = 128
  const rendered = []
  let cursor = 0

  for (let block = 0; block < 400; block += 1) {
    const input = new Float32Array(blockSize)
    const output = new Float32Array(blockSize)
    for (let sample = 0; sample < blockSize; sample += 1) {
      input[sample] = Math.sin((2 * Math.PI * 440 * (cursor + sample)) / sampleRate)
    }
    cursor += blockSize
    processor.process([[input]], [[output]], { semitones: new Float32Array([semitones]) })
    rendered.push(...output)
  }

  const analysis = rendered.slice(10_000, rendered.length - 5_000)
  let positiveCrossings = 0
  for (let index = 1; index < analysis.length; index += 1) {
    if (analysis[index - 1] <= 0 && analysis[index] > 0) positiveCrossings += 1
  }
  return positiveCrossings * sampleRate / analysis.length
}

test('the pitch shifter preserves the original pitch at zero semitones', () => {
  const PitchProcessor = loadPitchProcessor()
  const measured = measurePitch(PitchProcessor, 0)
  assert.ok(Math.abs(measured - 440) < 4, `expected about 440 Hz, got ${measured.toFixed(1)} Hz`)
})

test('the pitch shifter raises and lowers the voice by the selected semitones', () => {
  const PitchProcessor = loadPitchProcessor()
  const raised = measurePitch(PitchProcessor, 5)
  const lowered = measurePitch(PitchProcessor, -5)

  assert.ok(Math.abs(raised - 440 * 2 ** (5 / 12)) < 25, `expected about 587 Hz, got ${raised.toFixed(1)} Hz`)
  assert.ok(Math.abs(lowered - 440 * 2 ** (-5 / 12)) < 25, `expected about 330 Hz, got ${lowered.toFixed(1)} Hz`)
})

test('the pitch shifter supports live vibrato for a trembling voice effect', () => {
  const PitchProcessor = loadPitchProcessor()
  const descriptors = PitchProcessor.parameterDescriptors
  assert.ok(descriptors.some((descriptor) => descriptor.name === 'vibratoCents'))
  assert.ok(descriptors.some((descriptor) => descriptor.name === 'vibratoRateHz'))

  const vibratoProcessor = new PitchProcessor()
  const steadyProcessor = new PitchProcessor()
  let cursor = 0
  let difference = 0
  let comparedSamples = 0

  for (let block = 0; block < 80; block += 1) {
    const input = new Float32Array(128)
    const vibratoOutput = new Float32Array(128)
    const steadyOutput = new Float32Array(128)
    for (let sample = 0; sample < input.length; sample += 1) {
      input[sample] = Math.sin((2 * Math.PI * 220 * (cursor + sample)) / 48_000)
    }
    cursor += input.length

    vibratoProcessor.process([[input]], [[vibratoOutput]], {
      semitones: new Float32Array([3]),
      vibratoCents: new Float32Array([65]),
      vibratoRateHz: new Float32Array([5.5]),
    })
    steadyProcessor.process([[input]], [[steadyOutput]], {
      semitones: new Float32Array([3]),
      vibratoCents: new Float32Array([0]),
      vibratoRateHz: new Float32Array([5.5]),
    })

    if (block < 10) continue
    for (let sample = 0; sample < input.length; sample += 1) {
      assert.ok(Number.isFinite(vibratoOutput[sample]))
      difference += Math.abs(vibratoOutput[sample] - steadyOutput[sample])
      comparedSamples += 1
    }
  }

  assert.ok(difference / comparedSamples > 0.001, 'vibrato should change the processed live signal')
})
