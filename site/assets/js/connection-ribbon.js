// Pixel-width ribbons face the camera while their endpoints stay on the
// original 3D records. Flat lines and both animated treatments share a mesh.
export function makeConnectionRibbon(three) {
  const uniforms = {
    first: { value: new three.Vector3() }, last: { value: new three.Vector3() },
    viewport: { value: new three.Vector2(1, 1) },
    seconds: { value: 0 }, thickness: { value: 2 }, alpha: { value: .5 },
    style: { value: 1 }, speed: { value: .7 },
    fromInk: { value: new three.Color() }, toInk: { value: new three.Color() },
  };
  const material = new three.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, side: three.DoubleSide,
    uniforms,
    vertexShader: `
      uniform vec3 first, last;
      uniform vec2 viewport;
      uniform float seconds, thickness, style, speed;
      varying vec2 section;
      void main() {
        vec4 a = projectionMatrix * viewMatrix * vec4(first,1.);
        vec4 b = projectionMatrix * viewMatrix * vec4(last,1.);
        section = vec2(uv.x, uv.y*2.-1.);
        if (min(a.w,b.w) <= .01) {
          gl_Position = vec4(2.,2.,2.,1.);
          return;
        }
        vec2 delta = (b.xy/b.w-a.xy/a.w) * viewport;
        vec2 normal = vec2(-delta.y,delta.x)/max(length(delta),1.);
        float t = section.x;
        float belly = sin(3.14159*t);
        float phase = seconds*speed;
        float curve = (style > .5)
          ? belly*(sin(t*7.-phase*2.4)*1.4 + sin(t*18.+phase)*.55) : 0.;
        float swell = (style > .5)
          ? 1. + .30*belly*sin(t*18.-phase*5.) : 1.;
        vec4 centre = mix(a,b,t);
        float root = abs(2.*t - 1.);
        float plume = style < .5 ? 1. : 1. + 1.6*pow(root, 3.);
        centre.xy += normal / viewport * centre.w
          * (curve + section.y*(thickness*swell+1.3)*plume);
        gl_Position = centre;
      }
    `,
    fragmentShader: `
      uniform float alpha, seconds, style, speed;
      uniform vec3 fromInk, toInk;
      varying vec2 section;
      float strand(float y, float center, float thickness) {
        float offset = (y - center) / thickness;
        return exp(-offset * offset);
      }
      void main() {
        float t = section.x;
        float y = section.y;
        float clock = seconds * speed;
        float transfer = pow(.5+.5*sin(t*30.-clock*5.), 10.);
        float roots = pow(abs(2.*t-1.), 2.7);
        float glow = strand(y, 0., .55);
        vec3 ink = mix(fromInk, toInk, smoothstep(0.,1.,t));
        float density;
        if (style < .5) {
          density = strand(y,0.,.36);
          ink = vec3(.83);
        } else if (style < 1.5) {
          float fork = .10 + .55*roots;
          float tremor = .13*sin(t*16.+clock*2.4);
          density = .62*strand(y, tremor, .23)
            + .35*strand(y, fork + tremor*.7, .15)
            + .32*strand(y, -fork + tremor*.6, .17)
            + .19*glow + .37*transfer*strand(y,tremor,.27);
          ink = mix(ink, mix(ink, vec3(.96), .62), transfer * .62);
        } else {
          float current = .17*sin(t*19.-clock*3.);
          float bead = pow(.5+.5*sin(t*43.-clock*7.2), 16.);
          density = .30*strand(y,current,.34) + .15*glow
            + .60*bead*strand(y,current,.17)
            + .19*strand(y,.46*sin(t*22.-clock*2.),.14);
          ink = mix(ink,vec3(.88,.97,1.),bead*.52);
        }
        float edge = min(t, 1. - t);
        float veil = smoothstep(0., .16, edge);
        gl_FragColor=vec4(ink, min(1.,density)*alpha*veil);
      }
    `,
  });
  const mesh = new three.Mesh(new three.PlaneGeometry(1,1,52,1), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}
