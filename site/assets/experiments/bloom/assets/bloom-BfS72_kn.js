import{V as c,B as i}from"./pixelsort-KdIYdqp3.js";const a=`#version 300 es
precision highp float;
in vec2 uvContent;
out vec4 outColor;
uniform sampler2D src;
uniform vec4 srcRectUv;
uniform vec2 cellUv;

void main() {
    vec4 c = vec4(0.0);
    if (uvContent.x >= 0.0 && uvContent.x <= 1.0 &&
        uvContent.y >= 0.0 && uvContent.y <= 1.0) {
        // Snap to cell centers in dst inner UV, then remap into src
        // inner region via srcRectUv so sampling is correct whether
        // src is capture or a prior stage's padded intermediate.
        vec2 cell = (floor(uvContent / cellUv) + 0.5) * cellUv;
        vec2 uv = srcRectUv.xy + clamp(cell, 0.0, 1.0) * srcRectUv.zw;
        c = texture(src, uv);
    }
    outColor = c;
}
`,v={size:10};class l{constructor(e={}){this.params={...v,...e}}setParams(e){Object.assign(this.params,e)}render(e){const[n,s]=e.dims.element,{size:o}=this.params;e.draw({frag:a,uniforms:{src:e.src,cellUv:[o/(n||1),o/(s||1)]},target:e.target})}}const u=`#version 300 es
precision highp float;
in vec2 uvSrc;
in vec2 uvContent;
out vec4 outColor;
uniform sampler2D src;
uniform float innerHeight;
uniform float spacing;

void main() {
    vec4 c = vec4(0.0);
    if (uvContent.x >= 0.0 && uvContent.x <= 1.0 &&
        uvContent.y >= 0.0 && uvContent.y <= 1.0) {
        // Keep one 1-px line per spacing-px band; rest goes black.
        float yPx = uvContent.y * innerHeight;
        if (mod(floor(yPx), spacing) < 1.0) {
            c = texture(src, uvSrc);
        }
    }
    outColor = c;
}
`,d={spacing:4};class m{constructor(e={}){this.params={...d,...e}}setParams(e){Object.assign(this.params,e)}render(e){const{spacing:n}=this.params;e.draw({frag:u,uniforms:{src:e.src,innerHeight:e.dims.element[1]||1,spacing:n},target:e.target})}}const t=document.getElementById("ui-kit-bloom-video");t.readyState<2&&await new Promise((r,e)=>{const n=()=>r();t.addEventListener("loadeddata",n,{once:!0}),t.addEventListener("canplay",n,{once:!0}),t.addEventListener("error",()=>e(new Error("bloom video failed")),{once:!0}),t.load()});try{await t.play()}catch{}const f=new c;await f.add(t,{overflow:200,effect:[new l({size:10}),new m({spacing:5}),new i({threshold:.01,intensity:10,pad:200})]});
