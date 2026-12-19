import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import { stableUnit } from '../site/assets/js/pile-layout';

const vertex = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2));
  gl_Position = vec4(p*2.0-1.0,0.0,1.0);
}`;
const fragment = `#version 300 es
precision highp float;
uniform sampler2D glyph;
uniform vec2 viewport;
uniform float t, seed, density, mode;
out vec4 outColor;
float ink(vec2 p) {
  if (any(greaterThan(abs(p-.5),vec2(.495)))) return 0.;
  return texture(glyph,p).r;
}
void main(){
  vec2 uv=gl_FragCoord.xy/viewport;
  vec2 screen=(uv-.5)*vec2(viewport.x/viewport.y,1.);
  vec2 p=screen*vec2(.62,1.18)+.5;
  float bend=sin(screen.y*12.+t+seed);
  p.x+=.035*bend+.018*sin(screen.x*18.-t*1.4);
  p.y+=.022*sin(screen.x*11.+t);
  if(mode > 1.5) {
    float radius=length(screen);
    float angle=atan(screen.y,screen.x)+seed+sin(radius*9.-t)*.22;
    p=vec2(cos(angle),sin(angle))*radius*vec2(.82,1.25)+.5;
  }
  float intensity=0.;
  // Multiple samples of the actual word silhouette make parallel bands
  // that break and rejoin as they cross its strokes and counters.
  for(int i=0;i<10;i++){
    float n=float(i);
    vec2 offset=vec2(cos(seed+n*.85),sin(seed+n*.85))*(.012+n*.017);
    vec2 q=(p-.5)*(1.+n*.16)+.5+offset;
    float edge=abs(ink(q+vec2(.005,0.))-ink(q-vec2(.005,0.)))
      +abs(ink(q+vec2(0.,.006))-ink(q-vec2(0.,.006)));
    float fringe=ink(q)*pow(.5+.5*sin((screen.y+.08*bend)*density*5.+n*.7),8.)*.28;
    if(mode>.5 && mode<1.5) {
      // Project the silhouette through moving, staggered scan strips.
      float strip=floor(screen.y*density*.48+n*.65);
      q.x+=sin(strip*1.9+seed+t*.72)*.067;
      float gate=smoothstep(.25,.49,fract(screen.y*density*.48+n*.65));
      intensity+=ink(q)*gate*.18/(1.+n*.16);
    } else intensity+=(edge*.25+fringe)/(1.+n*.13);
  }
  float vignette=1.-smoothstep(.13,.94,length(screen*vec2(.75,1.1)));
  outColor=vec4(vec3(.87),min(.76,intensity*.85)*vignette);
}`;
function shader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}
export default function GlyphField({ word, opacity, density, drift, field }) {
  const ref = useRef(null),
    reduced = useReducedMotion();
  useEffect(() => {
    const canvas = ref.current,
      gl = canvas.getContext('webgl2', {
        alpha: true,
        antialias: false,
        premultipliedAlpha: false,
      });
    if (!gl) return;
    const program = gl.createProgram();
    let vs, fs;
    try {
      vs = shader(gl, gl.VERTEX_SHADER, vertex);
      fs = shader(gl, gl.FRAGMENT_SHADER, fragment);
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw new Error(gl.getProgramInfoLog(program));
    } catch {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      gl.deleteProgram(program);
      return;
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    const wordCanvas = document.createElement('canvas');
    wordCanvas.width = 512;
    wordCanvas.height = 256;
    const ctx = wordCanvas.getContext('2d');
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, 512, 256);
    ctx.font = 'bold 144px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'white';
    ctx.fillText(word, 256, 128, 440);
    const texture = gl.createTexture(),
      vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      wordCanvas,
    );
    gl.useProgram(program);
    const viewport = gl.getUniformLocation(program, 'viewport'),
      time = gl.getUniformLocation(program, 't');
    gl.uniform1f(
      gl.getUniformLocation(program, 'seed'),
      stableUnit(word) * 6.28,
    );
    gl.uniform1f(gl.getUniformLocation(program, 'density'), density);
    gl.uniform1f(gl.getUniformLocation(program, 'mode'), { scan: 1, vortex: 2 }[field] ?? 0);
    let frame,
      last = 0;
    function render(now) {
      if (!document.hidden && (!last || now - last > 31)) {
        const w = Math.max(
          1,
          Math.min(1100, Math.round(canvas.clientWidth * 0.8)),
        );
        const h = Math.max(
          1,
          Math.round(
            (w * canvas.clientHeight) / Math.max(1, canvas.clientWidth),
          ),
        );
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        gl.viewport(0, 0, w, h);
        gl.uniform2f(viewport, w, h);
        gl.uniform1f(time, reduced ? 0 : now * 0.001 * drift);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        last = now;
      }
      if (!reduced && drift > 0) frame = requestAnimationFrame(render);
    }
    render(0);
    const observer = new ResizeObserver(() => {
      if (reduced || !drift) {
        last = 0;
        render(0);
      }
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      gl.deleteTexture(texture);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    };
  }, [word, reduced, density, drift, field]);
  return (
    <canvas
      ref={ref}
      className="glyph-field"
      style={{ opacity }}
      aria-hidden="true"
    />
  );
}
