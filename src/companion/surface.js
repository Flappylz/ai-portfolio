import { elements, project, roi, vertexCount } from './jaw.js';

// Reproject the *current* lower face onto one articulated triangle mesh.
// Align the two lip boundaries, teeth and chin before texture sampling, so a
// transition never dissolves between two unregistered sets of teeth.
const vertex = `
  attribute vec2 position, uv0, uv1, uv2;
  attribute float coverage;
  attribute vec2 skin0, skin1;
  attribute vec3 skin2;
  varying vec2 a,b,c,d,e;
  varying vec3 f;
  varying float opacity;
  void main() {
    a = uv0; b = uv1; c = uv2;
    d = skin0; e = skin1; f = skin2;
    opacity = coverage;
    gl_Position = vec4(position, 0., 1.);
  }
`;
const fragment = `
  precision highp float;
  uniform sampler2D atlas;
  uniform vec3 weights, skinWeights;
  uniform bool contact;
  varying vec2 a,b,c,d,e;
  varying vec3 f;
  varying float opacity;
  void main() {
    vec3 color = texture2D(atlas, a).rgb * weights.x
      + texture2D(atlas, b).rgb * weights.y
      + texture2D(atlas, c).rgb * weights.z;
    if (contact) {
      vec3 skin = texture2D(atlas, d).rgb * skinWeights.x
        + texture2D(atlas, e).rgb * skinWeights.y
        + texture2D(atlas, f.xy).rgb * skinWeights.z;
      color = mix(color, skin, smoothstep(0.5, 8.0, f.z));
    }
    float edge = smoothstep(0., 1., opacity);
    gl_FragColor = vec4(color * edge, edge);
  }
`;

function shader(gl, program, type, text) {
  const object = gl.createShader(type);
  gl.shaderSource(object, text);
  gl.compileShader(object);
  gl.attachShader(program, object);
  gl.deleteShader(object);
}

export function createSurface() {
  const canvas = document.createElement('canvas');
  canvas.width = roi.w;
  canvas.height = roi.h;
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false,
    powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  if (!gl?.createShader) return;
  const program = gl.createProgram();
  shader(gl, program, gl.VERTEX_SHADER, vertex);
  shader(gl, program, gl.FRAGMENT_SHADER, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const weight = gl.getUniformLocation(program, 'weights');
  const stream = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, stream);
  const packed = new Float32Array(9 * vertexCount);
  gl.bufferData(gl.ARRAY_BUFFER, packed.byteLength, gl.DYNAMIC_DRAW);
  ['position', 'uv0', 'uv1', 'uv2', 'coverage'].forEach((name, i) => {
    const attr = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, i === 4 ? 1 : 2, gl.FLOAT, false, 36, i * 8);
  });
  // Only an actual lip seal needs a second set of texture coordinates.
  const skinWeight = gl.getUniformLocation(program, 'skinWeights');
  const contact = gl.getUniformLocation(program, 'contact');
  const skinStream = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skinStream);
  const skin = new Float32Array(7 * vertexCount);
  gl.bufferData(gl.ARRAY_BUFFER, skin.byteLength, gl.DYNAMIC_DRAW);
  ['skin0', 'skin1', 'skin2'].forEach((name, i) => {
    const attr = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, i === 2 ? 3 : 2, gl.FLOAT, false, 28, i * 8);
  });
  gl.bindBuffer(gl.ARRAY_BUFFER, stream);
  const indices = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, elements, gl.STATIC_DRAW);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.viewport(0, 0, roi.w, roi.h);
  let last, first = true;
  return {
    draw(frame, positions, shape, held = false) {
      if (gl.isContextLost()) throw Error('Surface lost');
      if (last !== frame || (frame.videoWidth && !held)) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, frame);
        if (first && gl.getError() !== gl.NO_ERROR) throw Error('Texture unavailable');
        last = frame;
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, project(packed, positions, shape, skin));
      gl.uniform1i(contact, shape.pose ? 1 : 0);
      if (shape.pose) {
        gl.bindBuffer(gl.ARRAY_BUFFER, skinStream);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, skin);
        gl.bindBuffer(gl.ARRAY_BUFFER, stream);
        gl.uniform3fv(skinWeight, shape.pose.weights);
      }
      gl.uniform3fv(weight, shape.weights);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, elements.length, gl.UNSIGNED_SHORT, 0);
      // Submit the initial work without waiting on synchronous readback.
      if (first) { gl.flush(); first = false; }
      return canvas;
    },
    close() {
      last = null;
      gl.deleteTexture(texture);
      gl.deleteBuffer(indices);
      gl.deleteBuffer(stream);
      gl.deleteBuffer(skinStream);
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
