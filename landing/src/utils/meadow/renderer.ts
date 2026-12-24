// Menggambar padang rumput dengan WebGL2. Angin dihitung di GPU, jadi puluhan ribu helai
// bisa bergerak terus tanpa membebani JavaScript: tiap frame hanya waktu yang berubah.
import { BLADE_STRIDE, buildMeadow, type MeadowLayer } from './geometry'

/** Kursor dalam px kanvas; `strength` 0..1 seberapa kuat rumput terdorong. */
export interface Pointer {
  x: number
  y: number
  strength: number
}

export interface MeadowRenderer {
  resize(width: number, height: number, scale: number): void
  draw(seconds: number, pointer: Pointer): void
  destroy(): void
}

const GROUND_VERTEX = `#version 300 es
layout(location = 0) in vec2 position;
layout(location = 1) in vec3 color;
uniform vec2 size;
out vec3 vColor;
void main() {
  vColor = color;
  gl_Position = vec4(position.x / size.x * 2.0 - 1.0, 1.0 - position.y / size.y * 2.0, 0.0, 1.0);
}`

// shape: (sisi -1..1, posisi di sepanjang helai 0..1).
const BLADE_VERTEX = `#version 300 es
layout(location = 0) in vec2 shape;
layout(location = 1) in vec4 base;   // x, y, panjang, condong
layout(location = 2) in vec4 style;  // r, g, b, lebar
layout(location = 3) in vec3 extra;  // fase, awal, akhir
uniform vec2 size;
uniform float time;
uniform vec3 pointer;           // x, y, kekuatan
out vec3 vColor;
void main() {
  float t = mix(extra.y, extra.z, shape.y);
  // Gelombang angin berjalan dari kiri ke kanan, ditambah getaran kecil tiap helai.
  float wave = sin(time * 1.6 - base.x * 0.011 + base.y * 0.008);
  float gust = max(0.0, sin(time * 0.55 - base.x * 0.0028));
  float flutter = sin(time * 3.1 + extra.x) * 0.3;
  float bend = base.w + (wave * 0.55 + gust * 0.9 + flutter) * base.z * 0.3;
  // Helai di dekat kursor rebah menjauhinya.
  float near = pointer.z * exp(-pow(distance(vec2(base.x, base.y - base.z * 0.5), pointer.xy) / 80.0, 2.0));
  bend += clamp((base.x - pointer.x) / 24.0, -1.0, 1.0) * near * base.z * 1.4;
  float taper = extra.y > 0.5 ? 1.0 : 1.0 - shape.y * 0.85;
  float x = base.x + bend * t * t + shape.x * style.w * 0.5 * taper;
  float y = base.y - base.z * t + (abs(bend) * 0.18 + near * base.z * 0.45) * t * t;
  vColor = style.rgb;
  gl_Position = vec4(x / size.x * 2.0 - 1.0, 1.0 - y / size.y * 2.0, 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision mediump float;
in vec3 vColor;
out vec4 fragment;
void main() {
  fragment = vec4(vColor, 1.0);
}`

const BLADE_SHAPE = new Float32Array([-1, 0, 1, 0, -1, 0.35, 1, 0.35, -1, 0.68, 1, 0.68, 0, 1])
const FLOAT = Float32Array.BYTES_PER_ELEMENT

interface HillBuffers {
  ground: WebGLVertexArrayObject
  groundVertices: number
  blades: WebGLVertexArrayObject
  bladeCount: number
  buffers: WebGLBuffer[]
}

function program(gl: WebGL2RenderingContext, vertex: string) {
  const result = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type) as WebGLShader
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(result, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(result)
  return {
    program: result,
    size: gl.getUniformLocation(result, 'size'),
    time: gl.getUniformLocation(result, 'time'),
    pointer: gl.getUniformLocation(result, 'pointer'),
  }
}

function buffer(gl: WebGL2RenderingContext, data: Float32Array): WebGLBuffer {
  const result = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, result)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  return result
}

/** Atribut dari buffer yang sedang terikat; `divisor` 1 = satu nilai per helai. */
function attribute(
  gl: WebGL2RenderingContext,
  index: number,
  size: number,
  stride: number,
  offset: number,
  divisor = 0,
) {
  gl.enableVertexAttribArray(index)
  gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride * FLOAT, offset * FLOAT)
  gl.vertexAttribDivisor(index, divisor)
}

/** `null` jika browser tidak mendukung WebGL2. */
export function createMeadowRenderer(canvas: HTMLCanvasElement, layer: MeadowLayer): MeadowRenderer | null {
  const gl = canvas.getContext('webgl2', { antialias: true })
  if (!gl) return null

  const ground = program(gl, GROUND_VERTEX)
  const blade = program(gl, BLADE_VERTEX)
  const shape = buffer(gl, BLADE_SHAPE)
  let hills: HillBuffers[] = []
  let size: [number, number] = [0, 0]

  function release() {
    for (const hill of hills) {
      gl?.deleteVertexArray(hill.ground)
      gl?.deleteVertexArray(hill.blades)
      for (const item of hill.buffers) gl?.deleteBuffer(item)
    }
    hills = []
  }

  return {
    resize(width, height, scale) {
      release()
      size = [width, height]
      canvas.width = Math.round(width * scale)
      canvas.height = Math.round(height * scale)
      gl.viewport(0, 0, canvas.width, canvas.height)

      hills = buildMeadow(width, height, layer).map((geometry) => {
        const groundArray = gl.createVertexArray()
        gl.bindVertexArray(groundArray)
        const groundBuffer = buffer(gl, geometry.ground)
        attribute(gl, 0, 2, 5, 0)
        attribute(gl, 1, 3, 5, 2)

        const bladeArray = gl.createVertexArray()
        gl.bindVertexArray(bladeArray)
        gl.bindBuffer(gl.ARRAY_BUFFER, shape)
        attribute(gl, 0, 2, 2, 0)
        const bladeBuffer = buffer(gl, geometry.blades)
        attribute(gl, 1, 4, BLADE_STRIDE, 0, 1)
        attribute(gl, 2, 4, BLADE_STRIDE, 4, 1)
        attribute(gl, 3, 3, BLADE_STRIDE, 8, 1)
        gl.bindVertexArray(null)

        return {
          ground: groundArray,
          groundVertices: geometry.ground.length / 5,
          blades: bladeArray,
          bladeCount: geometry.blades.length / BLADE_STRIDE,
          buffers: [groundBuffer, bladeBuffer],
        }
      })
    },

    draw(seconds, pointer) {
      gl.clear(gl.COLOR_BUFFER_BIT)
      // Bukit digambar dari belakang ke depan.
      for (const hill of hills) {
        gl.useProgram(ground.program)
        gl.uniform2f(ground.size, ...size)
        gl.bindVertexArray(hill.ground)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, hill.groundVertices)

        gl.useProgram(blade.program)
        gl.uniform2f(blade.size, ...size)
        gl.uniform1f(blade.time, seconds)
        gl.uniform3f(blade.pointer, pointer.x, pointer.y, pointer.strength)
        gl.bindVertexArray(hill.blades)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, BLADE_SHAPE.length / 2, hill.bladeCount)
      }
    },

    destroy() {
      release()
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
