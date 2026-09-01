(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const s of document.querySelectorAll('link[rel="modulepreload"]'))r(s);new MutationObserver(s=>{for(const n of s)if(n.type==="childList")for(const a of n.addedNodes)a.tagName==="LINK"&&a.rel==="modulepreload"&&r(a)}).observe(document,{childList:!0,subtree:!0});function t(s){const n={};return s.integrity&&(n.integrity=s.integrity),s.referrerPolicy&&(n.referrerPolicy=s.referrerPolicy),s.crossOrigin==="use-credentials"?n.credentials="include":s.crossOrigin==="anonymous"?n.credentials="omit":n.credentials="same-origin",n}function r(s){if(s.ep)return;s.ep=!0;const n=t(s);fetch(s.href,n)}})();const is=`
precision highp float;
in vec3 position;
void main() {
    gl_Position = vec4(position, 1.0);
}
`,Js=`
precision highp float;
attribute vec3 position;
void main() {
    gl_Position = vec4(position, 1.0);
}
`,ss=`
precision highp float;
uniform vec2 offset;
uniform vec2 resolution;
uniform sampler2D src;
out vec4 outColor;
void main() {
    vec2 uv = (gl_FragCoord.xy - offset) / resolution;
    if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) {
        discard;
    }
    outColor = texture(src, uv);
}
`,X=`precision highp float;
uniform vec2 resolution;
uniform vec2 offset;
uniform float time;
uniform bool autoCrop;
uniform sampler2D src;
out vec4 outColor;
`,H=`vec4 readTex(sampler2D tex, vec2 uv) {
    if (autoCrop && (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.)) {
        return vec4(0);
    }
    return texture(tex, uv);
}`,zi={none:ss,uvGradient:`
    ${X}
    ${H}

    void main() {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        outColor = vec4(uv, sin(time) * .5 + .5, 1);

        vec4 img = readTex(src, uv);
        outColor *= smoothstep(0., 1., img.a);
    }
    `,rainbow:`
    ${X}
    ${H}

    vec3 hsv2rgb(vec3 c) {
        vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
        vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
        return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
    }

    vec3 rgb2hsv(vec3 c) {
        vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
        vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
        vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));

        float d = q.x - min(q.w, q.y);
        float e = 1.0e-10;
        return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
    }

    vec3 hueShift(vec3 rgb, float t) {
        vec3 hsv = rgb2hsv(rgb);
        hsv.x = fract(hsv.x + t);
        return hsv2rgb(hsv);
    }

    void main() {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        vec2 uv2 = uv;
        uv2.x *= resolution.x / resolution.y;

        float x = (uv2.x - uv2.y) - fract(time);

        vec4 img = readTex(src, uv);
        float gray = length(img.rgb);

        img.rgb = vec3(hueShift(vec3(1,0,0), x) * gray);

        outColor = img;
    }
    `,glitch:`
    ${X}
    ${H}

    float nn(float y, float t) {
        float n = (
            sin(y * .07 + t * 8. + sin(y * .5 + t * 10.)) +
            sin(y * .7 + t * 2. + sin(y * .3 + t * 8.)) * .7 +
            sin(y * 1.1 + t * 2.8) * .4
        );

        n += sin(y * 124. + t * 100.7) * sin(y * 877. - t * 38.8) * .3;

        return n;
    }

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        vec4 color = readTex(src, uv);

        float t = mod(time, 3.14 * 10.);

        // Seed value
        float v = fract(sin(t * 2.) * 700.);

        if (abs(nn(uv.y, t)) < 1.2) {
            v *= 0.01;
        }

        // Prepare for chromatic Abbreveation
        vec2 focus = vec2(0.5);
        float d = v * 0.6;
        vec2 ruv = focus + (uv - focus) * (1. - d);
        vec2 guv = focus + (uv - focus) * (1. - 2. * d);
        vec2 buv = focus + (uv - focus) * (1. - 3. * d);

        // Random Glitch
        if (v > 0.1) {
            // Randomize y
            float y = floor(uv.y * 13. * sin(35. * t)) + 1.;
            if (sin(36. * y * v) > 0.9) {
                ruv.x = uv.x + sin(76. * y) * 0.1;
                guv.x = uv.x + sin(34. * y) * 0.1;
                buv.x = uv.x + sin(59. * y) * 0.1;
            }

            // RGB Shift
            v = pow(v * 1.5, 2.) * 0.15;
            color.rgb *= 0.3;
            color.r += readTex(src, vec2(uv.x + sin(t * 123.45) * v, uv.y)).r;
            color.g += readTex(src, vec2(uv.x + sin(t * 157.67) * v, uv.y)).g;
            color.b += readTex(src, vec2(uv.x + sin(t * 143.67) * v, uv.y)).b;
        }

        // Compose Chromatic Abbreveation
        if (abs(nn(uv.y, t)) > 1.1) {
            color.r = color.r * 0.5 + color.r * texture(src, ruv).r;
            color.g = color.g * 0.5 + color.g * texture(src, guv).g;
            color.b = color.b * 0.5 + color.b * texture(src, buv).b;
            color *= 2.;
        }

        outColor = color;
        outColor.a = smoothstep(0.0, 0.8, max(color.r, max(color.g, color.b)));
    }
    `,pixelate:`
    ${X}
    ${H}

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;

        float b = sin(time * 2.) * 32. + 48.;
        uv = floor(uv * b) / b;
        outColor = readTex(src, uv);
    }
    `,rgbGlitch:`
    ${X}
    ${H}

    float random(vec2 st) {
        return fract(sin(dot(st, vec2(948.,824.))) * 30284.);
    }

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        vec2 uvr = uv, uvg = uv, uvb = uv;

        float tt = mod(time, 17.);

        if (fract(tt * 0.73) > .8 || fract(tt * 0.91) > .8) {
            float t = floor(tt * 11.);

            float n = random(vec2(t, floor(uv.y * 17.7)));
            if (n > .7) {
                uvr.x += random(vec2(t, 1.)) * .1 - 0.05;
                uvg.x += random(vec2(t, 2.)) * .1 - 0.05;
                uvb.x += random(vec2(t, 3.)) * .1 - 0.05;
            }

            float ny = random(vec2(t * 17. + floor(uv * 19.7)));
            if (ny > .7) {
                uvr.x += random(vec2(t, 4.)) * .1 - 0.05;
                uvg.x += random(vec2(t, 5.)) * .1 - 0.05;
                uvb.x += random(vec2(t, 6.)) * .1 - 0.05;
            }
        }

        vec4 cr = readTex(src, uvr);
        vec4 cg = readTex(src, uvg);
        vec4 cb = readTex(src, uvb);

        outColor = vec4(
            cr.r,
            cg.g,
            cb.b,
            step(.1, cr.a + cg.a + cb.a)
        );
    }
    `,rgbShift:`
    ${X}
    ${H}

    float nn(float y, float t) {
        float n = (
            sin(y * .07 + t * 8. + sin(y * .5 + t * 10.)) +
            sin(y * .7 + t * 2. + sin(y * .3 + t * 8.)) * .7 +
            sin(y * 1.1 + t * 2.8) * .4
        );

        n += sin(y * 124. + t * 100.7) * sin(y * 877. - t * 38.8) * .3;

        return n;
    }

    float step2(float t, vec2 uv) {
        return step(t, uv.x) * step(t, uv.y);
    }

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        vec2 uvr = uv, uvg = uv, uvb = uv;

        float t = mod(time, 30.);

        float amp = 10. / resolution.x;

        if (abs(nn(uv.y, t)) > 1.) {
            uvr.x += nn(uv.y, t) * amp;
            uvg.x += nn(uv.y, t + 10.) * amp;
            uvb.x += nn(uv.y, t + 20.) * amp;
        }

        vec4 cr = readTex(src, uvr);
        vec4 cg = readTex(src, uvg);
        vec4 cb = readTex(src, uvb);

        outColor = vec4(
            cr.r,
            cg.g,
            cb.b,
            smoothstep(.0, 1., cr.a + cg.a + cb.a)
        );
    }
    `,halftone:`
    // Halftone Effect by zoidberg
    // https://www.interactiveshaderformat.com/sketches/234

    ${X}
    ${H}

    // TODO: uniform
    #define gridSize 10.0
    #define dotSize 0.7
    #define smoothing 0.15
    #define speed 1.0

    #define IMG_PIXEL(x, y) readTex(x, (y - offset) / resolution);

    vec4 gridRot = vec4(15.0, 45.0, 75.0, 0.0);

    // during calculation we find the closest dot to a frag, determine its size, and then determine the size of the four dots above/below/right/left of it. this array of offsets move "one left", "one up", "one right", and "one down"...
    vec2 originOffsets[4];

    void main() {
        vec2 fragCoord = gl_FragCoord.xy - offset;

        // a halftone is an overlapping series of grids of dots
        // each grid of dots is rotated by a different amount
        // the size of the dots determines the colors. the shape of the dot should never change (always be a dot with regular edges)
        originOffsets[0] = vec2(-1.0, 0.0);
        originOffsets[1] = vec2(0.0, 1.0);
        originOffsets[2] = vec2(1.0, 0.0);
        originOffsets[3] = vec2(0.0, -1.0);

        vec3 rgbAmounts = vec3(0.0);

        // for each of the channels (i) of RGB...
        for (float i=0.0; i<3.0; ++i) {
            // figure out the rotation of the grid in radians
            float rotRad = radians(gridRot[int(i)]);

            // the grids are rotated counter-clockwise- to find the nearest dot, take the fragment pixel loc,
            // rotate it clockwise, and split by the grid to find the center of the dot. then rotate this
            // coord counter-clockwise to yield the location of the center of the dot in pixel coords local to the render space
            mat2 ccTrans = mat2(vec2(cos(rotRad), sin(rotRad)), vec2(-1.0*sin(rotRad), cos(rotRad)));
            mat2 cTrans = mat2(vec2(cos(rotRad), -1.0*sin(rotRad)), vec2(sin(rotRad), cos(rotRad)));

            // find the location of the frag in the grid (prior to rotating it)
            vec2 gridFragLoc = cTrans * fragCoord.xy;

            // find the center of the dot closest to the frag- there's no "round" in GLSL 1.2, so do a "floor" to find the dot to the bottom-left of the frag, then figure out if the frag would be in the top and right halves of that square to find the closest dot to the frag
            vec2 gridOriginLoc = vec2(floor(gridFragLoc.x/gridSize), floor(gridFragLoc.y/gridSize));

            vec2 tmpGridCoords = gridFragLoc/vec2(gridSize);
            bool fragAtTopOfGrid = ((tmpGridCoords.y-floor(tmpGridCoords.y)) > (gridSize/2.0)) ? true : false;
            bool fragAtRightOfGrid = ((tmpGridCoords.x-floor(tmpGridCoords.x)) > (gridSize/2.0)) ? true : false;
            if (fragAtTopOfGrid)
                gridOriginLoc.y = gridOriginLoc.y + 1.0;
            if (fragAtRightOfGrid)
                gridOriginLoc.x = gridOriginLoc.x + 1.0;

            // ...at this point, "gridOriginLoc" contains the grid coords of the nearest dot to the fragment being rendered
            // convert the location of the center of the dot from grid coords to pixel coords
            vec2 gridDotLoc = vec2(gridOriginLoc.x*gridSize, gridOriginLoc.y*gridSize) + vec2(gridSize/2.0);

            // rotate the pixel coords of the center of the dot so they become relative to the rendering space
            vec2 renderDotLoc = ccTrans * gridDotLoc;

            // get the color of the pixel of the input image under this dot (the color will ultimately determine the size of the dot)
            vec4 renderDotImageColorRGB = IMG_PIXEL(src, renderDotLoc + offset);

            // the amount of this channel is taken from the same channel of the color of the pixel of the input image under this halftone dot
            float imageChannelAmount = renderDotImageColorRGB[int(i)];

            // the size of the dot is determined by the value of the channel
            float dotRadius = imageChannelAmount * (gridSize * dotSize);
            float fragDistanceToDotCenter = distance(fragCoord.xy, renderDotLoc);
            if (fragDistanceToDotCenter < dotRadius) {
                rgbAmounts[int(i)] += smoothstep(dotRadius, dotRadius-(dotRadius*smoothing), fragDistanceToDotCenter);
            }

            // calcluate the size of the dots abov/below/to the left/right to see if they're overlapping
            for (float j=0.0; j<4.0; ++j) {
                gridDotLoc = vec2((gridOriginLoc.x+originOffsets[int(j)].x)*gridSize, (gridOriginLoc.y+originOffsets[int(j)].y)*gridSize) + vec2(gridSize/2.0);

                renderDotLoc = ccTrans * gridDotLoc;
                renderDotImageColorRGB = IMG_PIXEL(src, renderDotLoc + offset);

                imageChannelAmount = renderDotImageColorRGB[int(i)];
                dotRadius = imageChannelAmount * (gridSize*1.50/2.0);
                fragDistanceToDotCenter = distance(fragCoord.xy, renderDotLoc);
                if (fragDistanceToDotCenter < dotRadius) {
                    rgbAmounts[int(i)] += smoothstep(dotRadius, dotRadius-(dotRadius*smoothing), fragDistanceToDotCenter);
                }
            }
        }

        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        vec4 original = readTex(src, uv);
        float alpha = step(.1, rgbAmounts[0] + rgbAmounts[1] + rgbAmounts[2] + original.a);

        outColor = vec4(rgbAmounts[0], rgbAmounts[1], rgbAmounts[2], alpha);
    }
    `,sinewave:`
    ${X}
    ${H}

    vec4 draw(vec2 uv) {
        vec2 uvr = uv, uvg = uv, uvb = uv;

        float amp = 20. / resolution.x;

        uvr.x += sin(uv.y * 7. + time * 3.) * amp;
        uvg.x += sin(uv.y * 7. + time * 3. + .4) * amp;
        uvb.x += sin(uv.y * 7. + time * 3. + .8) * amp;

        vec4 cr = readTex(src, uvr);
        vec4 cg = readTex(src, uvg);
        vec4 cb = readTex(src, uvb);

        return vec4(
            cr.r,
            cg.g,
            cb.b,
            cr.a + cg.a + cb.a
        );
    }

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;

        // x blur
        vec2 dx = vec2(2, 0) / resolution.x;
        outColor = (draw(uv) * 2. + draw(uv + dx) + draw(uv - dx)) / 4.;
    }
    `,shine:`
    ${X}
    ${H}

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;

        vec2 p = uv * 2. - 1.;
        float a = atan(p.y, p.x);

        vec4 col = readTex(src, uv);
        float gray = length(col.rgb);

        float level = 1. + sin(a * 10. + time * 3.) * 0.2;

        outColor = vec4(1, 1, .5, col.a) * level;
    }
    `,blink:`
    ${X}
    ${H}

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;

        outColor = readTex(src, uv) * (sin(time * 5.) * 0.2 + 0.8);
    }

    `,spring:`
    ${X}
    ${H}

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        uv = (uv - .5) * (1.05 + sin(time * 5.) * 0.05) + .5;
        outColor = readTex(src, uv);
    }
    `,duotone:`
    ${X}
    ${H}

    uniform vec4 color1;
    uniform vec4 color2;
    uniform float speed;

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        vec4 color = readTex(src, uv);

        float gray = dot(color.rgb, vec3(0.2, 0.7, 0.08));
        float t = mod(gray * 2.0 + time * speed, 2.0);

        if (t < 1.) {
            outColor = mix(color1, color2, fract(t));
        } else {
            outColor = mix(color2, color1, fract(t));
        }

        outColor.a *= color.a;
    }
    `,tritone:`
    ${X}
    ${H}

    uniform vec4 color1;
    uniform vec4 color2;
    uniform vec4 color3;
    uniform float speed;

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        vec4 color = readTex(src, uv);

        float gray = dot(color.rgb, vec3(0.2, 0.7, 0.08));
        float t = mod(gray * 3.0 + time * speed, 3.0);

        if (t < 1.) {
            outColor = mix(color1, color2, fract(t));
        } else if (t < 2.) {
            outColor = mix(color2, color3, fract(t));
        } else {
            outColor = mix(color3, color1, fract(t));
        }

        outColor.a *= color.a;
    }
    `,hueShift:`
    ${X}
    ${H}

    uniform float shift;

    vec3 hsv2rgb(vec3 c) {
        vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
        vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
        return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
    }

    vec3 rgb2hsv(vec3 c) {
        vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
        vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
        vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));

        float d = q.x - min(q.w, q.y);
        float e = 1.0e-10;
        return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
    }

    vec3 hueShift(vec3 rgb, float t) {
        vec3 hsv = rgb2hsv(rgb);
        hsv.x = fract(hsv.x + t);
        return hsv2rgb(hsv);
    }

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        vec4 color = readTex(src, uv);
        color.rgb = hueShift(color.rgb, shift);
        outColor = color;
    }
    `,warpTransition:`
    ${X}
    uniform float enterTime;
    uniform float leaveTime;

    ${H}

    #define DURATION 1.0

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;

        float t1 = enterTime / DURATION;
        float t2 = leaveTime / DURATION;
        float t = clamp(min(t1, 1. - t2), 0., 1.);

        if (t == 0.) {
            discard;
        }

        if (t < 1.) {
            uv.x += sin(floor(uv.y * 300.)) * 3. * exp(t * -10.);
        }

        outColor = readTex(src, uv);
    }
    `,slitScanTransition:`
    ${X}
    ${H}

    uniform float enterTime;
    uniform float leaveTime;

    #define DURATION 1.0

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;

        float t1 = enterTime / DURATION;
        float t2 = leaveTime / DURATION;

        // Do not render before enter or after leave
        if (t1 < 0. || 1. < t2) {
            discard;
        }

        if (0. < t2) {
            // Leaving
            float t = 1. - t2;
            uv.y = uv.y < t ? uv.y : t;
        } else if (t1 < 1.) {
            // Entering
            float t = 1. - t1;
            uv.y = uv.y < t ? t : uv.y;
        }

        outColor = readTex(src, uv);
    }
    `,pixelateTransition:`
    ${X}
    ${H}

    uniform float enterTime;
    uniform float leaveTime;

    #define DURATION 1.0

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;

        float t1 = enterTime / DURATION;
        float t2 = leaveTime / DURATION;
        float t = clamp(min(t1, 1. - t2), 0., 1.);

        if (t == 0.) {
            discard;
        } else if (t < 1.) {
            float b = floor(t * 64.);
            uv = (floor(uv * b) + .5) / b;
        }

        outColor = readTex(src, uv);
    }
    `,focusTransition:`
    ${X}
    ${H}

    uniform float intersection;

    void main (void) {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        float t = smoothstep(0., 1., intersection);

        outColor = mix(
            readTex(src, uv + vec2(1. - t, 0)),
            readTex(src, uv + vec2(-(1. - t), 0)),
            0.5
        ) * intersection;
    }
    `,invert:`
    ${X}
    ${H}

    void main() {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        vec4 color = readTex(src, uv);
        outColor = vec4(1.0 - color.rgb, color.a);
    }
    `,grayscale:`
    ${X}
    ${H}

    void main() {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        vec4 color = readTex(src, uv);
        float gray = dot(color.rgb, vec3(0.299, 0.587, 0.114));
        outColor = vec4(vec3(gray), color.a);
    }
    `,vignette:`
    ${X}
    ${H}

    uniform float intensity;
    uniform float radius;
    uniform float power;

    void main() {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;
        outColor = readTex(src, uv);

        vec2 p = uv * 2.0 - 1.0;
        p.x *= resolution.x / resolution.y;

        float l = max(length(p) - radius, 0.);
        outColor *= 1. - pow(l, power) * intensity;
    }
    `,chromatic:`
    ${X}
    ${H}

    uniform float intensity;
    uniform float radius;
    uniform float power;


    vec4 mirrorTex(sampler2D tex, vec2 uv) {
        vec2 uv2 = 1. - abs(1. - mod(uv, 2.0));
        return texture(tex, uv2);
    }

    void main() {
        vec2 uv = (gl_FragCoord.xy - offset) / resolution;

        vec2 p = uv * 2.0 - 1.0;
        p.x *= resolution.x / resolution.y;

        float l = max(length(p) - radius, 0.);
        float d = pow(l, power) * (intensity * 0.1);

        vec2 uvR = (uv - .5) / (1.0 + d * 1.) + 0.5;
        vec2 uvG = (uv - .5) / (1.0 + d * 2.) + 0.5;
        vec2 uvB = (uv - .5) / (1.0 + d * 3.) + 0.5;

        vec4 cr = mirrorTex(src, uvR);
        vec4 cg = mirrorTex(src, uvG);
        vec4 cb = mirrorTex(src, uvB);

        outColor = vec4(cr.r, cg.g, cb.b, (cr.a + cg.a + cb.a) / 3.0);
    }
    `};function Qs(i){if(!i.src||i.src.startsWith("data:"))return!1;try{return new URL(i.src,location.href).origin!==location.origin}catch{return!1}}async function Zs(i){const t=await(await fetch(i)).blob();return URL.createObjectURL(t)}async function eo(i){const t=Array.from(i.querySelectorAll("img")).filter(n=>n.complete&&n.naturalWidth>0&&Qs(n));if(t.length===0)return()=>{};const r=new Map,s=[];return await Promise.all(t.map(async n=>{try{const a=await Zs(n.src);r.set(n,n.src),s.push(a),await new Promise(f=>{n.addEventListener("load",()=>f(),{once:!0}),n.src=a})}catch{}})),()=>{for(const[n,a]of r)n.src=a;for(const n of s)URL.revokeObjectURL(n)}}const to=["margin-top","margin-right","margin-bottom","margin-left"],ro=["position","top","right","bottom","left","float","flex","flex-grow","flex-shrink","flex-basis","align-self","justify-self","place-self","order","grid-column","grid-column-start","grid-column-end","grid-row","grid-row-start","grid-row-end","grid-area"],ni=new WeakMap,ai=new WeakMap,fi=new WeakMap,ci=new WeakMap,li=new WeakMap,hi=new WeakMap;async function io(i,e){const t=i.getContext("2d");if(!t)throw new Error("Failed to get 2d context from layoutsubtree canvas");const{onCapture:r,maxSize:s}=e;let n=null,a=null;const f=new Promise(d=>{a=d});i.onpaint=()=>{const d=i.firstElementChild;if(!d||i.width===0||i.height===0)return;t.clearRect(0,0,i.width,i.height),t.drawElementImage(d,0,0);let h=i.width,m=i.height;if(s&&(h>s||m>s)){const g=Math.min(s/h,s/m);h=Math.floor(h*g),m=Math.floor(m*g)}(!n||n.width!==h||n.height!==m)&&(n=new OffscreenCanvas(h,m));const p=n.getContext("2d");if(p){if(p.clearRect(0,0,h,m),p.drawImage(i,0,0,h,m),t.clearRect(0,0,i.width,i.height),a){a(n),a=null;return}r(n)}};const c=new ResizeObserver(d=>{for(const h of d){const m=h.devicePixelContentBoxSize?.[0];if(m)i.width=m.inlineSize,i.height=m.blockSize;else{const p=h.borderBoxSize?.[0];if(p){const g=window.devicePixelRatio;i.width=Math.round(p.inlineSize*g),i.height=Math.round(p.blockSize*g)}}}i.requestPaint()});c.observe(i,{box:"device-pixel-content-box"}),ni.set(i,c);const l=i.firstElementChild;let u="";if(l){const d=new ResizeObserver(h=>{const m=h[0].borderBoxSize?.[0];if(!m)return;const p=`${Math.round(m.blockSize)}px`;p!==u&&(u=p,i.style.setProperty("height",p))});d.observe(l),ai.set(i,d)}return f}function so(i){i.onpaint=null;const e=ni.get(i);e&&(e.disconnect(),ni.delete(i));const t=ai.get(i);t&&(t.disconnect(),ai.delete(i))}async function oo(i,e){const t=i.getBoundingClientRect(),r=document.createElement("canvas");r.setAttribute("layoutsubtree",""),r.className=i.className;const s=i.getAttribute("style");s&&r.setAttribute("style",s),r.style.setProperty("padding","0"),r.style.setProperty("border","none"),r.style.setProperty("box-sizing","content-box"),r.style.setProperty("background","transparent");const n=getComputedStyle(i),a=n.display==="inline"?"block":n.display;r.style.setProperty("display",a);for(const u of to)r.style.setProperty(u,n.getPropertyValue(u));for(const u of ro)r.style.setProperty(u,n.getPropertyValue(u));i.style.width.endsWith("px")?r.style.setProperty("width",`${t.width}px`):r.style.setProperty("width","100%"),r.style.height||r.style.setProperty("height",`${t.height}px`);const f=window.devicePixelRatio;r.width=Math.round(t.width*f),r.height=Math.round(t.height*f),fi.set(i,i.style.margin),ci.set(i,i.style.width),li.set(i,i.style.boxSizing),i.parentNode?.insertBefore(r,i),r.appendChild(i),i.style.setProperty("margin","0"),i.style.setProperty("width","100%"),i.style.setProperty("box-sizing","border-box");const c=await eo(i);hi.set(r,c);const l=await io(r,e);return{canvas:r,initialCapture:l}}function Ii(i,e){so(i);const t=hi.get(i);t&&(t(),hi.delete(i)),i.parentNode?.insertBefore(e,i),i.remove();const r=fi.get(e);r!==void 0&&(e.style.margin=r,fi.delete(e));const s=ci.get(e);s!==void 0&&(e.style.width=s,ci.delete(e));const n=li.get(e);n!==void 0&&(e.style.boxSizing=n,li.delete(e))}let kt;function no(){if(kt!==void 0)return kt;try{const i=document.createElement("canvas"),e=i.getContext("2d");kt=e!==null&&typeof e.drawElementImage=="function"&&typeof i.requestPaint=="function"}catch{kt=!1}return kt}function ao(i){const e=typeof window<"u"?window.devicePixelRatio:1;let t;i.scrollPadding===void 0?t=[.1,.1]:i.scrollPadding===!1?t=[0,0]:Array.isArray(i.scrollPadding)?t=[i.scrollPadding[0]??.1,i.scrollPadding[1]??.1]:t=[i.scrollPadding,i.scrollPadding];let r;return i.postEffect===void 0?r=[]:Array.isArray(i.postEffect)?r=i.postEffect:r=[i.postEffect],{pixelRatio:i.pixelRatio??e,zIndex:i.zIndex??void 0,autoplay:i.autoplay??!0,fixedCanvas:i.scrollPadding===!1,scrollPadding:t,wrapper:i.wrapper,postEffects:r}}var st=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},ye=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},ut,wr,xt,Mt,ot,ui,os,Vi;class j{constructor(e,t,r){ut.add(this),this.wrapS="clamp",this.wrapT="clamp",this.minFilter="linear",this.magFilter="linear",this.needsUpdate=!0,this.source=null,wr.set(this,void 0),xt.set(this,!1),Mt.set(this,void 0),ot.set(this,void 0),st(this,wr,e,"f"),this.gl=e.gl;const s=r?.externalHandle;st(this,ot,s!==void 0,"f"),s!==void 0?(this.texture=s,st(this,xt,!0,"f"),this.needsUpdate=!1):ye(this,ut,"m",ui).call(this),t&&(this.source=t),st(this,Mt,r?.autoRegister!==!1&&!ye(this,ot,"f"),"f"),ye(this,Mt,"f")&&e.addResource(this)}restore(){ye(this,ot,"f")||(ye(this,ut,"m",ui).call(this),st(this,xt,!1,"f"),this.needsUpdate=!0)}bind(e){const t=this.gl;t.activeTexture(t.TEXTURE0+e),t.bindTexture(t.TEXTURE_2D,this.texture),this.needsUpdate&&(ye(this,ut,"m",os).call(this),this.needsUpdate=!1)}dispose(){ye(this,Mt,"f")&&ye(this,wr,"f").removeResource(this),ye(this,ot,"f")||this.gl.deleteTexture(this.texture)}}wr=new WeakMap,xt=new WeakMap,Mt=new WeakMap,ot=new WeakMap,ut=new WeakSet,ui=function(){const e=this.gl.createTexture();if(!e)throw new Error("[VFX-JS] Failed to create texture");this.texture=e},os=function(){const e=this.gl,t=this.source;if(e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!0),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.pixelStorei(e.UNPACK_ALIGNMENT,4),t)try{e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,t)}catch(r){console.error(r)}else if(!ye(this,xt,"f")){const r=new Uint8Array([0,0,0,0]);e.texImage2D(e.TEXTURE_2D,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,r)}ye(this,ut,"m",Vi).call(this),st(this,xt,!0,"f")},Vi=function(){const e=this.gl;e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,Li(e,this.wrapS)),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,Li(e,this.wrapT)),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,Ui(e,this.minFilter)),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,Ui(e,this.magFilter))};function Li(i,e){return e==="repeat"?i.REPEAT:e==="mirror"?i.MIRRORED_REPEAT:i.CLAMP_TO_EDGE}function Ui(i,e){return e==="nearest"?i.NEAREST:i.LINEAR}function di(i){return new Promise((e,t)=>{const r=new Image;r.crossOrigin="anonymous",r.onload=()=>e(r),r.onerror=t,r.src=i})}var fo=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},At=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},zt,Qt,br;class cr{constructor(e,t,r,s={}){zt.add(this),Qt.set(this,void 0),fo(this,Qt,e,"f"),this.gl=e.gl,this.width=Math.max(1,Math.floor(t)),this.height=Math.max(1,Math.floor(r)),this.float=s.float??!1,this.mipmap=s.mipmap??!1,this.texture=new j(e,void 0,{autoRegister:!1});const n=s.wrap;n!==void 0&&(typeof n=="string"?(this.texture.wrapS=n,this.texture.wrapT=n):(this.texture.wrapS=n[0],this.texture.wrapT=n[1])),s.filter!==void 0&&(this.texture.minFilter=s.filter,this.texture.magFilter=s.filter),At(this,zt,"m",br).call(this),e.addResource(this)}setSize(e,t){const r=Math.max(1,Math.floor(e)),s=Math.max(1,Math.floor(t));r===this.width&&s===this.height||(this.width=r,this.height=s,At(this,zt,"m",br).call(this))}restore(){this.texture.restore(),At(this,zt,"m",br).call(this)}dispose(){At(this,Qt,"f").removeResource(this),this.gl.deleteFramebuffer(this.fbo),this.texture.dispose()}generateMipmaps(){if(!this.mipmap)return;const e=this.gl;e.bindTexture(e.TEXTURE_2D,this.texture.texture),e.generateMipmap(e.TEXTURE_2D),e.bindTexture(e.TEXTURE_2D,null)}}Qt=new WeakMap,zt=new WeakSet,br=function(){const e=this.gl,t=this.fbo,r=e.createFramebuffer();if(!r)throw new Error("[VFX-JS] Failed to create framebuffer");this.fbo=r;const s=this.texture.texture;e.bindTexture(e.TEXTURE_2D,s);const n=At(this,Qt,"f").floatLinearFilter,a=this.float?n?e.RGBA32F:e.RGBA16F:e.RGBA8,f=this.float?n?e.FLOAT:e.HALF_FLOAT:e.UNSIGNED_BYTE;if(this.mipmap){const m=Math.floor(Math.log2(Math.max(this.width,this.height)))+1;let p=this.width,g=this.height;for(let x=0;x<m;x++)e.texImage2D(e.TEXTURE_2D,x,a,p,g,0,e.RGBA,f,null),p=Math.max(1,p>>1),g=Math.max(1,g>>1)}else e.texImage2D(e.TEXTURE_2D,0,a,this.width,this.height,0,e.RGBA,f,null);const c=this.texture.minFilter==="nearest"?e.NEAREST:e.LINEAR,l=this.texture.magFilter==="nearest"?e.NEAREST:e.LINEAR,u=this.mipmap?this.texture.minFilter==="nearest"?e.NEAREST_MIPMAP_NEAREST:e.LINEAR_MIPMAP_LINEAR:c,d=Bi(e,this.texture.wrapS),h=Bi(e,this.texture.wrapT);e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,u),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,l),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,d),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,h),e.bindFramebuffer(e.FRAMEBUFFER,r),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,s,0),e.bindFramebuffer(e.FRAMEBUFFER,null),e.bindTexture(e.TEXTURE_2D,null),this.texture.needsUpdate=!1,this.texture.source=null,t&&e.deleteFramebuffer(t)};function Bi(i,e){return e==="repeat"?i.REPEAT:e==="mirror"?i.MIRRORED_REPEAT:i.CLAMP_TO_EDGE}function mi(i,e,t,r){return{x:i.left+t,y:e-r-i.bottom,w:i.right-i.left,h:i.bottom-i.top}}function _t(i,e,t,r){return{x:i,y:e,w:t,h:r}}var je=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},fe=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},nt,at,It,me;class lr{constructor(e,t,r,s,n,a={}){nt.set(this,void 0),at.set(this,void 0),It.set(this,void 0),me.set(this,void 0),je(this,nt,t,"f"),je(this,at,r,"f"),je(this,It,s,"f");const f=t*s,c=r*s,l={float:n,wrap:a.wrap,filter:a.filter,mipmap:a.mipmap};je(this,me,[new cr(e,f,c,l),new cr(e,f,c,l)],"f")}get texture(){return fe(this,me,"f")[0].texture}get target(){return fe(this,me,"f")[1]}resize(e,t){if(e===fe(this,nt,"f")&&t===fe(this,at,"f"))return;je(this,nt,e,"f"),je(this,at,t,"f");const r=e*fe(this,It,"f"),s=t*fe(this,It,"f");fe(this,me,"f")[0].setSize(r,s),fe(this,me,"f")[1].setSize(r,s)}swap(){je(this,me,[fe(this,me,"f")[1],fe(this,me,"f")[0]],"f")}getViewport(){return _t(0,0,fe(this,nt,"f"),fe(this,at,"f"))}dispose(){fe(this,me,"f")[0].dispose(),fe(this,me,"f")[1].dispose()}}nt=new WeakMap,at=new WeakMap,It=new WeakMap,me=new WeakMap;class Ve{constructor(e=0,t=0){this.x=0,this.y=0,this.x=e,this.y=t}set(e,t){return this.x=e,this.y=t,this}}class hr{constructor(e=0,t=0,r=0,s=0){this.x=0,this.y=0,this.z=0,this.w=0,this.x=e,this.y=t,this.z=r,this.w=s}set(e,t,r,s){return this.x=e,this.y=t,this.z=r,this.w=s,this}}var mr=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},xe=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},yr,xr,Wr,Dr,Zt,Et,pi;function ns(i){return/#version\s+300\s+es\b/.test(i)?"300 es":/#version\s+100\b/.test(i)||/\bgl_FragColor\b|\btexture2D\b|\bvarying\b|\battribute\b/.test(i)?"100":"300 es"}class as{constructor(e,t,r,s){yr.add(this),xr.set(this,void 0),Wr.set(this,void 0),Dr.set(this,void 0),Zt.set(this,void 0),Et.set(this,new Map),mr(this,xr,e,"f"),this.gl=e.gl,mr(this,Wr,t,"f"),mr(this,Dr,r,"f"),mr(this,Zt,s??ns(r),"f"),xe(this,yr,"m",pi).call(this),e.addResource(this)}restore(){xe(this,yr,"m",pi).call(this)}use(){this.gl.useProgram(this.program)}hasUniform(e){return xe(this,Et,"f").has(e)}uploadUniforms(e){const t=this.gl;let r=0;for(const[s,n]of xe(this,Et,"f")){const a=e[s];if(!a)continue;const f=a.value;if(f!=null){if(co(n.type)){f instanceof j&&(f.bind(r),t.uniform1i(n.location,r),r++);continue}f instanceof j||lo(t,n,f)}}}dispose(){xe(this,xr,"f").removeResource(this),this.gl.deleteProgram(this.program)}}xr=new WeakMap,Wr=new WeakMap,Dr=new WeakMap,Zt=new WeakMap,Et=new WeakMap,yr=new WeakSet,pi=function(){const e=this.gl,t=Wi(e,e.VERTEX_SHADER,Di(xe(this,Wr,"f"),xe(this,Zt,"f"))),r=Wi(e,e.FRAGMENT_SHADER,Di(xe(this,Dr,"f"),xe(this,Zt,"f"))),s=e.createProgram();if(!s)throw new Error("[VFX-JS] Failed to create program");if(e.attachShader(s,t),e.attachShader(s,r),e.bindAttribLocation(s,0,"position"),e.linkProgram(s),!e.getProgramParameter(s,e.LINK_STATUS)){const a=e.getProgramInfoLog(s)??"";throw e.deleteShader(t),e.deleteShader(r),e.deleteProgram(s),new Error(`[VFX-JS] Program link failed: ${a}`)}e.detachShader(s,t),e.detachShader(s,r),e.deleteShader(t),e.deleteShader(r),this.program=s,xe(this,Et,"f").clear();const n=e.getProgramParameter(s,e.ACTIVE_UNIFORMS);for(let a=0;a<n;a++){const f=e.getActiveUniform(s,a);if(!f)continue;const c=f.name.replace(/\[0\]$/,""),l=e.getUniformLocation(s,f.name);l&&xe(this,Et,"f").set(c,{location:l,type:f.type,size:f.size})}};function Wi(i,e,t){const r=i.createShader(e);if(!r)throw new Error("[VFX-JS] Failed to create shader");if(i.shaderSource(r,t),i.compileShader(r),!i.getShaderParameter(r,i.COMPILE_STATUS)){const s=i.getShaderInfoLog(r)??"";throw i.deleteShader(r),new Error(`[VFX-JS] Shader compile failed: ${s}

${t}`)}return r}function Di(i,e){return i.replace(/^\s+/,"").startsWith("#version")||e==="100"?i:`#version 300 es
${i}`}function co(i){return i===35678||i===36298||i===36306||i===35682}const Oi=new Set;function lo(i,e,t){const r=e.location,s=e.size>1,n=t,a=t,f=t;switch(e.type){case i.FLOAT:s?i.uniform1fv(r,n):i.uniform1f(r,t);return;case i.FLOAT_VEC2:if(s)i.uniform2fv(r,n);else if(t instanceof Ve)i.uniform2f(r,t.x,t.y);else{const c=t;i.uniform2f(r,c[0],c[1])}return;case i.FLOAT_VEC3:if(s)i.uniform3fv(r,n);else{const c=t;i.uniform3f(r,c[0],c[1],c[2])}return;case i.FLOAT_VEC4:if(s)i.uniform4fv(r,n);else if(t instanceof hr)i.uniform4f(r,t.x,t.y,t.z,t.w);else{const c=t;i.uniform4f(r,c[0],c[1],c[2],c[3])}return;case i.INT:s?i.uniform1iv(r,a):i.uniform1i(r,t);return;case i.INT_VEC2:if(s)i.uniform2iv(r,a);else{const c=t;i.uniform2i(r,c[0],c[1])}return;case i.INT_VEC3:if(s)i.uniform3iv(r,a);else{const c=t;i.uniform3i(r,c[0],c[1],c[2])}return;case i.INT_VEC4:if(s)i.uniform4iv(r,a);else{const c=t;i.uniform4i(r,c[0],c[1],c[2],c[3])}return;case i.BOOL:s?i.uniform1iv(r,a):i.uniform1i(r,t?1:0);return;case i.BOOL_VEC2:if(s)i.uniform2iv(r,a);else{const c=t;i.uniform2i(r,c[0]?1:0,c[1]?1:0)}return;case i.BOOL_VEC3:if(s)i.uniform3iv(r,a);else{const c=t;i.uniform3i(r,c[0]?1:0,c[1]?1:0,c[2]?1:0)}return;case i.BOOL_VEC4:if(s)i.uniform4iv(r,a);else{const c=t;i.uniform4i(r,c[0]?1:0,c[1]?1:0,c[2]?1:0,c[3]?1:0)}return;case i.FLOAT_MAT2:i.uniformMatrix2fv(r,!1,n);return;case i.FLOAT_MAT3:i.uniformMatrix3fv(r,!1,n);return;case i.FLOAT_MAT4:i.uniformMatrix4fv(r,!1,n);return;case i.UNSIGNED_INT:s?i.uniform1uiv(r,f):i.uniform1ui(r,t);return;case i.UNSIGNED_INT_VEC2:if(s)i.uniform2uiv(r,f);else{const c=t;i.uniform2ui(r,c[0],c[1])}return;case i.UNSIGNED_INT_VEC3:if(s)i.uniform3uiv(r,f);else{const c=t;i.uniform3ui(r,c[0],c[1],c[2])}return;case i.UNSIGNED_INT_VEC4:if(s)i.uniform4uiv(r,f);else{const c=t;i.uniform4ui(r,c[0],c[1],c[2],c[3])}return;default:Oi.has(e.type)||(Oi.add(e.type),console.warn(`[VFX-JS] Unsupported uniform type 0x${e.type.toString(16)}; skipping upload.`));return}}class fs{constructor(e,t,r,s,n,a){this.gl=e.gl,this.program=new as(e,t,r,a),this.uniforms=s,this.blend=n}dispose(){this.program.dispose()}}function ho(i,e,t,r,s,n,a,f){const c=r?r.width/f:n,l=r?r.height/f:a,u=Math.max(0,s.x),d=Math.max(0,s.y),h=Math.min(c,s.x+s.w),m=Math.min(l,s.y+s.h),p=h-u,g=m-d;p<=0||g<=0||(i.bindFramebuffer(i.FRAMEBUFFER,r?r.fbo:null),i.viewport(Math.round(u*f),Math.round(d*f),Math.round(p*f),Math.round(g*f)),cs(i,t.blend),t.program.use(),t.program.uploadUniforms(t.uniforms),e.draw())}function cs(i,e){if(e==="none"){i.disable(i.BLEND);return}i.enable(i.BLEND),i.blendEquation(i.FUNC_ADD),e==="premultiplied"?i.blendFuncSeparate(i.ONE,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA):e==="additive"?i.blendFuncSeparate(i.ONE,i.ONE,i.ONE,i.ONE):i.blendFuncSeparate(i.SRC_ALPHA,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA)}class uo{constructor(e){this.uniforms={src:{value:null},offset:{value:new Ve},resolution:{value:new Ve},viewport:{value:new hr}},this.pass=new fs(e,is,ss,this.uniforms,"premultiplied")}setUniforms(e,t,r){this.uniforms.src.value=e,this.uniforms.resolution.value.set(r.w*t,r.h*t),this.uniforms.offset.value.set(r.x*t,r.y*t)}dispose(){this.pass.dispose()}}const mo=i=>{const e=document.implementation.createHTMLDocument("test"),t=e.createRange();t.selectNodeContents(e.documentElement),t.deleteContents();const r=document.createElement("head");return e.documentElement.appendChild(r),e.documentElement.appendChild(t.createContextualFragment(i)),e.documentElement.setAttribute("xmlns",e.documentElement.namespaceURI),new XMLSerializer().serializeToString(e).replace(/<!DOCTYPE html>/,"")};async function vi(i,e,t,r){const s=i.getBoundingClientRect(),n=window.devicePixelRatio,a=Math.ceil(s.width),f=Math.ceil(s.height),c=a*n,l=f*n;let u=1,d=c,h=l;r&&(d>r||h>r)&&(u=Math.min(r/d,r/h),d=Math.floor(d*u),h=Math.floor(h*u));const m=t&&t.width===d&&t.height===h?t:new OffscreenCanvas(d,h),p=i.cloneNode(!0);await ls(i,p),hs(i,p),p.style.setProperty("opacity",e.toString()),p.style.setProperty("margin","0px"),po(p),p.style.setProperty("box-sizing","border-box"),p.style.setProperty("width",`${a}px`),p.style.setProperty("height",`${f}px`);const g=p.outerHTML,x=mo(g),S=`<svg xmlns="http://www.w3.org/2000/svg" width="${c}" height="${l}"><foreignObject width="100%" height="100%">${x}</foreignObject></svg>`;return new Promise((b,_)=>{const y=new Image;y.onload=()=>{const P=m.getContext("2d");if(P===null)return _();P.clearRect(0,0,d,h);const D=n*u;P.scale(D,D),P.drawImage(y,0,0,c,l),P.setTransform(1,0,0,1,0,0),b(m)},y.src=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(S)}`})}async function ls(i,e){const t=window.getComputedStyle(i);for(const r of Array.from(t))/(-inline-|-block-|^inline-|^block-)/.test(r)||/^-webkit-.*(start|end|before|after|logical)/.test(r)||e.style.setProperty(r,t.getPropertyValue(r),t.getPropertyPriority(r));if(e.tagName==="INPUT")e.setAttribute("value",e.value);else if(e.tagName==="TEXTAREA")e.innerHTML=e.value;else if(e.tagName==="IMG")try{e.src=await vo(i.src)}catch{}for(let r=0;r<i.children.length;r++){const s=i.children[r],n=e.children[r];await ls(s,n)}}function hs(i,e){if(typeof i.computedStyleMap=="function")try{const t=i.computedStyleMap();for(const r of["margin-top","margin-right","margin-bottom","margin-left"]){const s=t.get(r);s instanceof CSSKeywordValue&&s.value==="auto"&&e.style.setProperty(r,"auto")}}catch{}for(let t=0;t<i.children.length;t++){const r=i.children[t],s=e.children[t];r instanceof HTMLElement&&s instanceof HTMLElement&&hs(r,s)}}function po(i){let e=i;for(;;){const t=e.style;if(Number.parseFloat(t.paddingTop)>0||Number.parseFloat(t.borderTopWidth)>0||t.getPropertyValue("overflow-x")&&t.getPropertyValue("overflow-x")!=="visible"||t.getPropertyValue("overflow-y")&&t.getPropertyValue("overflow-y")!=="visible"||t.display==="flex"||t.display==="grid"||t.display==="flow-root"||t.display==="inline-block")break;const r=e.firstElementChild;if(!r)break;r.style.setProperty("margin-top","0px"),e=r}for(e=i;;){const t=e.style;if(Number.parseFloat(t.paddingBottom)>0||Number.parseFloat(t.borderBottomWidth)>0||t.getPropertyValue("overflow-x")&&t.getPropertyValue("overflow-x")!=="visible"||t.getPropertyValue("overflow-y")&&t.getPropertyValue("overflow-y")!=="visible"||t.display==="flex"||t.display==="grid"||t.display==="flow-root"||t.display==="inline-block")break;const r=e.lastElementChild;if(!r)break;r.style.setProperty("margin-bottom","0px"),e=r}}async function vo(i){const e=await fetch(i).then(t=>t.blob());return new Promise(t=>{const r=new FileReader;r.onload=function(){t(this.result)},r.readAsDataURL(e)})}var ve=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},Y=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},_r,Er,dt,Or,mt,Oe,Vt,gi,Tr,Sr,Pr,Lt;const ki=Object.freeze({__brand:"EffectQuad"});function go(i){return i===ki}function wo(i,e){switch(e){case"lines":return i.LINES;case"lineStrip":return i.LINE_STRIP;case"points":return i.POINTS;default:return i.TRIANGLES}}function bo(i,e){if(e instanceof Float32Array)return i.FLOAT;if(e instanceof Uint8Array)return i.UNSIGNED_BYTE;if(e instanceof Uint16Array)return i.UNSIGNED_SHORT;if(e instanceof Uint32Array)return i.UNSIGNED_INT;if(e instanceof Int8Array)return i.BYTE;if(e instanceof Int16Array)return i.SHORT;if(e instanceof Int32Array)return i.INT;throw new Error("[VFX-JS] Unsupported attribute typed array")}function yo(i,e){if(ArrayBuffer.isView(e)&&!(e instanceof DataView))return{name:i,data:e,itemSize:2,normalized:!1,perInstance:!1};const t=e;return{name:i,data:t.data,itemSize:t.itemSize,normalized:t.normalized??!1,perInstance:t.perInstance??!1}}class xo{constructor(e,t,r){_r.add(this),Er.set(this,void 0),dt.set(this,void 0),Or.set(this,void 0),mt.set(this,[]),Oe.set(this,null),this.indexType=0,this.hasIndices=!1,this.drawCount=0,this.drawStart=0,Vt.set(this,!1),ve(this,Er,e,"f"),this.gl=e.gl,ve(this,dt,t,"f"),ve(this,Or,r,"f"),this.mode=wo(this.gl,t.mode),this.instanceCount=t.instanceCount??0,Y(this,_r,"m",gi).call(this),e.addResource(this),ve(this,Vt,!0,"f")}restore(){ve(this,mt,[],"f"),ve(this,Oe,null,"f"),Y(this,_r,"m",gi).call(this)}draw(){const e=this.gl;e.bindVertexArray(this.vao),this.hasIndices?this.instanceCount>0?e.drawElementsInstanced(this.mode,this.drawCount,this.indexType,this.drawStart*(this.indexType===e.UNSIGNED_INT?4:2),this.instanceCount):e.drawElements(this.mode,this.drawCount,this.indexType,this.drawStart*(this.indexType===e.UNSIGNED_INT?4:2)):this.instanceCount>0?e.drawArraysInstanced(this.mode,this.drawStart,this.drawCount,this.instanceCount):e.drawArrays(this.mode,this.drawStart,this.drawCount)}dispose(){Y(this,Vt,"f")&&(Y(this,Er,"f").removeResource(this),ve(this,Vt,!1,"f"));const e=this.gl;e.deleteVertexArray(this.vao);for(const t of Y(this,mt,"f"))e.deleteBuffer(t);Y(this,Oe,"f")&&e.deleteBuffer(Y(this,Oe,"f")),ve(this,mt,[],"f"),ve(this,Oe,null,"f")}}Er=new WeakMap,dt=new WeakMap,Or=new WeakMap,mt=new WeakMap,Oe=new WeakMap,Vt=new WeakMap,_r=new WeakSet,gi=function(){const e=this.gl,t=e.createVertexArray();if(!t)throw new Error("[VFX-JS] Failed to create VAO");this.vao=t,e.bindVertexArray(t);const r=Y(this,Or,"f").program;let s=null;for(const[l,u]of Object.entries(Y(this,dt,"f").attributes)){const d=yo(l,u),h=e.getAttribLocation(r,d.name);if(h<0)continue;const m=e.createBuffer();if(!m)throw new Error(`[VFX-JS] Failed to create VBO for "${d.name}"`);Y(this,mt,"f").push(m),e.bindBuffer(e.ARRAY_BUFFER,m),e.bufferData(e.ARRAY_BUFFER,d.data,e.STATIC_DRAW);const p=bo(e,d.data);e.enableVertexAttribArray(h),p===e.FLOAT||p===e.HALF_FLOAT||d.normalized?e.vertexAttribPointer(h,d.itemSize,p,d.normalized,0,0):e.vertexAttribIPointer(h,d.itemSize,p,0,0),d.perInstance&&e.vertexAttribDivisor(h,1),l==="position"&&s===null&&(s=d.data.length/d.itemSize)}let n=0;const a=Y(this,dt,"f").indices;if(a){const l=e.createBuffer();if(!l)throw new Error("[VFX-JS] Failed to create IBO");ve(this,Oe,l,"f"),e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,l),e.bufferData(e.ELEMENT_ARRAY_BUFFER,a,e.STATIC_DRAW),this.hasIndices=!0,this.indexType=a instanceof Uint32Array?e.UNSIGNED_INT:e.UNSIGNED_SHORT,n=a.length}else this.hasIndices=!1;e.bindVertexArray(null),e.bindBuffer(e.ARRAY_BUFFER,null),Y(this,Oe,"f")&&e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,null);const f=this.hasIndices?n:s??0,c=Y(this,dt,"f").drawRange;this.drawStart=c?.start??0,this.drawCount=c?.count!==void 0?c.count:Math.max(0,f-this.drawStart)};class _o{constructor(e,t){Tr.set(this,void 0),Sr.set(this,void 0),Pr.set(this,new WeakMap),Lt.set(this,new Set),ve(this,Tr,e,"f"),ve(this,Sr,t,"f")}get quad(){return Y(this,Sr,"f")}resolve(e,t){let r=Y(this,Pr,"f").get(e);r||(r=new Map,Y(this,Pr,"f").set(e,r));let s=r.get(t);return s||(s=new xo(Y(this,Tr,"f"),e,t),r.set(t,s),Y(this,Lt,"f").add(s)),s}dispose(){for(const e of Y(this,Lt,"f"))e.dispose();Y(this,Lt,"f").clear()}}Tr=new WeakMap,Sr=new WeakMap,Pr=new WeakMap,Lt=new WeakMap;var K=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},w=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},_e,Xe,pt,vt,Xr,Tt,er,Ze,et,Ut,Ee,ft,J,re,us,Xi,ds,tr,ms,ps,Cr,Hi;const vs=Symbol.for("@vfx-js/effect.resolve-texture"),gs=Symbol.for("@vfx-js/effect.resolve-rt");function Eo(i){return i[vs]()}function Mi(i){return i[gs]}const To=`#version 300 es
precision highp float;
in vec3 position;
out vec2 uv;
out vec2 uvContent;
out vec2 uvSrc;
uniform vec4 contentRectUv;
uniform vec4 srcRectUv;
void main() {
    vec2 bufferUV = position.xy * 0.5 + 0.5;
    uv = bufferUV;
    uvContent = (bufferUV - contentRectUv.xy) / contentRectUv.zw;
    uvSrc = srcRectUv.xy + uvContent * srcRectUv.zw;
    gl_Position = vec4(position, 1.0);
}
`,So=`
precision highp float;
attribute vec3 position;
varying vec2 uv;
varying vec2 uvContent;
varying vec2 uvSrc;
uniform vec4 contentRectUv;
uniform vec4 srcRectUv;
void main() {
    vec2 bufferUV = position.xy * 0.5 + 0.5;
    uv = bufferUV;
    uvContent = (bufferUV - contentRectUv.xy) / contentRectUv.zw;
    uvSrc = srcRectUv.xy + uvContent * srcRectUv.zw;
    gl_Position = vec4(position, 1.0);
}
`,Po=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 outColor;
uniform sampler2D src;
void main() {
    outColor = texture(src, uv);
}
`,Co=`
precision highp float;
varying vec2 uv;
uniform sampler2D src;
void main() {
    gl_FragColor = texture2D(src, uv);
}
`,Fo=`#version 300 es
precision highp float;
in vec2 uvSrc;
out vec4 outColor;
uniform sampler2D src;
void main() {
    outColor = texture(src, uvSrc);
}
`,Ro=`
precision highp float;
varying vec2 uvSrc;
uniform sampler2D src;
void main() {
    gl_FragColor = texture2D(src, uvSrc);
}
`;class ko{constructor(e,t,r,s,n,a){_e.add(this),Xe.set(this,void 0),pt.set(this,void 0),vt.set(this,void 0),Xr.set(this,void 0),Tt.set(this,void 0),er.set(this,[]),Ze.set(this,[]),et.set(this,[]),Ut.set(this,[]),Ee.set(this,"init"),ft.set(this,!1),J.set(this,void 0),re.set(this,void 0),tr.set(this,[]),K(this,Xe,e,"f"),K(this,pt,e.gl,"f"),K(this,vt,r,"f"),K(this,Xr,a,"f"),K(this,Tt,new _o(e,t),"f"),K(this,J,{outputBufferW:1,outputBufferH:1,canvasBufferSize:[1,1],outputViewport:{x:0,y:0,w:1,h:1},elementBufferW:1,elementBufferH:1,contentRectUv:[0,0,1,1],srcRectUv:[0,0,1,1]},"f");const c={time:0,deltaTime:0,pixelRatio:r,resolution:[1,1],mouse:[0,0],mouseViewport:[0,0],intersection:0,enterTime:0,leaveTime:0,src:s,target:null,uniforms:{},vfxProps:n,dims:{element:[1,1],elementPixel:[1,1],canvas:[1,1],canvasPixel:[1,1],pixelRatio:r,contentRect:[0,0,1,1],srcRect:[0,0,1,1],canvasRect:[0,0,1,1]},quad:ki,gl:w(this,pt,"f"),createRenderTarget:l=>w(this,_e,"m",us).call(this,l),wrapTexture:(l,u)=>w(this,_e,"m",ds).call(this,l,u),draw:l=>w(this,_e,"m",ms).call(this,l),blit:(l,u,d)=>w(this,_e,"m",ps).call(this,l,u,d),onContextRestored:l=>{const u=w(this,Xe,"f").onContextRestored(l);return w(this,Ut,"f").push(u),u}};K(this,re,c,"f")}get ctx(){return w(this,re,"f")}setPhase(e){K(this,Ee,e,"f")}setFrameDims(e){K(this,J,e,"f"),w(this,re,"f").resolution=[e.canvasBufferSize[0],e.canvasBufferSize[1]];for(const t of w(this,et,"f"))t.resolver.resize?.(e.outputBufferW,e.outputBufferH)}setEffectDims(e){w(this,re,"f").dims=e}setFrameState(e){const t=w(this,re,"f");t.time=e.time,t.deltaTime=e.deltaTime,t.mouse=e.mouse,t.mouseViewport=e.mouseViewport,t.intersection=e.intersection,t.enterTime=e.enterTime,t.leaveTime=e.leaveTime,t.uniforms=e.uniforms}setSrc(e){w(this,re,"f").src=e}setOutput(e){w(this,re,"f").target=e}passthroughCopy(e,t,r){const s=w(this,Ee,"f");K(this,Ee,"render","f");const n=w(this,re,"f").target;w(this,re,"f").target=t;try{const a=w(this,J,"f").outputViewport;w(this,J,"f").outputViewport={...r};const c=w(this,re,"f").vfxProps.glslVersion==="100"?Co:Po;w(this,_e,"m",Cr).call(this,{frag:c,uniforms:{src:e},target:t}),w(this,J,"f").outputViewport=a}finally{w(this,re,"f").target=n,K(this,Ee,s,"f")}}clearRt(e){const t=w(this,pt,"f"),r=Mi(e);t.bindFramebuffer(t.FRAMEBUFFER,r.getWriteFbo().fbo),t.viewport(0,0,e.width,e.height),t.clearColor(0,0,0,0),t.disable(t.SCISSOR_TEST),t.clear(t.COLOR_BUFFER_BIT),t.bindFramebuffer(t.FRAMEBUFFER,null)}tickAutoUpdates(){for(const e of w(this,tr,"f"))e()}dispose(){K(this,Ee,"disposed","f");for(const e of w(this,Ut,"f"))e();K(this,Ut,[],"f");for(const e of w(this,Ze,"f"))e.resolver.dispose?.();K(this,Ze,[],"f"),K(this,et,[],"f");for(const e of w(this,er,"f"))e.dispose();K(this,er,[],"f"),w(this,Tt,"f").dispose(),K(this,tr,[],"f")}}Xe=new WeakMap,pt=new WeakMap,vt=new WeakMap,Xr=new WeakMap,Tt=new WeakMap,er=new WeakMap,Ze=new WeakMap,et=new WeakMap,Ut=new WeakMap,Ee=new WeakMap,ft=new WeakMap,J=new WeakMap,re=new WeakMap,tr=new WeakMap,_e=new WeakSet,us=function(e){const t=e?.persistent??!1,r=e?.float??!1,s=Ni(e?.wrap),n=e?.filter,a=e?.mipmap??!1,f=a!==!1,c=a===!0,l=e?.size,u=l?l[0]:w(this,J,"f").outputBufferW,d=l?l[1]:w(this,J,"f").outputBufferH;let h,m,p;if(t){const b=l?1:w(this,vt,"f"),_=l?u:u/b,y=l?d:d/b,P=new lr(w(this,Xe,"f"),_,y,b,r,{wrap:s,filter:n,mipmap:f});h={getReadTexture:()=>P.texture,getWriteFbo:()=>P.target,swap:()=>P.swap(),resize:l?void 0:(D,A)=>{P.resize(D/w(this,vt,"f"),A/w(this,vt,"f"))},dispose:()=>P.dispose()},f&&(h.regenerateMipmaps=()=>P.target.generateMipmaps(),h.mipmapAutoRegen=c),m=()=>P.target.width,p=()=>P.target.height}else{const b=new cr(w(this,Xe,"f"),u,d,{float:r,wrap:s,filter:n,mipmap:f});h={getReadTexture:()=>b.texture,getWriteFbo:()=>b,resize:l?void 0:(_,y)=>b.setSize(_,y),dispose:()=>b.dispose()},f&&(h.regenerateMipmaps=()=>b.generateMipmaps(),h.mipmapAutoRegen=c),m=()=>b.width,p=()=>b.height}let g;const S=ws(h,m,p,()=>w(this,_e,"m",Xi).call(this,g));return g={handle:S,resolver:h},w(this,Ze,"f").push(g),l||w(this,et,"f").push(g),S},Xi=function(e){const t=w(this,Ze,"f").indexOf(e);if(t<0)return;w(this,Ze,"f").splice(t,1);const r=w(this,et,"f").indexOf(e);r>=0&&w(this,et,"f").splice(r,1),e.resolver.dispose?.()},ds=function(e,t){const r=Ni(t?.wrap),s=t?.filter;let n,a,f,c=null;if(Mo(e)){if(!t?.size)throw new Error("[VFX-JS] wrapTexture(WebGLTexture) requires opts.size");const[u,d]=t.size;n=new j(w(this,Xe,"f"),void 0,{autoRegister:!1,externalHandle:e}),a=()=>u,f=()=>d}else{const u=e;n=new j(w(this,Xe,"f"),u);const d=t?.size,h=g=>{if(d)return g==="w"?d[0]:d[1];if(typeof HTMLImageElement<"u"&&u instanceof HTMLImageElement)return g==="w"?u.naturalWidth:u.naturalHeight;if(typeof HTMLVideoElement<"u"&&u instanceof HTMLVideoElement)return g==="w"?u.videoWidth:u.videoHeight;const x=u;return g==="w"?x.width:x.height};a=()=>h("w"),f=()=>h("h");const m=typeof HTMLVideoElement<"u"&&u instanceof HTMLVideoElement||typeof HTMLCanvasElement<"u"&&u instanceof HTMLCanvasElement||typeof OffscreenCanvas<"u"&&u instanceof OffscreenCanvas;(t?.autoUpdate??m)&&(c=()=>{n.needsUpdate=!0})}return n.wrapS=r[0],n.wrapT=r[1],s!==void 0&&(n.minFilter=s,n.magFilter=s),w(this,er,"f").push(n),c&&w(this,tr,"f").push(c),Hr(()=>n,a,f)},ms=function(e){if(w(this,Ee,"f")!=="render"){w(this,Ee,"f")==="update"&&!w(this,ft,"f")&&(K(this,ft,!0,"f"),console.warn("[VFX-JS] ctx.draw() called in update(); ignored. Move draws to render()."));return}w(this,_e,"m",Cr).call(this,e)},ps=function(e,t,r){if(w(this,Ee,"f")!=="render"){w(this,Ee,"f")==="update"&&!w(this,ft,"f")&&(K(this,ft,!0,"f"),console.warn("[VFX-JS] ctx.blit() called in update(); ignored. Move draws to render()."));return}const s=w(this,re,"f").vfxProps.glslVersion==="100"?Ro:Fo;w(this,_e,"m",Cr).call(this,{frag:s,uniforms:{src:e},target:t,blend:r?.blend,swap:r?.swap})},Cr=function(e){const t=w(this,pt,"f"),r=e.vert??(w(this,re,"f").vfxProps.glslVersion==="100"?So:To),s=w(this,Xr,"f").get(r,e.frag,w(this,re,"f").vfxProps.glslVersion),n=w(this,re,"f").target,a=e.target===void 0||e.target===null?n:e.target,f=a===null||a===n;let c,l,u,d,h,m,p;if(a===null)c=null,l=w(this,J,"f").outputViewport.x,u=w(this,J,"f").outputViewport.y,d=w(this,J,"f").outputViewport.w,h=w(this,J,"f").outputViewport.h;else{const b=Mi(a);c=b.getWriteFbo().fbo,f?(l=w(this,J,"f").outputViewport.x,u=w(this,J,"f").outputViewport.y,d=w(this,J,"f").outputViewport.w,h=w(this,J,"f").outputViewport.h):(l=0,u=0,d=a.width,h=a.height),m=b.swap,b.mipmapAutoRegen&&(p=b.regenerateMipmaps)}t.bindFramebuffer(t.FRAMEBUFFER,c),t.viewport(l,u,d,h),t.disable(t.SCISSOR_TEST);const g=e.blend??(a===null?"premultiplied":"none");cs(t,g),s.use();const x=w(this,_e,"m",Hi).call(this,e.uniforms);s.uploadUniforms(x);const S=e.geometry??ki;go(S)?w(this,Tt,"f").quad.draw():w(this,Tt,"f").resolve(S,s).draw(),p?.(),m&&e.swap!==!1&&m()},Hi=function(e){const t={};if(t.contentRectUv={value:w(this,J,"f").contentRectUv},t.srcRectUv={value:w(this,J,"f").srcRectUv},!e)return t;for(const[r,s]of Object.entries(e))t[r]=Ao(s);return t};function Mo(i){const e=globalThis.WebGLTexture;if(e&&typeof e=="function"&&i instanceof e)return!0;const t=i;return t.width===void 0&&t.naturalWidth===void 0&&t.videoWidth===void 0}function Ni(i){return i===void 0?["clamp","clamp"]:typeof i=="string"?[i,i]:[i[0],i[1]]}function Ao(i){return typeof i=="object"&&i!==null&&"__brand"in i?i.__brand==="EffectRenderTarget"?{value:Mi(i).getReadTexture()}:{value:Eo(i)}:{value:i}}function Hr(i,e,t){const r={__brand:"EffectTexture",get width(){return e()},get height(){return t()}};return Object.defineProperty(r,vs,{value:i}),r}function ws(i,e,t,r){const s={__brand:"EffectRenderTarget",get width(){return e()},get height(){return t()},dispose:r??(()=>{}),generateMipmaps:()=>i.regenerateMipmaps?.()};return Object.defineProperty(s,gs,{value:i}),s}function bs(i){return ws({getReadTexture:()=>i.texture,getWriteFbo:()=>i},()=>i.width,()=>i.height)}function ys(i){return typeof i=="number"?{top:i,right:i,bottom:i,left:i}:Array.isArray(i)?{top:i[0],right:i[1],bottom:i[2],left:i[3]}:{top:i.top??0,right:i.right??0,bottom:i.bottom??0,left:i.left??0}}function ur(i){return ys(i)}const Gi={top:0,right:0,bottom:0,left:0};function Nr(i){return ys(i)}function wi(i){return{top:i.top,right:i.right,bottom:i.bottom,left:i.left}}function bi(i){return{top:i.top,left:i.left,right:i.left+Math.ceil(i.right-i.left),bottom:i.top+Math.ceil(i.bottom-i.top)}}function yi(i,e){return{top:i.top-e.top,right:i.right+e.right,bottom:i.bottom+e.bottom,left:i.left-e.left}}function pr(i,e,t){return Math.min(Math.max(i,e),t)}function zo(i,e){const[t,r,s,n]=i,[a,f,c,l]=e;return c<=0||l<=0?[0,0,1,1]:[(t-a)/c,(r-f)/l,s/c,n/l]}function Io(i,e){const t=pr(e.left,i.left,i.right),s=(pr(e.right,i.left,i.right)-t)/(e.right-e.left),n=pr(e.top,i.top,i.bottom),f=(pr(e.bottom,i.top,i.bottom)-n)/(e.bottom-e.top);return s*f}var U=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},v=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},q,rr,Gr,$r,jr,qr,oe,Z,ge,ke,we,gt,Ye,ct,We,Yr,pe,Fr,Bt,xi,xs,$i,ti,_s,ji,ri,Es;class qi{constructor(e,t,r,s,n,a,f,c){q.add(this),rr.set(this,void 0),Gr.set(this,void 0),$r.set(this,void 0),jr.set(this,void 0),qr.set(this,void 0),oe.set(this,void 0),Z.set(this,void 0),ge.set(this,void 0),ke.set(this,[]),we.set(this,[]),gt.set(this,void 0),Ye.set(this,new Set),ct.set(this,!1),We.set(this,void 0),Yr.set(this,ur(0)),pe.set(this,null),U(this,rr,e,"f"),U(this,Gr,t,"f"),U(this,$r,r,"f"),U(this,jr,n,"f"),U(this,qr,c,"f"),U(this,oe,s,"f"),U(this,gt,a,"f"),U(this,We,f,"f"),U(this,Z,s.map(()=>v(this,q,"m",Bt).call(this)),"f"),s.length===0&&U(this,pe,v(this,q,"m",Bt).call(this),"f"),U(this,ge,v(this,q,"m",Fr).call(this),"f")}get effects(){return v(this,oe,"f")}get hosts(){return v(this,Z,"f")}get renderingIndices(){return v(this,ge,"f")}get stages(){return v(this,we,"f")}get hitTestPadBuffer(){return v(this,Yr,"f")}async initAll(){for(let e=0;e<v(this,oe,"f").length;e++){const t=v(this,oe,"f")[e],r=v(this,Z,"f")[e];r.setPhase("init");try{t.init&&await t.init(r.ctx)}catch(s){console.error(`[VFX-JS] effect[${e}].init() failed:`,s);for(let n=e-1;n>=0;n--)v(this,q,"m",xi).call(this,n),v(this,Z,"f")[n].dispose();throw v(this,Z,"f")[e].dispose(),s}r.setPhase("update")}}run(e){if(v(this,ct,"f")||!e.isVisible)return;U(this,ge,v(this,q,"m",Fr).call(this),"f");const t=v(this,ge,"f").length;for(const r of v(this,Z,"f"))r.setFrameState({time:e.time,deltaTime:e.deltaTime,mouse:e.mouse,mouseViewport:e.mouseViewport,intersection:e.intersection,enterTime:e.enterTime,leaveTime:e.leaveTime,uniforms:e.resolvedUniforms});v(this,q,"m",xs).call(this,e);for(let r=0;r<v(this,Z,"f").length;r++)v(this,Z,"f")[r].setFrameDims(v(this,q,"m",Es).call(this,r,e)),v(this,Z,"f")[r].setEffectDims(v(this,q,"m",_s).call(this,r,e));for(let r=0;r<v(this,oe,"f").length;r++){const s=v(this,oe,"f")[r];if(!s.update)continue;const n=v(this,Z,"f")[r];n.setPhase("update");try{s.update(n.ctx)}catch(a){const f=`${r}:update`;v(this,Ye,"f").has(f)||(v(this,Ye,"f").add(f),console.warn(`[VFX-JS] effect[${r}].update() threw; skipping this frame's update:`,a))}}if(t===0){(v(this,pe,"f")??v(this,Z,"f")[0]).passthroughCopy(v(this,gt,"f"),e.finalTarget,e.elementRectOnCanvasPx);return}for(let r=0;r<t;r++){const s=v(this,ge,"f")[r],n=v(this,Z,"f")[s],a=v(this,oe,"f")[s];if(!a.render)continue;n.setPhase("render"),n.tickAutoUpdates();const f=r===0?v(this,gt,"f"):v(this,ke,"f")[r-1].texHandle;n.setSrc(f);let c;r===t-1?c=e.finalTarget:(c=v(this,ke,"f")[r].rtHandle,n.clearRt(c)),n.setOutput(c);try{a.render(n.ctx)}catch(l){const u=`${s}:render`;v(this,Ye,"f").has(u)||(v(this,Ye,"f").add(u),console.warn(`[VFX-JS] effect[${s}].render() threw; falling back to passthrough:`,l));const d=v(this,we,"f")[r].outputViewport;c===null?n.passthroughCopy(f,null,d):r===t-1?n.passthroughCopy(f,c,d):n.passthroughCopy(f,c,{x:0,y:0,w:c.width,h:c.height})}n.setPhase("update")}}dispose(){if(!v(this,ct,"f")){U(this,ct,!0,"f");for(let e=v(this,oe,"f").length-1;e>=0;e--)v(this,q,"m",xi).call(this,e),v(this,Z,"f")[e].dispose();v(this,pe,"f")&&(v(this,pe,"f").dispose(),U(this,pe,null,"f"));for(const e of v(this,ke,"f"))e.fb.dispose();U(this,ke,[],"f"),U(this,we,[],"f")}}async replaceEffects(e){if(v(this,ct,"f"))throw new Error("[VFX-JS] replaceEffects on disposed chain");const t=v(this,oe,"f"),r=v(this,Z,"f"),s=new Map;for(let f=0;f<t.length;f++)s.set(t[f],r[f]);const n=new Array(e.length),a=[];for(let f=0;f<e.length;f++){const c=e[f],l=s.get(c);if(l)n[f]=l,s.delete(c);else{const u=v(this,q,"m",Bt).call(this);n[f]=u,a.push({host:u,effect:c})}}for(let f=0;f<a.length;f++){const{host:c,effect:l}=a[f];c.setPhase("init");try{l.init&&await l.init(c.ctx),c.setPhase("update")}catch(u){console.error("[VFX-JS] replaceEffects: new effect init() failed:",u);for(let d=f-1;d>=0;d--){const h=a[d];if(h.effect.dispose)try{h.effect.dispose()}catch(m){console.error("[VFX-JS] dispose during init rollback threw:",m)}h.host.dispose()}throw c.dispose(),u}}for(const[f,c]of s){if(f.dispose)try{f.dispose()}catch(l){console.error("[VFX-JS] effect.dispose() threw during replaceEffects:",l)}c.dispose()}for(const f of v(this,ke,"f"))f.fb.dispose();U(this,ke,[],"f"),U(this,we,[],"f"),e.length===0&&!v(this,pe,"f")?U(this,pe,v(this,q,"m",Bt).call(this),"f"):e.length>0&&v(this,pe,"f")&&(v(this,pe,"f").dispose(),U(this,pe,null,"f")),U(this,oe,e,"f"),U(this,Z,n,"f"),U(this,ge,v(this,q,"m",Fr).call(this),"f"),v(this,Ye,"f").clear()}}rr=new WeakMap,Gr=new WeakMap,$r=new WeakMap,jr=new WeakMap,qr=new WeakMap,oe=new WeakMap,Z=new WeakMap,ge=new WeakMap,ke=new WeakMap,we=new WeakMap,gt=new WeakMap,Ye=new WeakMap,ct=new WeakMap,We=new WeakMap,Yr=new WeakMap,pe=new WeakMap,q=new WeakSet,Fr=function(){return v(this,oe,"f").map((e,t)=>typeof e.render=="function"&&e.enabled!==!1?t:-1).filter(e=>e>=0)},Bt=function(){return new ko(v(this,rr,"f"),v(this,Gr,"f"),v(this,$r,"f"),v(this,gt,"f"),v(this,jr,"f"),v(this,qr,"f"))},xi=function(e){const t=v(this,oe,"f")[e];if(t.dispose)try{t.dispose()}catch(r){console.error(`[VFX-JS] effect[${e}].dispose() threw:`,r)}},xs=function(e){const t=v(this,ge,"f").length;if(U(this,we,new Array(t),"f"),t===0)return;const r=v(this,We,"f")?e.canvasBufferSize:e.elementBufferSize,s=[0,0,r[0],r[1]],n=v(this,q,"m",ri).call(this,e);let a=s;for(let d=0;d<t;d++){const h=v(this,ge,"f")[d],m=v(this,oe,"f")[h],p=d===t-1,x=v(this,q,"m",$i).call(this,m,a,s,n,e)??a,S=[x[2],x[3]],b=zo(s,x),_=p?{x:e.elementRectOnCanvasPx.x+x[0],y:e.elementRectOnCanvasPx.y+x[1],w:S[0],h:S[1]}:{x:0,y:0,w:S[0],h:S[1]};v(this,we,"f")[d]={dstRect:x,dstBufferSize:S,contentRectUv:b,outputViewport:_},p||v(this,q,"m",ji).call(this,d,S),a=x}const[f,c,l,u]=v(this,we,"f")[t-1].dstRect;U(this,Yr,ur({top:Math.max(0,c+u-r[1]),right:Math.max(0,f+l-r[0]),bottom:Math.max(0,-c),left:Math.max(0,-f)}),"f")},$i=function(e,t,r,s,n){if(e.outputRect)return e.outputRect(v(this,q,"m",ti).call(this,n,r,t,s))},ti=function(e,t,r,s){const n=e.canvasBufferSize[0]/e.canvasSize[0]||1;return{element:v(this,We,"f")?e.canvasSize:e.elementSize,elementPixel:v(this,We,"f")?e.canvasBufferSize:e.elementBufferSize,canvas:e.canvasSize,canvasPixel:e.canvasBufferSize,pixelRatio:n,contentRect:t,srcRect:r,canvasRect:s}},_s=function(e,t){const r=v(this,We,"f")?t.canvasBufferSize:t.elementBufferSize,s=[0,0,r[0],r[1]],n=v(this,q,"m",ri).call(this,t),a=v(this,ge,"f").indexOf(e),f=a<=0?s:v(this,we,"f")[a-1].dstRect;return v(this,q,"m",ti).call(this,t,s,f,n)},ji=function(e,t){const r=v(this,ke,"f")[e];if(r&&r.fb.width===t[0]&&r.fb.height===t[1])return;r&&r.fb.dispose();const s=new cr(v(this,rr,"f"),t[0],t[1]),n=bs(s),a=Hr(()=>s.texture,()=>s.width,()=>s.height);v(this,ke,"f")[e]={fb:s,rtHandle:n,texHandle:a,bufferSize:t}},ri=function(e){const[t,r]=e.canvasBufferSize;if(v(this,We,"f"))return[0,0,t,r];const{x:s,y:n}=e.elementRectOnCanvasPx;return[-s,-n,t,r]},Es=function(e,t){const r=v(this,ge,"f").indexOf(e);let s,n,a,f,c;if(r<0)s=t.elementBufferSize[0],n=t.elementBufferSize[1],a={x:0,y:0,w:s,h:n},f=[0,0,1,1],c=[0,0,1,1];else{const l=v(this,we,"f")[r];s=l.dstBufferSize[0],n=l.dstBufferSize[1],a=l.outputViewport,f=l.contentRectUv,c=r===0?[0,0,1,1]:v(this,we,"f")[r-1].contentRectUv}return{outputBufferW:s,outputBufferH:n,canvasBufferSize:t.canvasBufferSize,outputViewport:a,elementBufferW:t.elementBufferSize[0],elementBufferH:t.elementBufferSize[1],contentRectUv:f,srcRectUv:c}};function Ge(i){this.data=i,this.pos=0}Ge.prototype.readByte=function(){return this.data[this.pos++]};Ge.prototype.peekByte=function(){return this.data[this.pos]};Ge.prototype.readBytes=function(i){return this.data.subarray(this.pos,this.pos+=i)};Ge.prototype.peekBytes=function(i){return this.data.subarray(this.pos,this.pos+i)};Ge.prototype.readString=function(i){for(var e="",t=0;t<i;t++)e+=String.fromCharCode(this.readByte());return e};Ge.prototype.readBitArray=function(){for(var i=[],e=this.readByte(),t=7;t>=0;t--)i.push(!!(e&1<<t));return i};Ge.prototype.readUnsigned=function(i){var e=this.readBytes(2);return i?(e[1]<<8)+e[0]:(e[0]<<8)+e[1]};function dr(i){this.stream=new Ge(i),this.output={}}dr.prototype.parse=function(i){return this.parseParts(this.output,i),this.output};dr.prototype.parseParts=function(i,e){for(var t=0;t<e.length;t++){var r=e[t];this.parsePart(i,r)}};dr.prototype.parsePart=function(i,e){var t=e.label,r;if(!(e.requires&&!e.requires(this.stream,this.output,i)))if(e.loop){for(var s=[];e.loop(this.stream);){var n={};this.parseParts(n,e.parts),s.push(n)}i[t]=s}else e.parts?(r={},this.parseParts(r,e.parts),i[t]=r):e.parser?(r=e.parser(this.stream,this.output,i),e.skip||(i[t]=r)):e.bits&&(i[t]=this.parseBits(e.bits))};function Vo(i){return i.reduce(function(e,t){return e*2+t},0)}dr.prototype.parseBits=function(i){var e={},t=this.stream.readBitArray();for(var r in i){var s=i[r];s.length?e[r]=Vo(t.slice(s.index,s.index+s.length)):e[r]=t[s.index]}return e};var W={readByte:function(){return function(i){return i.readByte()}},readBytes:function(i){return function(e){return e.readBytes(i)}},readString:function(i){return function(e){return e.readString(i)}},readUnsigned:function(i){return function(e){return e.readUnsigned(i)}},readArray:function(i,e){return function(t,r,s){for(var n=e(t,r,s),a=new Array(n),f=0;f<n;f++)a[f]=t.readBytes(i);return a}}},Zr={label:"blocks",parser:function(i){for(var e=[],t=0,r=0,s=i.readByte();s!==r;s=i.readByte())e.push(i.readBytes(s)),t+=s;var n=new Uint8Array(t);t=0;for(var a=0;a<e.length;a++)n.set(e[a],t),t+=e[a].length;return n}},Lo={label:"gce",requires:function(i){var e=i.peekBytes(2);return e[0]===33&&e[1]===249},parts:[{label:"codes",parser:W.readBytes(2),skip:!0},{label:"byteSize",parser:W.readByte()},{label:"extras",bits:{future:{index:0,length:3},disposal:{index:3,length:3},userInput:{index:6},transparentColorGiven:{index:7}}},{label:"delay",parser:W.readUnsigned(!0)},{label:"transparentColorIndex",parser:W.readByte()},{label:"terminator",parser:W.readByte(),skip:!0}]},Uo={label:"image",requires:function(i){var e=i.peekByte();return e===44},parts:[{label:"code",parser:W.readByte(),skip:!0},{label:"descriptor",parts:[{label:"left",parser:W.readUnsigned(!0)},{label:"top",parser:W.readUnsigned(!0)},{label:"width",parser:W.readUnsigned(!0)},{label:"height",parser:W.readUnsigned(!0)},{label:"lct",bits:{exists:{index:0},interlaced:{index:1},sort:{index:2},future:{index:3,length:2},size:{index:5,length:3}}}]},{label:"lct",requires:function(i,e,t){return t.descriptor.lct.exists},parser:W.readArray(3,function(i,e,t){return Math.pow(2,t.descriptor.lct.size+1)})},{label:"data",parts:[{label:"minCodeSize",parser:W.readByte()},Zr]}]},Bo={label:"text",requires:function(i){var e=i.peekBytes(2);return e[0]===33&&e[1]===1},parts:[{label:"codes",parser:W.readBytes(2),skip:!0},{label:"blockSize",parser:W.readByte()},{label:"preData",parser:function(i,e,t){return i.readBytes(t.text.blockSize)}},Zr]},Wo={label:"application",requires:function(i,e,t){var r=i.peekBytes(2);return r[0]===33&&r[1]===255},parts:[{label:"codes",parser:W.readBytes(2),skip:!0},{label:"blockSize",parser:W.readByte()},{label:"id",parser:function(i,e,t){return i.readString(t.blockSize)}},Zr]},Do={label:"comment",requires:function(i,e,t){var r=i.peekBytes(2);return r[0]===33&&r[1]===254},parts:[{label:"codes",parser:W.readBytes(2),skip:!0},Zr]},Oo={label:"frames",parts:[Lo,Wo,Do,Uo,Bo],loop:function(i){var e=i.peekByte();return e===33||e===44}},Xo=[{label:"header",parts:[{label:"signature",parser:W.readString(3)},{label:"version",parser:W.readString(3)}]},{label:"lsd",parts:[{label:"width",parser:W.readUnsigned(!0)},{label:"height",parser:W.readUnsigned(!0)},{label:"gct",bits:{exists:{index:0},resolution:{index:1,length:3},sort:{index:4},size:{index:5,length:3}}},{label:"backgroundColorIndex",parser:W.readByte()},{label:"pixelAspectRatio",parser:W.readByte()}]},{label:"gct",requires:function(i,e){return e.lsd.gct.exists},parser:W.readArray(3,function(i,e){return Math.pow(2,e.lsd.gct.size+1)})},Oo];function Ai(i){var e=new Uint8Array(i),t=new dr(e);this.raw=t.parse(Xo),this.raw.hasImages=!1;for(var r=0;r<this.raw.frames.length;r++)if(this.raw.frames[r].image){this.raw.hasImages=!0;break}}Ai.prototype.decompressFrame=function(i,e){if(i>=this.raw.frames.length)return null;var t=this.raw.frames[i];if(t.image){var r=t.image.descriptor.width*t.image.descriptor.height,s=a(t.image.data.minCodeSize,t.image.data.blocks,r);t.image.descriptor.lct.interlaced&&(s=f(s,t.image.descriptor.width));var n={pixels:s,dims:{top:t.image.descriptor.top,left:t.image.descriptor.left,width:t.image.descriptor.width,height:t.image.descriptor.height}};return t.image.descriptor.lct&&t.image.descriptor.lct.exists?n.colorTable=t.image.lct:n.colorTable=this.raw.gct,t.gce&&(n.delay=(t.gce.delay||10)*10,n.disposalType=t.gce.extras.disposal,t.gce.extras.transparentColorGiven&&(n.transparentIndex=t.gce.transparentColorIndex)),e&&(n.patch=c(n)),n}return null;function a(l,u,d){var h=4096,m=-1,p=d,g,x,S,b,_,y,P,D,A,$,F,E,z,O,de,Le,$e=new Array(d),ie=new Array(h),se=new Array(h),Rt=new Array(h+1);for(E=l,x=1<<E,_=x+1,g=x+2,P=m,b=E+1,S=(1<<b)-1,A=0;A<x;A++)ie[A]=0,se[A]=A;for(F=D=z=O=Le=de=0,$=0;$<p;){if(O===0){if(D<b){F+=u[de]<<D,D+=8,de++;continue}if(A=F&S,F>>=b,D-=b,A>g||A==_)break;if(A==x){b=E+1,S=(1<<b)-1,g=x+2,P=m;continue}if(P==m){Rt[O++]=se[A],P=A,z=A;continue}for(y=A,A==g&&(Rt[O++]=z,A=P);A>x;)Rt[O++]=se[A],A=ie[A];z=se[A]&255,Rt[O++]=z,g<h&&(ie[g]=P,se[g]=z,g++,(g&S)===0&&g<h&&(b++,S+=g)),P=y}O--,$e[Le++]=Rt[O],$++}for($=Le;$<p;$++)$e[$]=0;return $e}function f(l,u){for(var d=new Array(l.length),h=l.length/u,m=function(_,y){var P=l.slice(y*u,(y+1)*u);d.splice.apply(d,[_*u,u].concat(P))},p=[0,4,2,1],g=[8,8,4,2],x=0,S=0;S<4;S++)for(var b=p[S];b<h;b+=g[S])m(b,x),x++;return d}function c(l){for(var u=l.pixels.length,d=new Uint8ClampedArray(u*4),h=0;h<u;h++){var m=h*4,p=l.pixels[h],g=l.colorTable[p];d[m]=g[0],d[m+1]=g[1],d[m+2]=g[2],d[m+3]=p!==l.transparentIndex?255:0}return d}};Ai.prototype.decompressFrames=function(i,e,t){e===void 0&&(e=0),t===void 0?t=this.raw.frames.length:t=Math.min(t,this.raw.frames.length);for(var r=[],s=e;s<t;s++){var n=this.raw.frames[s];n.image&&r.push(this.decompressFrame(s,i))}return r};class ei{static async create(e,t){const r=await fetch(e).then(f=>f.arrayBuffer()).then(f=>new Ai(f)),s=r.decompressFrames(!0,void 0,void 0),{width:n,height:a}=r.raw.lsd;return new ei(s,n,a,t)}constructor(e,t,r,s){this.frames=[],this.index=0,this.playTime=0,this.frames=e,this.canvas=document.createElement("canvas"),this.ctx=this.canvas.getContext("2d"),this.pixelRatio=s,this.canvas.width=t,this.canvas.height=r,this.startTime=Date.now()}getCanvas(){return this.canvas}update(){const t=Date.now()-this.startTime;for(;this.playTime<t;){const n=this.frames[this.index%this.frames.length];this.playTime+=n.delay,this.index++}const r=this.frames[this.index%this.frames.length],s=new ImageData(r.patch,r.dims.width,r.dims.height);this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height),this.ctx.putImageData(s,r.dims.left,r.dims.top)}}var be=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},Wt,Dt,Ot,_i,Ei;class Ho{constructor(e){this.isContextLost=!1,Wt.set(this,new Set),Dt.set(this,new Set),Ot.set(this,new Set),_i.set(this,r=>{r.preventDefault(),this.isContextLost=!0;for(const s of be(this,Dt,"f"))s()}),Ei.set(this,()=>{this.isContextLost=!1;const r=this.gl;r.getExtension("EXT_color_buffer_float"),r.getExtension("EXT_color_buffer_half_float");for(const s of be(this,Wt,"f"))s.restore();for(const s of be(this,Ot,"f"))s()});const t=e.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1,preserveDrawingBuffer:!1});if(!t)throw new Error("[VFX-JS] WebGL2 is not available.");this.gl=t,this.canvas=e,t.getExtension("EXT_color_buffer_float"),t.getExtension("EXT_color_buffer_half_float"),this.floatLinearFilter=!!t.getExtension("OES_texture_float_linear"),this.maxTextureSize=t.getParameter(t.MAX_TEXTURE_SIZE),e.addEventListener("webglcontextlost",be(this,_i,"f"),!1),e.addEventListener("webglcontextrestored",be(this,Ei,"f"),!1)}setSize(e,t,r){const s=Math.floor(e*r),n=Math.floor(t*r);(this.canvas.width!==s||this.canvas.height!==n)&&(this.canvas.width=s,this.canvas.height=n)}addResource(e){be(this,Wt,"f").add(e)}removeResource(e){be(this,Wt,"f").delete(e)}onContextLost(e){return be(this,Dt,"f").add(e),()=>be(this,Dt,"f").delete(e)}onContextRestored(e){return be(this,Ot,"f").add(e),()=>be(this,Ot,"f").delete(e)}}Wt=new WeakMap,Dt=new WeakMap,Ot=new WeakMap,_i=new WeakMap,Ei=new WeakMap;var Ts=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},vr=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},Rr,kr,Kr,Ti;class No{constructor(e){Rr.add(this),kr.set(this,void 0),Kr.set(this,void 0),Ts(this,kr,e,"f"),this.gl=e.gl,vr(this,Rr,"m",Ti).call(this),e.addResource(this)}restore(){vr(this,Rr,"m",Ti).call(this)}draw(){const e=this.gl;e.bindVertexArray(this.vao),e.drawArrays(e.TRIANGLES,0,6)}dispose(){vr(this,kr,"f").removeResource(this),this.gl.deleteVertexArray(this.vao),this.gl.deleteBuffer(vr(this,Kr,"f"))}}kr=new WeakMap,Kr=new WeakMap,Rr=new WeakSet,Ti=function(){const e=this.gl,t=e.createVertexArray(),r=e.createBuffer();if(!t||!r)throw new Error("[VFX-JS] Failed to create quad VAO");this.vao=t,Ts(this,Kr,r,"f");const s=new Float32Array([-1,-1,0,1,-1,0,-1,1,0,-1,1,0,1,-1,0,1,1,0]);e.bindVertexArray(t),e.bindBuffer(e.ARRAY_BUFFER,r),e.bufferData(e.ARRAY_BUFFER,s,e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,3,e.FLOAT,!1,0,0),e.bindVertexArray(null),e.bindBuffer(e.ARRAY_BUFFER,null)};function Si(i,e,t,r={}){return new cr(i,e,t,{float:r.float??!1})}function Ss(i,e){const t=e.renderingToBuffer??!1;let r;t?r="none":e.premultipliedAlpha?r="premultiplied":r="normal";const s=e.glslVersion??ns(e.fragmentShader),n=e.vertexShader??(s==="100"?Js:is);return new fs(i,n,e.fragmentShader,e.uniforms,r,s)}var qe=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},I=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},Q,Xt,Me,Ht,lt,Ue;class Yi{constructor(e,t,r,s,n,a,f,c){if(Q.set(this,void 0),Xt.set(this,void 0),Me.set(this,void 0),Ht.set(this,void 0),lt.set(this,void 0),Ue.set(this,void 0),qe(this,Ht,s??!1,"f"),qe(this,lt,n??!1,"f"),qe(this,Ue,a,"f"),qe(this,Xt,{},"f"),qe(this,Q,{src:{value:null},offset:{value:new Ve},resolution:{value:new Ve},viewport:{value:new hr},time:{value:0},mouse:{value:new Ve},passIndex:{value:0}},"f"),r)for(const[l,u]of Object.entries(r))typeof u=="function"?(I(this,Xt,"f")[l]=u,I(this,Q,"f")[l]={value:u()}):I(this,Q,"f")[l]={value:u};this.pass=Ss(e,{fragmentShader:t,uniforms:I(this,Q,"f"),renderingToBuffer:f??!1,premultipliedAlpha:!0,glslVersion:c})}get uniforms(){return I(this,Q,"f")}setUniforms(e,t,r,s,n,a){I(this,Q,"f").src.value=e,I(this,Q,"f").resolution.value.set(r.w*t,r.h*t),I(this,Q,"f").offset.value.set(r.x*t,r.y*t),I(this,Q,"f").time.value=s,I(this,Q,"f").mouse.value.set(n*t,a*t)}updateCustomUniforms(e){for(const[t,r]of Object.entries(I(this,Xt,"f")))I(this,Q,"f")[t]&&(I(this,Q,"f")[t].value=r());if(e)for(const[t,r]of Object.entries(e))I(this,Q,"f")[t]&&(I(this,Q,"f")[t].value=r())}initializeBackbuffer(e,t,r,s){I(this,Ht,"f")&&!I(this,Me,"f")&&(I(this,Ue,"f")?qe(this,Me,new lr(e,I(this,Ue,"f")[0],I(this,Ue,"f")[1],1,I(this,lt,"f")),"f"):qe(this,Me,new lr(e,t,r,s,I(this,lt,"f")),"f"))}resizeBackbuffer(e,t){I(this,Me,"f")&&!I(this,Ue,"f")&&I(this,Me,"f").resize(e,t)}registerBufferUniform(e){I(this,Q,"f")[e]||(I(this,Q,"f")[e]={value:null})}get backbuffer(){return I(this,Me,"f")}get persistent(){return I(this,Ht,"f")}get float(){return I(this,lt,"f")}get size(){return I(this,Ue,"f")}dispose(){this.pass.dispose(),I(this,Me,"f")?.dispose()}}Q=new WeakMap,Xt=new WeakMap,Me=new WeakMap,Ht=new WeakMap,lt=new WeakMap,Ue=new WeakMap;var Go=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},it=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},Mr,Ke;class $o{constructor(e){Mr.set(this,void 0),Ke.set(this,new Map),Go(this,Mr,e,"f")}get(e,t,r){const s=`${t}\0${e}\0${r??""}`;let n=it(this,Ke,"f").get(s);return n||(n=new as(it(this,Mr,"f"),e,t,r),it(this,Ke,"f").set(s,n)),n}get size(){return it(this,Ke,"f").size}dispose(){for(const e of it(this,Ke,"f").values())e.dispose();it(this,Ke,"f").clear()}}Mr=new WeakMap,Ke=new WeakMap;var L=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},o=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},C,Re,ze,k,Qe,tt,St,he,le,G,wt,ce,rt,He,Nt,Ar,Gt,Be,T,te,$t,ne,jt,Je,Te,Se,Pe,Ce,qt,Ps,Yt,zr,Ir,Cs,Fs,Vr,Rs,Pi,ii,Lr,Ki,Jr,si,ue,Ur,ks,Ji,Ms,As,zs;const Qr=new Map;class jo{constructor(e,t){C.add(this),Re.set(this,void 0),ze.set(this,void 0),k.set(this,void 0),Qe.set(this,void 0),tt.set(this,void 0),St.set(this,void 0),he.set(this,void 0),le.set(this,[]),G.set(this,void 0),wt.set(this,new Map),ce.set(this,null),rt.set(this,!1),He.set(this,new WeakSet),Nt.set(this,{}),Ar.set(this,{}),Gt.set(this,0),Be.set(this,void 0),T.set(this,2),te.set(this,[]),$t.set(this,Date.now()/1e3),ne.set(this,Nr(0)),jt.set(this,Nr(0)),Je.set(this,[0,0]),Te.set(this,0),Se.set(this,0),Pe.set(this,0),Ce.set(this,0),qt.set(this,new WeakMap),Yt.set(this,async()=>{if(typeof window<"u"){for(const r of o(this,te,"f"))if(r.type==="text"&&r.isInViewport){const s=r.element.getBoundingClientRect(),n=Math.ceil(s.width),a=Math.ceil(s.height);(n!==r.width||a!==r.height)&&(await o(this,C,"m",Ir).call(this,r),r.width=n,r.height=a)}for(const r of o(this,te,"f"))if(r.type==="text"&&!r.isInViewport){const s=r.element.getBoundingClientRect(),n=Math.ceil(s.width),a=Math.ceil(s.height);(n!==r.width||a!==r.height)&&(await o(this,C,"m",Ir).call(this,r),r.width=n,r.height=a)}}}),zr.set(this,r=>{typeof window<"u"&&(L(this,Pe,r.clientX,"f"),L(this,Ce,window.innerHeight-r.clientY,"f"))}),Vr.set(this,()=>{this.isPlaying()&&(this.render(),L(this,Be,requestAnimationFrame(o(this,Vr,"f")),"f"))}),L(this,Re,e,"f"),L(this,ze,t,"f"),L(this,k,new Ho(t),"f"),L(this,Qe,o(this,k,"f").gl,"f"),o(this,Qe,"f").clearColor(0,0,0,0),L(this,T,e.pixelRatio,"f"),L(this,tt,new No(o(this,k,"f")),"f"),L(this,St,new $o(o(this,k,"f")),"f"),typeof window<"u"&&(window.addEventListener("resize",o(this,Yt,"f")),window.addEventListener("pointermove",o(this,zr,"f"))),o(this,Yt,"f").call(this),L(this,he,new uo(o(this,k,"f")),"f"),o(this,C,"m",ks).call(this,e.postEffects),o(this,k,"f").onContextRestored(()=>{o(this,Qe,"f").clearColor(0,0,0,0)})}destroy(){this.stop(),typeof window<"u"&&(window.removeEventListener("resize",o(this,Yt,"f")),window.removeEventListener("pointermove",o(this,zr,"f"))),o(this,G,"f")?.dispose();for(const e of o(this,wt,"f").values())e?.dispose();for(const e of o(this,le,"f"))e.pass.dispose();o(this,ce,"f")&&(o(this,ce,"f").dispose(),L(this,ce,null,"f"),L(this,rt,!1,"f")),o(this,he,"f").dispose(),o(this,St,"f").dispose(),o(this,tt,"f").dispose()}async addElement(e,t={},r){if(t.effect!==void 0)return o(this,C,"m",Cs).call(this,e,t,t.effect,r);const s=o(this,C,"m",Fs).call(this,t),n=e.getBoundingClientRect(),a=Bs(e)?bi(n):wi(n),[f,c]=Vs(t.overflow),l=yi(a,c),u=Ls(t.intersection),d=e.style.opacity===""?1:Number.parseFloat(e.style.opacity);let h,m,p=!1;if(e instanceof HTMLImageElement)if(m="img",p=!!e.src.match(/\.gif/i),p){const E=await ei.create(e.src,o(this,T,"f"));Qr.set(e,E),h=new j(o(this,k,"f"),E.getCanvas())}else{const E=await di(e.src);h=new j(o(this,k,"f"),E)}else if(e instanceof HTMLVideoElement)h=new j(o(this,k,"f"),e),m="video";else if(e instanceof HTMLCanvasElement)e.hasAttribute("layoutsubtree")&&r?(h=new j(o(this,k,"f"),r),m="hic"):(h=new j(o(this,k,"f"),e),m="canvas");else{const E=await vi(e,d,void 0,this.maxTextureSize);h=new j(o(this,k,"f"),E),m="text"}const[g,x]=Us(t.wrap);h.wrapS=g,h.wrapT=x,h.needsUpdate=!0;const S=t.autoCrop??!0;if(m!=="hic"){if(t.overlay!==!0)if(typeof t.overlay=="number")e.style.setProperty("opacity",t.overlay.toString());else{const E=m==="video"?"0.0001":"0";e.style.setProperty("opacity",E.toString())}}const b={src:{value:h},resolution:{value:new Ve},offset:{value:new Ve},time:{value:0},enterTime:{value:-1},leaveTime:{value:-1},mouse:{value:new Ve},intersection:{value:0},viewport:{value:new hr},autoCrop:{value:S}},_={};if(t.uniforms!==void 0)for(const[E,z]of Object.entries(t.uniforms))typeof z=="function"?(b[E]={value:z()},_[E]=z):b[E]={value:z};let y;t.backbuffer&&(y=(()=>{const E=(l.right-l.left)*o(this,T,"f"),z=(l.bottom-l.top)*o(this,T,"f");return new lr(o(this,k,"f"),E,z,o(this,T,"f"),!1)})(),b.backbuffer={value:y.texture});const P=new Map,D=new Map;for(let E=0;E<s.length-1;E++){const z=s[E].target??`pass${E}`;s[E]={...s[E],target:z};const O=s[E].size,de=O?O[0]:(l.right-l.left)*o(this,T,"f"),Le=O?O[1]:(l.bottom-l.top)*o(this,T,"f");if(s[E].persistent){const $e=O?1:o(this,T,"f"),ie=O?O[0]:l.right-l.left,se=O?O[1]:l.bottom-l.top;D.set(z,new lr(o(this,k,"f"),ie,se,$e,s[E].float))}else P.set(z,Si(o(this,k,"f"),de,Le,{float:s[E].float}))}const A=[];for(let E=0;E<s.length;E++){const z=s[E],O=z.frag,de={...b},Le={};for(const[ie,se]of P)ie!==z.target&&O.match(new RegExp(`uniform\\s+sampler2D\\s+${ie}\\b`))&&(de[ie]={value:se.texture});for(const[ie,se]of D)O.match(new RegExp(`uniform\\s+sampler2D\\s+${ie}\\b`))&&(de[ie]={value:se.texture});if(z.uniforms)for(const[ie,se]of Object.entries(z.uniforms))typeof se=="function"?(de[ie]={value:se()},Le[ie]=se):de[ie]={value:se};const $e=Ss(o(this,k,"f"),{vertexShader:z.vert,fragmentShader:O,uniforms:de,renderingToBuffer:z.target!==void 0,glslVersion:z.glslVersion});A.push({pass:$e,uniforms:de,uniformGenerators:{..._,...Le},target:z.target,persistent:z.persistent,float:z.float,size:z.size,backbuffer:z.target?D.get(z.target):void 0})}const $=Date.now()/1e3,F={type:m,element:e,isInViewport:!1,isInLogicalViewport:!1,width:a.right-a.left,height:a.bottom-a.top,passes:A,bufferTargets:P,startTime:$,enterTime:$,leaveTime:Number.NEGATIVE_INFINITY,release:t.release??Number.POSITIVE_INFINITY,isGif:p,isFullScreen:f,overflow:c,intersection:u,originalOpacity:d,srcTexture:h,zIndex:t.zIndex??0,backbuffer:y,autoCrop:S};o(this,C,"m",Jr).call(this,F,a,$),o(this,te,"f").push(F),o(this,te,"f").sort((E,z)=>E.zIndex-z.zIndex)}async updateElementEffects(e,t){const r=o(this,te,"f").find(l=>l.element===e);if(!r)throw new Error("[VFX-JS] updateElementEffects: element not registered");if(!r.chain)throw new Error("[VFX-JS] updateElementEffects: element is on the shader path; effect-only updates are not supported");const s=Array.isArray(t)?[...t]:[t],n=r.chain.effects,a=new Set(n),f=[];for(const l of s)if(!a.has(l)){if(o(this,He,"f").has(l))throw new Error("[VFX-JS] Effect instance already attached. Construct a new instance per `vfx.add()` / `postEffect`.");f.push(l)}await r.chain.replaceEffects(s);const c=new Set(s);for(const l of n)c.has(l)||o(this,He,"f").delete(l);for(const l of f)o(this,He,"f").add(l)}removeElement(e){const t=o(this,te,"f").findIndex(r=>r.element===e);if(t!==-1){const r=o(this,te,"f").splice(t,1)[0];if(r.chain)o(this,C,"m",Lr).call(this,r.chain.effects),r.chain.dispose();else{for(const s of r.bufferTargets.values())s.dispose();for(const s of r.passes)s.pass.dispose(),s.backbuffer?.dispose();r.backbuffer?.dispose()}r.srcTexture.dispose(),e.style.setProperty("opacity",r.originalOpacity.toString())}}updateTextElement(e){const t=o(this,te,"f").findIndex(r=>r.element===e);return t!==-1?o(this,C,"m",Ir).call(this,o(this,te,"f")[t]):Promise.resolve()}async updateImageElement(e){const t=o(this,te,"f").find(a=>a.element===e);if(!t||t.type!=="img"||t.isGif)return;const r=await di(e.src),s=t.srcTexture,n=new j(o(this,k,"f"),r);n.wrapS=s.wrapS,n.wrapT=s.wrapT,n.needsUpdate=!0,!t.chain&&t.passes.length>0&&(t.passes[0].uniforms.src.value=n),t.srcTexture=n,s.dispose()}updateCanvasElement(e){const t=o(this,te,"f").find(r=>r.element===e);if(t){const r=t.srcTexture,s=new j(o(this,k,"f"),e);s.wrapS=r.wrapS,s.wrapT=r.wrapT,s.needsUpdate=!0,!t.chain&&t.passes.length>0&&(t.passes[0].uniforms.src.value=s),t.srcTexture=s,r.dispose()}}updateHICTexture(e,t){const r=o(this,te,"f").find(n=>n.element===e);if(!r||r.type!=="hic")return;const s=r.srcTexture;if(s.source===t)s.needsUpdate=!0;else{const n=new j(o(this,k,"f"),t);n.wrapS=s.wrapS,n.wrapT=s.wrapT,n.needsUpdate=!0,!r.chain&&r.passes.length>0&&(r.passes[0].uniforms.src.value=n),r.srcTexture=n,s.dispose()}}get maxTextureSize(){return o(this,k,"f").maxTextureSize}isPlaying(){return o(this,Be,"f")!==void 0}play(){this.isPlaying()||L(this,Be,requestAnimationFrame(o(this,Vr,"f")),"f")}stop(){o(this,Be,"f")!==void 0&&(cancelAnimationFrame(o(this,Be,"f")),L(this,Be,void 0,"f"))}render(){const e=Date.now()/1e3,t=o(this,Qe,"f");o(this,C,"m",Ps).call(this),t.bindFramebuffer(t.FRAMEBUFFER,null),t.viewport(0,0,o(this,ze,"f").width,o(this,ze,"f").height),t.clear(t.COLOR_BUFFER_BIT);const r=o(this,ne,"f").right-o(this,ne,"f").left,s=o(this,ne,"f").bottom-o(this,ne,"f").top,n=_t(0,0,r,s),a=o(this,C,"m",Pi).call(this);a&&(o(this,C,"m",zs).call(this,r,s),o(this,G,"f")&&(t.bindFramebuffer(t.FRAMEBUFFER,o(this,G,"f").fbo),t.clear(t.COLOR_BUFFER_BIT),t.bindFramebuffer(t.FRAMEBUFFER,null)));for(const f of o(this,te,"f")){const c=f.element.getBoundingClientRect(),l=f.type==="text"?bi(c):wi(c),u=o(this,C,"m",Jr).call(this,f,l,e);if(!u.isVisible)continue;if(f.chain){o(this,C,"m",Rs).call(this,f,l,u,e);continue}const d=f.passes[0].uniforms;d.time.value=e-f.startTime,d.resolution.value.set((l.right-l.left)*o(this,T,"f"),(l.bottom-l.top)*o(this,T,"f")),d.mouse.value.set((o(this,Pe,"f")+o(this,Te,"f"))*o(this,T,"f"),(o(this,Ce,"f")+o(this,Se,"f"))*o(this,T,"f"));for(const _ of f.passes)for(const[y,P]of Object.entries(_.uniformGenerators))_.uniforms[y].value=P();Qr.get(f.element)?.update(),(f.type==="video"||f.isGif)&&(d.src.value.needsUpdate=!0);const h=mi(l,s,o(this,Te,"f"),o(this,Se,"f")),m=mi(u.rectWithOverflow,s,o(this,Te,"f"),o(this,Se,"f"));f.backbuffer&&(f.passes[0].uniforms.backbuffer.value=f.backbuffer.texture);{const _=f.isFullScreen?n:m,y=Math.max(1,_.w*o(this,T,"f")),P=Math.max(1,_.h*o(this,T,"f")),D=Math.max(1,_.w),A=Math.max(1,_.h);for(let $=0;$<f.passes.length-1;$++){const F=f.passes[$];if(!F.size)if(F.backbuffer)F.backbuffer.resize(D,A);else{const E=f.bufferTargets.get(F.target);E&&(E.width!==y||E.height!==P)&&E.setSize(y,P)}}}const p=new Map;for(const _ of f.passes)_.backbuffer&&_.target&&p.set(_.target,_.backbuffer.texture);let g=f.srcTexture;const x=o(this,Pe,"f")+o(this,Te,"f")-h.x,S=o(this,Ce,"f")+o(this,Se,"f")-h.y;for(let _=0;_<f.passes.length-1;_++){const y=f.passes[_],P=f.isFullScreen?n:m;y.uniforms.src.value=g;for(const[F,E]of p)y.uniforms[F]&&(y.uniforms[F].value=E);for(const[F,E]of Object.entries(y.uniformGenerators))y.uniforms[F]&&(y.uniforms[F].value=E());const D=y.size?y.size[0]:P.w*o(this,T,"f"),A=y.size?y.size[1]:P.h*o(this,T,"f"),$=y.size?_t(0,0,y.size[0],y.size[1]):_t(0,0,P.w,P.h);if(y.uniforms.resolution.value.set(D,A),y.uniforms.offset.value.set(0,0),y.uniforms.mouse.value.set(x/P.w*D,S/P.h*A),y.backbuffer)o(this,C,"m",ue).call(this,y.pass,y.backbuffer.target,$,y.uniforms,!0),y.backbuffer.swap(),g=y.backbuffer.texture;else{const F=f.bufferTargets.get(y.target);if(!F)continue;o(this,C,"m",ue).call(this,y.pass,F,$,y.uniforms,!0),g=F.texture}y.target&&p.set(y.target,g)}const b=f.passes[f.passes.length-1];b.uniforms.src.value=g,b.uniforms.resolution.value.set(c.width*o(this,T,"f"),c.height*o(this,T,"f")),b.uniforms.offset.value.set(h.x*o(this,T,"f"),h.y*o(this,T,"f")),b.uniforms.mouse.value.set((o(this,Pe,"f")+o(this,Te,"f"))*o(this,T,"f"),(o(this,Ce,"f")+o(this,Se,"f"))*o(this,T,"f"));for(const[_,y]of p)b.uniforms[_]&&(b.uniforms[_].value=y);for(const[_,y]of Object.entries(b.uniformGenerators))b.uniforms[_]&&(b.uniforms[_].value=y());f.backbuffer?(b.uniforms.backbuffer.value=f.backbuffer.texture,f.isFullScreen?(f.backbuffer.resize(r,s),o(this,C,"m",Ur).call(this,f,h.x,h.y),o(this,C,"m",ue).call(this,b.pass,f.backbuffer.target,n,b.uniforms,!0),f.backbuffer.swap(),o(this,he,"f").setUniforms(f.backbuffer.texture,o(this,T,"f"),n),o(this,C,"m",ue).call(this,o(this,he,"f").pass,a&&o(this,G,"f")||null,n,o(this,he,"f").uniforms,!1)):(f.backbuffer.resize(m.w,m.h),o(this,C,"m",Ur).call(this,f,f.overflow.left,f.overflow.bottom),o(this,C,"m",ue).call(this,b.pass,f.backbuffer.target,f.backbuffer.getViewport(),b.uniforms,!0),f.backbuffer.swap(),o(this,he,"f").setUniforms(f.backbuffer.texture,o(this,T,"f"),m),o(this,C,"m",ue).call(this,o(this,he,"f").pass,a&&o(this,G,"f")||null,m,o(this,he,"f").uniforms,!1))):(o(this,C,"m",Ur).call(this,f,h.x,h.y),o(this,C,"m",ue).call(this,b.pass,a&&o(this,G,"f")||null,f.isFullScreen?n:m,b.uniforms,!1))}a&&o(this,G,"f")&&(o(this,ce,"f")&&o(this,rt,"f")?o(this,C,"m",Ms).call(this,n,e):o(this,C,"m",As).call(this,n,e))}}Re=new WeakMap,ze=new WeakMap,k=new WeakMap,Qe=new WeakMap,tt=new WeakMap,St=new WeakMap,he=new WeakMap,le=new WeakMap,G=new WeakMap,wt=new WeakMap,ce=new WeakMap,rt=new WeakMap,He=new WeakMap,Nt=new WeakMap,Ar=new WeakMap,Gt=new WeakMap,Be=new WeakMap,T=new WeakMap,te=new WeakMap,$t=new WeakMap,ne=new WeakMap,jt=new WeakMap,Je=new WeakMap,Te=new WeakMap,Se=new WeakMap,Pe=new WeakMap,Ce=new WeakMap,qt=new WeakMap,Yt=new WeakMap,zr=new WeakMap,Vr=new WeakMap,C=new WeakSet,Ps=function(){if(typeof window>"u")return;const e=o(this,ze,"f").ownerDocument,t=e.compatMode==="BackCompat"?e.body:e.documentElement,r=t.clientWidth,s=t.clientHeight,n=window.scrollX,a=window.scrollY;let f,c;if(o(this,Re,"f").fixedCanvas)f=0,c=0;else if(o(this,Re,"f").wrapper)f=r*o(this,Re,"f").scrollPadding[0],c=s*o(this,Re,"f").scrollPadding[1];else{const d=e.body.scrollWidth-(n+r),h=e.body.scrollHeight-(a+s);f=Zi(r*o(this,Re,"f").scrollPadding[0],0,d),c=Zi(s*o(this,Re,"f").scrollPadding[1],0,h)}const l=r+f*2,u=s+c*2;(l!==o(this,Je,"f")[0]||u!==o(this,Je,"f")[1])&&(o(this,ze,"f").style.width=`${l}px`,o(this,ze,"f").style.height=`${u}px`,o(this,k,"f").setSize(l,u,o(this,T,"f")),L(this,ne,Nr({top:-c,left:-f,right:r+f,bottom:s+c}),"f"),L(this,jt,Nr({top:0,left:0,right:r,bottom:s}),"f"),L(this,Je,[l,u],"f"),L(this,Te,f,"f"),L(this,Se,c,"f")),o(this,Re,"f").fixedCanvas||o(this,ze,"f").style.setProperty("transform",`translate(${n-f}px, ${a-c}px)`)},Ir=async function(e){if(!o(this,qt,"f").get(e.element)){o(this,qt,"f").set(e.element,!0);try{const t=e.srcTexture,r=t.source instanceof OffscreenCanvas?t.source:void 0,s=await vi(e.element,e.originalOpacity,r,this.maxTextureSize);if(s.width===0||s.width===0)throw"omg";const n=new j(o(this,k,"f"),s);n.wrapS=t.wrapS,n.wrapT=t.wrapT,n.needsUpdate=!0,!e.chain&&e.passes.length>0&&(e.passes[0].uniforms.src.value=n),e.srcTexture=n,t.dispose()}catch(t){console.error(t)}o(this,qt,"f").set(e.element,!1)}},Cs=async function(e,t,r,s){t.shader!==void 0&&console.warn("[VFX-JS] Both `shader` and `effect` specified; `effect` takes precedence."),t.overflow!==void 0&&console.warn("[VFX-JS] `overflow` is shader-path only and is ignored by the effect path. Use each effect's own `outputRect` (with `dims.canvasRect` for fullscreen) to control its dst rect.");const n=Array.isArray(r)?[...r]:[r];o(this,C,"m",ii).call(this,n);const a=e.getBoundingClientRect(),f=Bs(e)?bi(a):wi(a),[c,l]=Vs(t.overflow),u=Ls(t.intersection),d=e.style.opacity===""?1:Number.parseFloat(e.style.opacity);let h,m,p=!1;if(e instanceof HTMLImageElement)if(m="img",p=!!e.src.match(/\.gif/i),p){const F=await ei.create(e.src,o(this,T,"f"));Qr.set(e,F),h=new j(o(this,k,"f"),F.getCanvas())}else{const F=await di(e.src);h=new j(o(this,k,"f"),F)}else if(e instanceof HTMLVideoElement)h=new j(o(this,k,"f"),e),m="video";else if(e instanceof HTMLCanvasElement)e.hasAttribute("layoutsubtree")&&s?(h=new j(o(this,k,"f"),s),m="hic"):(h=new j(o(this,k,"f"),e),m="canvas");else{const F=await vi(e,d,void 0,this.maxTextureSize);h=new j(o(this,k,"f"),F),m="text"}const[g,x]=Us(t.wrap);h.wrapS=g,h.wrapT=x,h.needsUpdate=!0;const S=t.autoCrop??!0;if(m!=="hic"){if(t.overlay!==!0)if(typeof t.overlay=="number")e.style.setProperty("opacity",t.overlay.toString());else{const F=m==="video"?"0.0001":"0";e.style.setProperty("opacity",F.toString())}}const b=Date.now()/1e3,_={type:m,element:e,isInViewport:!1,isInLogicalViewport:!1,width:f.right-f.left,height:f.bottom-f.top,passes:[],bufferTargets:new Map,startTime:b,enterTime:b,leaveTime:Number.NEGATIVE_INFINITY,release:t.release??Number.POSITIVE_INFINITY,isGif:p,isFullScreen:c,overflow:l,intersection:u,originalOpacity:d,srcTexture:h,zIndex:t.zIndex??0,backbuffer:void 0,autoCrop:S,effectLastRenderTime:b},y=Hr(()=>_.srcTexture,()=>Qi(_.srcTexture,"w"),()=>Qi(_.srcTexture,"h")),P={},D={};if(t.uniforms)for(const[F,E]of Object.entries(t.uniforms))typeof E=="function"?(D[F]=E,P[F]=E()):P[F]=E;_.effectUniformGenerators=D,_.effectStaticUniforms=P;const A={autoCrop:S,glslVersion:t.glslVersion??"300 es"},$=new qi(o(this,k,"f"),o(this,tt,"f"),o(this,T,"f"),n,A,y,!1,o(this,St,"f"));try{await $.initAll()}catch(F){throw o(this,C,"m",Lr).call(this,n),h.dispose(),e.style.setProperty("opacity",d.toString()),F}_.chain=$,o(this,C,"m",Jr).call(this,_,f,b),o(this,te,"f").push(_),o(this,te,"f").sort((F,E)=>F.zIndex-E.zIndex)},Fs=function(e){const t=s=>s.glslVersion===void 0&&e.glslVersion!==void 0?{...s,glslVersion:e.glslVersion}:s;if(Array.isArray(e.shader))return e.shader.map(t);const r=o(this,C,"m",si).call(this,e.shader||"uvGradient");return[t({frag:r})]},Rs=function(e,t,r,s){const n=e.chain;if(!n)return;const a=o(this,T,"f");Qr.get(e.element)?.update(),(e.type==="video"||e.isGif)&&(e.srcTexture.needsUpdate=!0);const f={...e.effectStaticUniforms??{}};if(e.effectUniformGenerators)for(const[_,y]of Object.entries(e.effectUniformGenerators))f[_]=y();const c=o(this,ne,"f").right-o(this,ne,"f").left,l=o(this,ne,"f").bottom-o(this,ne,"f").top,u=mi(t,l,o(this,Te,"f"),o(this,Se,"f")),d=o(this,Pe,"f")+o(this,Te,"f")-u.x,h=o(this,Ce,"f")+o(this,Se,"f")-u.y,m=t.right-t.left,p=t.bottom-t.top,g=e.effectLastRenderTime??s,x=s-g;e.effectLastRenderTime=s;const b=o(this,C,"m",Pi).call(this)&&o(this,G,"f")?bs(o(this,G,"f")):null;n.run({time:s-e.startTime,deltaTime:x,mouse:[d*a,h*a],mouseViewport:[o(this,Pe,"f")*a,o(this,Ce,"f")*a],intersection:r.intersection,enterTime:s-e.enterTime,leaveTime:s-e.leaveTime,resolvedUniforms:f,canvasSize:[c,l],canvasBufferSize:[c*a,l*a],elementSize:[m,p],elementBufferSize:[m*a,p*a],elementRectOnCanvasPx:{x:u.x*a,y:u.y*a,w:u.w*a,h:u.h*a},finalTarget:b,isVisible:r.isVisible})},Pi=function(){return o(this,le,"f").length>0||o(this,ce,"f")!==null&&o(this,rt,"f")},ii=function(e){for(const t of e)if(o(this,He,"f").has(t))throw new Error("[VFX-JS] Effect instance already attached. Construct a new instance per `vfx.add()` / `postEffect`.");for(const t of e)o(this,He,"f").add(t)},Lr=function(e){for(const t of e)o(this,He,"f").delete(t)},Ki=function(e){const t=e.hitTestPadBuffer,r=o(this,T,"f");return ur({top:t.top/r,right:t.right/r,bottom:t.bottom/r,left:t.left/r})},Jr=function(e,t,r){const s=e.chain?o(this,C,"m",Ki).call(this,e.chain):e.overflow,n=yi(t,s),a=e.isFullScreen||Is(o(this,jt,"f"),n),f=yi(o(this,jt,"f"),e.intersection.rootMargin),c=Io(f,t),l=e.isFullScreen||qo(f,t,c,e.intersection.threshold);!e.isInLogicalViewport&&l&&(e.enterTime=r,e.leaveTime=Number.POSITIVE_INFINITY),e.isInLogicalViewport&&!l&&(e.leaveTime=r),e.isInViewport=a,e.isInLogicalViewport=l;const u=a&&r-e.leaveTime<=e.release;if(u&&!e.chain&&e.passes.length>0){const d=e.passes[0].uniforms;d.intersection.value=c,d.enterTime.value=r-e.enterTime,d.leaveTime.value=r-e.leaveTime}return{isVisible:u,intersection:c,rectWithOverflow:n}},si=function(e){return e in zi?zi[e]:e},ue=function(e,t,r,s,n){const a=o(this,Qe,"f");n&&t!==null&&t!==o(this,G,"f")&&(a.bindFramebuffer(a.FRAMEBUFFER,t.fbo),a.viewport(0,0,t.width,t.height),a.clear(a.COLOR_BUFFER_BIT));const f=s.viewport;f&&f.value instanceof hr&&f.value.set(r.x*o(this,T,"f"),r.y*o(this,T,"f"),r.w*o(this,T,"f"),r.h*o(this,T,"f"));try{ho(a,o(this,tt,"f"),e,t,r,o(this,Je,"f")[0],o(this,Je,"f")[1],o(this,T,"f"))}catch(c){console.error(c)}},Ur=function(e,t,r){const s=e.passes[0].uniforms.offset.value;s.x=t*o(this,T,"f"),s.y=r*o(this,T,"f")},ks=function(e){const t=e.length===1&&!("frag"in e[0])?e[0]:null;if(t&&t.effect!==void 0){o(this,C,"m",Ji).call(this,t,t.effect);return}const r=[],s=[];for(const a of e)"frag"in a&&s.push(a);for(let a=0;a<s.length-1;a++)s[a].target||(s[a]={...s[a],target:`pass${a}`});for(const a of e){let f,c,l;if("frag"in a)f=a.frag,c=new Yi(o(this,k,"f"),f,a.uniforms,a.persistent??!1,a.float??!1,a.size,a.target!==void 0,a.glslVersion),l=a.target;else{if(a.shader===void 0)throw new Error("VFXPostEffect requires `shader` (the `effect` path is not implemented yet).");f=o(this,C,"m",si).call(this,a.shader),c=new Yi(o(this,k,"f"),f,a.uniforms,a.persistent??!1,a.float??!1,void 0,!1,a.glslVersion),a.persistent&&c.registerBufferUniform("backbuffer"),l=void 0}r.push(f);const u={};if(a.uniforms)for(const[d,h]of Object.entries(a.uniforms))typeof h=="function"&&(u[d]=h);o(this,le,"f").push({pass:c,target:l,generators:u})}for(const a of s)a.target&&o(this,wt,"f").set(a.target,void 0);const n=o(this,le,"f").map(a=>a.target).filter(a=>a!==void 0);for(let a=0;a<o(this,le,"f").length;a++)for(const f of n)r[a].match(new RegExp(`uniform\\s+sampler2D\\s+${f}\\b`))&&o(this,le,"f")[a].pass.registerBufferUniform(f)},Ji=function(e,t){e.shader!==void 0&&console.warn("[VFX-JS] Both `shader` and `effect` specified on post-effect; `effect` takes precedence.");const r=Array.isArray(t)?[...t]:[t];o(this,C,"m",ii).call(this,r);const s=Hr(()=>{const f=o(this,G,"f");if(!f)throw new Error("[VFX-JS] post-effect chain active without target");return f.texture},()=>o(this,G,"f")?.width??0,()=>o(this,G,"f")?.height??0),n={autoCrop:!0,glslVersion:e.glslVersion??"300 es"},a=new qi(o(this,k,"f"),o(this,tt,"f"),o(this,T,"f"),r,n,s,!0,o(this,St,"f"));if(e.uniforms)for(const[f,c]of Object.entries(e.uniforms))typeof c=="function"?(o(this,Ar,"f")[f]=c,o(this,Nt,"f")[f]=c()):o(this,Nt,"f")[f]=c;L(this,ce,a,"f"),L(this,Gt,Date.now()/1e3,"f"),a.initAll().then(()=>{o(this,ce,"f")===a&&L(this,rt,!0,"f")}).catch(f=>{console.error("[VFX-JS] Post-effect init failed; post-effect disabled:",f),o(this,ce,"f")===a&&(o(this,C,"m",Lr).call(this,o(this,ce,"f").effects),o(this,ce,"f").dispose(),L(this,ce,null,"f"),L(this,rt,!1,"f"))})},Ms=function(e,t){const r=o(this,ce,"f");if(!r)return;const s=o(this,T,"f"),n={...o(this,Nt,"f")};for(const[m,p]of Object.entries(o(this,Ar,"f")))n[m]=p();const a=o(this,ne,"f").right-o(this,ne,"f").left,f=o(this,ne,"f").bottom-o(this,ne,"f").top,c=o(this,Gt,"f"),l=t-c;L(this,Gt,t,"f");const u=[a,f],d=[a*s,f*s],h={x:e.x*s,y:e.y*s,w:e.w*s,h:e.h*s};r.run({time:t-o(this,$t,"f"),deltaTime:l,mouse:[o(this,Pe,"f")*s,o(this,Ce,"f")*s],mouseViewport:[o(this,Pe,"f")*s,o(this,Ce,"f")*s],intersection:1,enterTime:0,leaveTime:0,resolvedUniforms:n,canvasSize:u,canvasBufferSize:d,elementSize:u,elementBufferSize:d,elementRectOnCanvasPx:h,finalTarget:null,isVisible:!0})},As=function(e,t){if(!o(this,G,"f"))return;let r=o(this,G,"f").texture;const s=new Map;for(const{pass:n,target:a}of o(this,le,"f"))a&&n.backbuffer&&s.set(a,n.backbuffer.texture);for(let n=0;n<o(this,le,"f").length;n++){const{pass:a,target:f,generators:c}=o(this,le,"f")[n],l=n===o(this,le,"f").length-1,u=o(this,Pe,"f")+o(this,Te,"f"),d=o(this,Ce,"f")+o(this,Se,"f"),h=a.size;if(h){const[m,p]=h;a.uniforms.src.value=r,a.uniforms.resolution.value.set(m,p),a.uniforms.offset.value.set(0,0),a.uniforms.time.value=t-o(this,$t,"f"),a.uniforms.mouse.value.set(u/e.w*m,d/e.h*p)}else a.setUniforms(r,o(this,T,"f"),e,t-o(this,$t,"f"),u,d);a.uniforms.passIndex.value=n,a.updateCustomUniforms(c);for(const[m,p]of s){const g=a.uniforms[m];g&&(g.value=p)}if(l)a.backbuffer?(a.uniforms.backbuffer&&(a.uniforms.backbuffer.value=a.backbuffer.texture),o(this,C,"m",ue).call(this,a.pass,a.backbuffer.target,e,a.uniforms,!0),a.backbuffer.swap(),o(this,he,"f").setUniforms(a.backbuffer.texture,o(this,T,"f"),e),o(this,C,"m",ue).call(this,o(this,he,"f").pass,null,e,o(this,he,"f").uniforms,!1)):o(this,C,"m",ue).call(this,a.pass,null,e,a.uniforms,!1);else if(a.backbuffer){a.uniforms.backbuffer&&(a.uniforms.backbuffer.value=a.backbuffer.texture);const m=h?_t(0,0,h[0]/o(this,T,"f"),h[1]/o(this,T,"f")):e;o(this,C,"m",ue).call(this,a.pass,a.backbuffer.target,m,a.uniforms,!0),a.backbuffer.swap(),r=a.backbuffer.texture,f&&s.set(f,a.backbuffer.texture)}else{const m=f??`postEffect${n}`;let p=o(this,wt,"f").get(m);const g=h?h[0]:e.w*o(this,T,"f"),x=h?h[1]:e.h*o(this,T,"f");(!p||p.width!==g||p.height!==x)&&(p?.dispose(),p=Si(o(this,k,"f"),g,x,{float:a.float}),o(this,wt,"f").set(m,p));const S=h?_t(0,0,h[0]/o(this,T,"f"),h[1]/o(this,T,"f")):e;o(this,C,"m",ue).call(this,a.pass,p,S,a.uniforms,!0),r=p.texture,f&&s.set(f,p.texture)}}},zs=function(e,t){const r=e*o(this,T,"f"),s=t*o(this,T,"f");(!o(this,G,"f")||o(this,G,"f").width!==r||o(this,G,"f").height!==s)&&(o(this,G,"f")?.dispose(),L(this,G,Si(o(this,k,"f"),r,s),"f"));for(const{pass:n}of o(this,le,"f"))n.persistent&&!n.backbuffer?n.initializeBackbuffer(o(this,k,"f"),e,t,o(this,T,"f")):n.backbuffer&&n.resizeBackbuffer(e,t)};function Is(i,e){return e.left<=i.right&&e.right>=i.left&&e.top<=i.bottom&&e.bottom>=i.top}function qo(i,e,t,r){return r===0?Is(i,e):t>=r}function Vs(i){return i===!0?[!0,Gi]:i===void 0?[!1,Gi]:[!1,ur(i)]}function Ls(i){const e=i?.threshold??0,t=ur(i?.rootMargin??0);return{threshold:e,rootMargin:t}}function Qi(i,e){const t=i.source;if(!t)return 0;if(typeof HTMLImageElement<"u"&&t instanceof HTMLImageElement)return e==="w"?t.naturalWidth:t.naturalHeight;if(typeof HTMLVideoElement<"u"&&t instanceof HTMLVideoElement)return e==="w"?t.videoWidth:t.videoHeight;const r=t;return e==="w"?r.width:r.height}function oi(i){return i==="repeat"?"repeat":i==="mirror"?"mirror":"clamp"}function Us(i){if(!i)return["clamp","clamp"];if(Array.isArray(i))return[oi(i[0]),oi(i[1])];const e=oi(i);return[e,e]}function Zi(i,e,t){return Math.max(e,Math.min(t,i))}function Bs(i){return!(i instanceof HTMLImageElement||i instanceof HTMLVideoElement||i instanceof HTMLCanvasElement)}function Yo(){try{const i=document.createElement("canvas");return(i.getContext("webgl2")||i.getContext("webgl"))!==null}catch{return!1}}var es=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},R=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},ht,V,Br,Fe,Ws,Ds,Os,Xs;function Ko(){if(typeof window>"u")throw"Cannot find 'window'. VFX-JS only runs on the browser.";if(typeof document>"u")throw"Cannot find 'document'. VFX-JS only runs on the browser."}function Jo(i){return{position:i?"fixed":"absolute",top:0,left:0,width:"0px",height:"0px","z-index":9999,"pointer-events":"none"}}class Hs{static init(e){try{return new Hs(e)}catch{return null}}constructor(e={}){if(ht.add(this),V.set(this,void 0),Br.set(this,void 0),Fe.set(this,new Map),Ko(),!Yo())throw new Error("[VFX-JS] WebGL is not available in this environment.");const t=ao(e),r=document.createElement("canvas"),s=Jo(t.fixedCanvas);for(const[n,a]of Object.entries(s))r.style.setProperty(n,a.toString());t.zIndex!==void 0&&r.style.setProperty("z-index",t.zIndex.toString()),(t.wrapper??document.body).appendChild(r),es(this,Br,r,"f"),es(this,V,new jo(t,r),"f"),t.autoplay&&R(this,V,"f").play()}async add(e,t,r){e instanceof HTMLImageElement?await R(this,ht,"m",Ws).call(this,e,t):e instanceof HTMLVideoElement?await R(this,ht,"m",Ds).call(this,e,t):e instanceof HTMLCanvasElement?e.hasAttribute("layoutsubtree")&&r?await R(this,V,"f").addElement(e,t,r):await R(this,ht,"m",Os).call(this,e,t):await R(this,ht,"m",Xs).call(this,e,t)}updateHICTexture(e,t){R(this,V,"f").updateHICTexture(e,t)}get maxTextureSize(){return R(this,V,"f").maxTextureSize}async addHTML(e,t){if(!no())return console.warn("html-in-canvas not supported, falling back to dom-to-canvas"),this.add(e,t);t.overlay!==void 0&&console.warn("addHTML does not support overlay mode (layoutsubtree hides children). Ignoring overlay option.");const{overlay:r,...s}=t;let n=R(this,Fe,"f").get(e);n&&R(this,V,"f").removeElement(n);const{canvas:a,initialCapture:f}=await oo(e,{onCapture:c=>{R(this,V,"f").updateHICTexture(a,c)},maxSize:R(this,V,"f").maxTextureSize});n=a,R(this,Fe,"f").set(e,n),await R(this,V,"f").addElement(n,s,f)}remove(e){const t=R(this,Fe,"f").get(e);t?(Ii(t,e),R(this,Fe,"f").delete(e),R(this,V,"f").removeElement(t)):R(this,V,"f").removeElement(e)}updateEffects(e,t){const r=R(this,Fe,"f").get(e)??e;return R(this,V,"f").updateElementEffects(r,t)}async update(e){const t=R(this,Fe,"f").get(e);if(t){t.requestPaint();return}if(e instanceof HTMLImageElement)return R(this,V,"f").updateImageElement(e);if(e instanceof HTMLCanvasElement){R(this,V,"f").updateCanvasElement(e);return}else return R(this,V,"f").updateTextElement(e)}play(){R(this,V,"f").play()}stop(){R(this,V,"f").stop()}render(){R(this,V,"f").render()}destroy(){for(const[e,t]of R(this,Fe,"f"))Ii(t,e);R(this,Fe,"f").clear(),R(this,V,"f").destroy(),R(this,Br,"f").remove()}}V=new WeakMap,Br=new WeakMap,Fe=new WeakMap,ht=new WeakSet,Ws=function(e,t){return e.complete?R(this,V,"f").addElement(e,t):new Promise(r=>{e.addEventListener("load",()=>{R(this,V,"f").addElement(e,t),r()},{once:!0})})},Ds=function(e,t){return e.readyState>=3?R(this,V,"f").addElement(e,t):new Promise(r=>{e.addEventListener("canplay",()=>{R(this,V,"f").addElement(e,t),r()},{once:!0})})},Os=function(e,t){return R(this,V,"f").addElement(e,t)},Xs=function(e,t){return R(this,V,"f").addElement(e,t)};var Ae=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},M=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},Ci,ee,ae,De,Pt,Kt,Jt,Ns;const Qo=`#version 300 es
precision highp float;
in vec2 uvSrc;
in vec2 uvContent;
out vec4 outColor;
uniform sampler2D src;
uniform float threshold;
uniform float softness;
uniform float edgeFade;

void main() {
    // Hard-gate sampling to uvSrc in [0,1]: a bare clamp would smear
    // src's edge pixels into the pad (visible as a stretched image
    // when edgeFade x pad reaches past the src buffer). The clamp on
    // texture() keeps the sampler happy; srcMask zeroes what lies
    // outside the actual src content.
    vec2 insideSrc = step(vec2(0.0), uvSrc) * step(uvSrc, vec2(1.0));
    float srcMask = insideSrc.x * insideSrc.y;
    vec3 srgb = texture(src, clamp(uvSrc, 0.0, 1.0)).rgb * srcMask;
    vec3 lin = pow(srgb, vec3(2.2));

    // COD:AW (Jimenez 2014) / Unity HDRP soft-knee brightness
    // response. Quadratic ramp of half-width (threshold * softness)
    // centred on the cutoff — softness gates mid-luma pixels on
    // BOTH sides of threshold, so raising it *widens* the bloom
    // (the previous one-sided smoothstep did the opposite).
    // softness=0 collapses to a hard threshold; softness=1 extends
    // the knee down to zero. br uses max-channel (COD convention)
    // so saturated primaries still trigger bloom where a Rec.709
    // luma would have hidden them.
    float br = max(max(lin.r, lin.g), lin.b);
    float knee = threshold * softness;
    float rq = clamp(br - threshold + knee, 0.0, 2.0 * knee);
    rq = rq * rq / (4.0 * knee + 1e-4);
    float contribution = max(rq, br - threshold) / max(br, 1e-4);

    // Chebyshev distance outside the inner rect in uvContent units;
    // 0 inside, positive in the pad region.
    vec2 outside = max(vec2(0.0), max(-uvContent, uvContent - 1.0));
    float outDist = max(outside.x, outside.y);
    float mask = 1.0 - smoothstep(0.0, edgeFade, outDist);
    float f = contribution * mask;

    outColor = vec4(lin * f, f);
}
`,ts=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 outColor;
uniform sampler2D src;
uniform vec2 texelSize;
uniform int karis;

vec4 s(vec2 o) { return texture(src, uv + o); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

void main() {
    vec2 t = texelSize;
    vec4 a = s(vec2(-2.0 * t.x, -2.0 * t.y));
    vec4 b = s(vec2( 0.0,       -2.0 * t.y));
    vec4 c = s(vec2( 2.0 * t.x, -2.0 * t.y));
    vec4 d = s(vec2(-2.0 * t.x,  0.0));
    vec4 e = s(vec2( 0.0,        0.0));
    vec4 f = s(vec2( 2.0 * t.x,  0.0));
    vec4 g = s(vec2(-2.0 * t.x,  2.0 * t.y));
    vec4 h = s(vec2( 0.0,        2.0 * t.y));
    vec4 i = s(vec2( 2.0 * t.x,  2.0 * t.y));
    vec4 j = s(vec2(-1.0 * t.x, -1.0 * t.y));
    vec4 k = s(vec2( 1.0 * t.x, -1.0 * t.y));
    vec4 l = s(vec2(-1.0 * t.x,  1.0 * t.y));
    vec4 m = s(vec2( 1.0 * t.x,  1.0 * t.y));

    vec4 box1 = (a + b + d + e) * 0.25;
    vec4 box2 = (b + c + e + f) * 0.25;
    vec4 box3 = (d + e + g + h) * 0.25;
    vec4 box4 = (e + f + h + i) * 0.25;
    vec4 box5 = (j + k + l + m) * 0.25;

    vec4 color;
    if (karis == 1) {
        float w1 = 1.0 / (1.0 + luma(box1.rgb));
        float w2 = 1.0 / (1.0 + luma(box2.rgb));
        float w3 = 1.0 / (1.0 + luma(box3.rgb));
        float w4 = 1.0 / (1.0 + luma(box4.rgb));
        float w5 = 1.0 / (1.0 + luma(box5.rgb));
        color = (box1 * w1 + box2 * w2 + box3 * w3 + box4 * w4 + box5 * w5)
              / (w1 + w2 + w3 + w4 + w5);
    } else {
        color = box1 * 0.125 + box2 * 0.125 + box3 * 0.125 + box4 * 0.125
              + box5 * 0.5;
    }
    outColor = color;
}
`,Zo=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 outColor;
uniform sampler2D srcSmall;
uniform sampler2D srcLarge;
uniform vec2 texelSize;
uniform float weightLarge;
uniform float weightSmall;

void main() {
    vec2 t = texelSize;
    vec4 sum = vec4(0.0);
    sum += texture(srcSmall, uv + vec2(-t.x, -t.y)) * 1.0;
    sum += texture(srcSmall, uv + vec2( 0.0, -t.y)) * 2.0;
    sum += texture(srcSmall, uv + vec2( t.x, -t.y)) * 1.0;
    sum += texture(srcSmall, uv + vec2(-t.x,  0.0)) * 2.0;
    sum += texture(srcSmall, uv                  ) * 4.0;
    sum += texture(srcSmall, uv + vec2( t.x,  0.0)) * 2.0;
    sum += texture(srcSmall, uv + vec2(-t.x,  t.y)) * 1.0;
    sum += texture(srcSmall, uv + vec2( 0.0,  t.y)) * 2.0;
    sum += texture(srcSmall, uv + vec2( t.x,  t.y)) * 1.0;
    sum *= (1.0 / 16.0);
    outColor = texture(srcLarge, uv) * weightLarge + sum * weightSmall;
}
`,en=`#version 300 es
precision highp float;
in vec2 uv;
in vec2 uvSrc;
in vec2 uvContent;
out vec4 outColor;
uniform sampler2D src;
uniform sampler2D bloom;
uniform vec2 texelSize;
uniform float intensity;
uniform float dither;
uniform float edgeFade;

// Interleaved gradient noise (Jimenez 2014). Cheap, high-quality,
// spatially decorrelated — perfect for breaking 8-bit quantisation
// bands in the gamma-encoded bloom halo.
float ign(vec2 p) {
    return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
    // 5×5 binomial gaussian ([1,4,6,4,1]/16 outer-producted) via 9
    // bilinear taps at ±1.2 source texels. Each bilinear fetch
    // integrates a tap-pair perfectly, so result ≡ 25-tap convolution.
    vec2 t = texelSize * 1.2;
    vec4 b = vec4(0.0);
    b += texture(bloom, uv + vec2(-t.x, -t.y)) * 25.0;
    b += texture(bloom, uv + vec2( 0.0, -t.y)) * 30.0;
    b += texture(bloom, uv + vec2( t.x, -t.y)) * 25.0;
    b += texture(bloom, uv + vec2(-t.x,  0.0)) * 30.0;
    b += texture(bloom, uv                  ) * 36.0;
    b += texture(bloom, uv + vec2( t.x,  0.0)) * 30.0;
    b += texture(bloom, uv + vec2(-t.x,  t.y)) * 25.0;
    b += texture(bloom, uv + vec2( 0.0,  t.y)) * 30.0;
    b += texture(bloom, uv + vec2( t.x,  t.y)) * 25.0;
    b *= (1.0 / 256.0);

    // Same soft edge-fade as threshold so base and bloom share a
    // coverage footprint — base alpha tapers into the pad instead of
    // stepping from 1 to 0. The hard srcMask (same shape as the
    // threshold pass) kills anything outside src's valid [0,1] so
    // bloom pad extending past the src buffer doesn't repeat edge
    // pixels.
    vec2 insideSrc = step(vec2(0.0), uvSrc) * step(uvSrc, vec2(1.0));
    float srcMask = insideSrc.x * insideSrc.y;
    vec4 baseColor = texture(src, clamp(uvSrc, 0.0, 1.0)) * srcMask;
    vec2 outside = max(vec2(0.0), max(-uvContent, uvContent - 1.0));
    float outDist = max(outside.x, outside.y);
    float baseMask = 1.0 - smoothstep(0.0, edgeFade, outDist);
    baseColor.a *= baseMask;

    // Linear composite: decode base, add linear bloom, single pow out.
    vec3 baseLin = pow(baseColor.rgb, vec3(2.2));
    vec3 lin = baseLin + max(b.rgb, vec3(0.0)) * intensity;
    vec3 rgb = pow(max(lin, vec3(0.0)), vec3(1.0 / 2.2));

    // TPDF dither just before 8-bit quantisation. Two IGN samples
    // summed give a triangular PDF in [-1, 1], which decorrelates the
    // quantisation error from the signal (uniform dither doesn't).
    // Independent per channel to avoid tinted bands.
    vec3 n1 = vec3(
        ign(gl_FragCoord.xy),
        ign(gl_FragCoord.xy + 17.0),
        ign(gl_FragCoord.xy + 41.0)
    );
    vec3 n2 = vec3(
        ign(gl_FragCoord.xy + 113.0),
        ign(gl_FragCoord.xy + 131.0),
        ign(gl_FragCoord.xy + 149.0)
    );
    vec3 n = n1 + n2 - 1.0;
    rgb += n * dither / 255.0;

    // Premultiply with the union coverage of base and bloom. At pad
    // edges both feed zero so rgb × a → 0 and the halo dissolves
    // instead of leaving a gamma-boosted floor behind.
    float a = clamp(max(baseColor.a, b.a * intensity), 0.0, 1.0);
    outColor = vec4(rgb * a, a);
}
`,tn={threshold:.7,softness:.1,intensity:1.2,scatter:.7,pad:50,dither:0,edgeFade:.02},gr=.5;class dn{constructor(e={}){Ci.add(this),ee.set(this,null),ae.set(this,[]),De.set(this,[]),Pt.set(this,!1),Kt.set(this,0),Jt.set(this,0),this.params={...tn,...e}}setParams(e){Object.assign(this.params,e)}init(e){Ae(this,ee,e.createRenderTarget({float:!0}),"f")}render(e){if(!M(this,ee,"f"))return;const{threshold:t,softness:r,intensity:s}=this.params,n=Math.min(Math.max(this.params.scatter,0),1),a=Math.max(0,this.params.dither),f=Math.max(1e-6,this.params.edgeFade);(M(this,ee,"f").width!==M(this,Kt,"f")||M(this,ee,"f").height!==M(this,Jt,"f"))&&(M(this,ae,"f").length=0,M(this,De,"f").length=0,Ae(this,Pt,!1,"f"),Ae(this,Kt,M(this,ee,"f").width,"f"),Ae(this,Jt,M(this,ee,"f").height,"f")),M(this,Ci,"m",Ns).call(this,e,M(this,ee,"f").width,M(this,ee,"f").height);const c=M(this,ae,"f").length;if(c===0)return;e.draw({frag:Qo,uniforms:{src:e.src,threshold:t,softness:r,edgeFade:f},target:M(this,ee,"f")}),e.draw({frag:ts,uniforms:{src:M(this,ee,"f"),texelSize:[1/M(this,ee,"f").width,1/M(this,ee,"f").height],karis:1},target:M(this,ae,"f")[0]});for(let g=1;g<c;g++){const x=M(this,ae,"f")[g-1];e.draw({frag:ts,uniforms:{src:x,texelSize:[1/x.width,1/x.height],karis:0},target:M(this,ae,"f")[g]})}const l=M(this,ee,"f").width,u=M(this,ee,"f").height,d=1+n*Math.max(0,c-1),h=g=>Math.min(1,Math.max(0,d-g));for(let g=c-2;g>=0;g--){const x=g===c-2?M(this,ae,"f")[c-1]:M(this,De,"f")[g+1],S=2**(g+2),b=g===c-2?h(c-1):1;e.draw({frag:Zo,uniforms:{srcSmall:x,srcLarge:M(this,ae,"f")[g],texelSize:[gr*S/l,gr*S/u],weightLarge:h(g),weightSmall:b},target:M(this,De,"f")[g]})}const m=c>=2?M(this,De,"f")[0]:M(this,ae,"f")[0],p=s/Math.max(1,d);e.draw({frag:en,uniforms:{src:e.src,bloom:m,texelSize:[gr*2/l,gr*2/u],intensity:p,dither:a,edgeFade:f},target:e.target})}outputRect(e){const{pad:t}=this.params;if(t==="fullscreen")return e.canvasRect;const r=t*e.pixelRatio,[,,s,n]=e.contentRect;return[-r,-r,s+2*r,n+2*r]}dispose(){Ae(this,ee,null,"f"),M(this,ae,"f").length=0,M(this,De,"f").length=0,Ae(this,Pt,!1,"f"),Ae(this,Kt,0,"f"),Ae(this,Jt,0,"f")}}ee=new WeakMap,ae=new WeakMap,De=new WeakMap,Pt=new WeakMap,Kt=new WeakMap,Jt=new WeakMap,Ci=new WeakSet,Ns=function(e,t,r){if(M(this,Pt,"f"))return;let s=Math.max(1,Math.floor(t/2)),n=Math.max(1,Math.floor(r/2));for(let a=0;a<8;a++){M(this,ae,"f").push(e.createRenderTarget({size:[s,n],float:!0}));const f=Math.max(1,Math.floor(s/2)),c=Math.max(1,Math.floor(n/2));if(f===s&&c===n)break;s=f,n=c}for(let a=0;a<M(this,ae,"f").length-1;a++)M(this,De,"f").push(e.createRenderTarget({size:[M(this,ae,"f")[a].width,M(this,ae,"f")[a].height],float:!0}));Ae(this,Pt,!0,"f")};const Fi={pure:{cyan:[0,1,1,1],magenta:[1,0,1,1],yellow:[1,1,0,1],black:[0,0,0,1],red:[1,0,0,1],green:[0,1,0,1],blue:[0,0,1,1]},newsprint:{cyan:[.15,.73,.88,1],magenta:[.88,.12,.55,1],yellow:[.97,.93,.08,1],black:[.1,.1,.1,1]},fogra51:{cyan:[0,.525,.765,1],magenta:[.827,0,.486,1],yellow:[.984,.91,0,1],black:[.145,.145,.145,1]},swop:{cyan:[0,.557,.769,1],magenta:[.827,.02,.478,1],yellow:[.984,.902,.027,1],black:[.169,.169,.169,1]}},rn=`#version 300 es
precision highp float;

in vec2 uvContent;
out vec4 outColor;

uniform sampler2D src;
uniform vec4 srcRectUv;
uniform vec2 srcSizePx;    // src texture size in texels
uniform vec2 elementPx;
uniform float gridSize;
uniform float dotSize;
uniform float smoothing;
uniform float angle;       // global grid rotation in degrees, added to per-channel angles
uniform float blackAmount; // GCR amount: 1.0 = max GCR (k = 1 - max(rgb)), 0.0 = pure CMY (no K)
uniform int ymck;          // 0 = RGB (additive), 1 = CMYK (subtractive)
uniform int trimEdge;      // 1 = skip dots whose extent crosses the image edge
uniform vec4 background;   // SRC-OVER backdrop, RGBA in [0, 1], non-premul
uniform vec4 cInk, mInk, yInk, kInk;  // CMYK inks: .rgb = solid colour, .a = density
uniform vec4 rInk, gInk, bInk;        // RGB inks: .rgb = colour, .a = density

const vec3 RGB_ANGLES = vec3(15.0, 45.0, 75.0);
const vec4 CMYK_ANGLES = vec4(15.0, 75.0, 0.0, 45.0);

const vec2 cellOffsets[9] = vec2[9](
    vec2(0),
    vec2(-1, 0), vec2(1, 0), vec2(0, -1), vec2(0, 1),
    vec2(-1, -1), vec2(1, -1), vec2(-1, 1), vec2(1)
);

// texelFetch bypasses the framework's LINEAR filter. Bilinear at a
// transparent/opaque boundary yields gray, which cmykChannel turns
// into a phantom K dot.
vec4 sampleSrcNearest(vec2 px) {
    vec2 uv = clamp(px / elementPx, 0.0, 1.0);
    vec2 texUv = srcRectUv.xy + uv * srcRectUv.zw;
    return texelFetch(src, ivec2(texUv * srcSizePx), 0);
}

// Lower blackAmount shifts ink from K to CMY (paint model still holds
// for any k <= 1 - max(rgb)), preserving hue where max-GCR collapses to K.
float cmykChannel(vec3 rgb, int i) {
    float k = blackAmount * (1.0 - max(rgb.r, max(rgb.g, rgb.b)));
    if (i == 3) return k;
    return (1.0 - rgb[i] - k) / max(1.0 - k, 1e-6);
}

vec3 inkMix(vec4 cmyk) {
    return mix(vec3(1.0), cInk.rgb, cmyk.x)
         * mix(vec3(1.0), mInk.rgb, cmyk.y)
         * mix(vec3(1.0), yInk.rgb, cmyk.z)
         * mix(vec3(1.0), kInk.rgb, cmyk.w);
}

void main() {
    vec2 fragCoord = uvContent * elementPx;
    // Anchor the grid at the element centre so resizing gridSize scales
    // cells around the centre instead of the bottom-left corner.
    vec2 gridCenter = elementPx * 0.5;
    bool isRgb = ymck == 0;
    int channelCount = isRgb ? 3 : 4;
    float maxDotRadius = gridSize * dotSize * 0.7071068;

    // 5 cells once axis neighbours are in reach, 9 once diagonals are.
    int cellCount = dotSize < 0.7071068 ? 1 : (dotSize < 1.0 ? 5 : 9);

    vec4 amounts = vec4(0.0);

    for (int i = 0; i < 4; ++i) {
        if (i >= channelCount) break;

        float channelAngle = isRgb ? RGB_ANGLES[i] : CMYK_ANGLES[i];
        float rotRad = radians(channelAngle + angle);
        float c = cos(rotRad);
        float s = sin(rotRad);

        // cTrans rotates screen -> grid space; ccTrans is its inverse
        mat2 ccTrans = mat2(c, s, -s, c);
        mat2 cTrans = mat2(c, -s, s, c);

        vec2 gridFragLoc = cTrans * (fragCoord - gridCenter);
        vec2 gridOriginLoc = floor(gridFragLoc / gridSize);

        for (int j = 0; j < 9; ++j) {
            if (j >= cellCount) break;
            vec2 cell = gridOriginLoc + cellOffsets[j];
            vec2 gridDotLoc = cell * gridSize + vec2(gridSize / 2.0);
            vec2 renderDotLoc = ccTrans * gridDotLoc + gridCenter;

            // Skip texture fetch if fragment can't be covered.
            float fragDistanceToDotCenter = distance(fragCoord, renderDotLoc);
            if (fragDistanceToDotCenter > maxDotRadius) continue;

            if (trimEdge == 1 && (
                any(lessThan(renderDotLoc, vec2(maxDotRadius))) ||
                any(greaterThan(renderDotLoc, elementPx - vec2(maxDotRadius)))
            )) continue;

            vec4 dotColor = sampleSrcNearest(renderDotLoc);
            float channelAmount = isRgb
                ? dotColor[i]
                : cmykChannel(dotColor.rgb, i);
            // Scale by source alpha at the dot centre so dots shrink
            // (instead of getting hard-clipped) at the source silhouette.
            // Also kills the CMYK k=1 black artefact for transparent
            // pixels (rgb=0 → k=1 without this).
            float dotRadius = channelAmount * dotColor.a * maxDotRadius;
            if (fragDistanceToDotCenter < dotRadius) {
                amounts[i] += smoothstep(
                    dotRadius,
                    dotRadius - dotRadius * smoothing,
                    fragDistanceToDotCenter
                );
            }
        }
    }

    // fg.rgb = full-strength ink, fg.a = geometric coverage. Splitting
    // these keeps AA edges from double-tinting the background.
    // Per-ink density applies post-clamp + re-clamp for a true density
    // dial (pre-clamp scaling lets neighbour-dot overlap >1 absorb
    // reductions).
    vec4 fg;
    if (isRgb) {
        vec3 rgbDensity = vec3(rInk.a, gInk.a, bInk.a);
        vec3 rgbInks = clamp(
            clamp(amounts.rgb, 0.0, 1.0) * rgbDensity,
            0.0, 1.0
        );
        vec3 weighted = rInk.rgb * rgbInks.r + gInk.rgb * rgbInks.g + bInk.rgb * rgbInks.b;
        // Normalise to max so the colour at AA edges stays full strength.
        float maxComp = max(max(weighted.r, weighted.g), weighted.b);
        vec3 inkColor = maxComp > 0.0 ? weighted / maxComp : vec3(0.0);
        // Multiplicative complement: probability that AT LEAST ONE
        // channel covers this fragment (channels overlap stochastically).
        float dotMask = 1.0
            - (1.0 - rgbInks.r) * (1.0 - rgbInks.g) * (1.0 - rgbInks.b);
        fg = vec4(inkColor, dotMask);
    } else {
        vec4 cmykDensity = vec4(cInk.a, mInk.a, yInk.a, kInk.a);
        vec4 inks = clamp(
            clamp(amounts, 0.0, 1.0) * cmykDensity,
            0.0, 1.0
        );
        float maxInk = max(max(inks.x, inks.y), max(inks.z, inks.w));
        vec4 normInks = maxInk > 0.0 ? inks / maxInk : vec4(0.0);
        vec3 inkColor = inkMix(normInks);
        float inkCoverage = 1.0
            - (1.0 - inks.x) * (1.0 - inks.y) * (1.0 - inks.z) * (1.0 - inks.w);
        fg = vec4(inkColor, inkCoverage);
    }

    // SRC-OVER, premultiplied (framework expects rgb*alpha).
    // background.a=0 disables the backdrop.
    float outA = fg.a + background.a * (1.0 - fg.a);
    vec3 outRgbPremul =
        fg.rgb * fg.a + background.rgb * background.a * (1.0 - fg.a);

    outColor = vec4(outRgbPremul, outA);
}
`,Gs={...Fi.pure,...Fi.newsprint},sn={gridSize:10,dotSize:1,smoothing:.15,angle:0,mode:"rgb",blackAmount:1,trimEdge:!0,background:[0,0,0,0],inkPalette:Gs};class mn{constructor(e={}){this.params={...sn,...e,inkPalette:{...Gs,...e.inkPalette??{}}}}setParams(e){Object.assign(this.params,e)}setInkPreset(e){Object.assign(this.params.inkPalette,Fi[e])}render(e){const[t,r]=e.dims.elementPixel,s=Math.max(1,t),n=Math.max(1,r),a=this.params,f=a.inkPalette;e.draw({frag:rn,uniforms:{src:e.src,srcSizePx:[e.src.width||1,e.src.height||1],elementPx:[s,n],gridSize:Math.max(1,a.gridSize),dotSize:Math.max(0,a.dotSize),smoothing:Math.max(0,Math.min(1,a.smoothing)),angle:a.angle,blackAmount:Math.max(0,Math.min(1,a.blackAmount)),ymck:a.mode==="cmyk"?1:0,trimEdge:a.trimEdge?1:0,background:a.background,cInk:f.cyan,mInk:f.magenta,yInk:f.yellow,kInk:f.black,rInk:f.red,gInk:f.green,bInk:f.blue},target:e.target})}}const rs=64,$s=rs*rs,on=new Float32Array($s);for(let i=0;i<$s;i++)on[i]=i;var B=function(i,e,t,r){if(t==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?i!==e||!r:!e.has(i))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?r:t==="a"?r.call(i):r?r.value:e.get(i)},N=function(i,e,t,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof e=="function"?i!==e||!s:!e.has(i))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(i,t):s?s.value=t:e.set(i,t),t},ir,Ie,Ne,bt,yt,sr,or,nr,ar,fr,Ct,Ft,Ri,js;const qs=`
float key(vec3 c, int mode) {
    if (mode == 0) return dot(c, vec3(0.299, 0.587, 0.114));
    if (mode == 1) return c.r;
    if (mode == 2) return c.g;
    if (mode == 3) return c.b;
    float mx = max(max(c.r, c.g), c.b);
    float mn = min(min(c.r, c.g), c.b);
    float d  = mx - mn;
    if (mode == 5) return mx > 0.0 ? d / mx : 0.0;
    if (d < 1e-5) return 0.0;
    float h;
    if (mx == c.r)      h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);
    else if (mx == c.g) h = (c.b - c.r) / d + 2.0;
    else                h = (c.r - c.g) / d + 4.0;
    return h / 6.0;
}
`,Ys=`
ivec2 toXY(int a, int b, int axis) { return axis == 0 ? ivec2(a, b) : ivec2(b, a); }

// Map a box point (centred coords) back into source pixel space — the same
// box -> source rotation rotate-in uses.
vec2 boxToSrc(vec2 boxPx, vec2 imgSize, vec2 rot) {
    vec2 dSrc = vec2(rot.x * boxPx.x + rot.y * boxPx.y, -rot.y * boxPx.x + rot.x * boxPx.y);
    return dSrc + imgSize * 0.5;
}

// Rotated path: does the low-res cell (a along axis, b across) overlap the
// source rect? Run membership is LENIENT — the bound is grown by one cell so a
// boundary cell straddling the source edge still counts as inside. That keeps
// every full-res inside pixel backed by a sorted cell; the crisp edge is
// reimposed per output pixel in the gather (see boxToSrc clip). Without the
// slack, boundary cells fall out of the run at coarse sortRes and the gather
// shows the original image in a staircase along the edge.
bool insideSrc(int a, int b, int axis, vec2 lowSize, vec2 boxSize, vec2 imgSize, vec2 rot) {
    vec2 boxPx = (vec2(toXY(a, b, axis)) + 0.5) / lowSize * boxSize - boxSize * 0.5;
    vec2 sp = boxToSrc(boxPx, imgSize, rot);
    float m = axis == 0 ? boxSize.x / lowSize.x : boxSize.y / lowSize.y;
    return sp.x >= -m && sp.x <= imgSize.x + m && sp.y >= -m && sp.y <= imgSize.y + m;
}

// A cell belongs to a sort run when it is inside the source AND its key falls
// in the [lo, hi] band. Both ends are inclusive so the defaults lo == 0 /
// hi == 1 keep every source pixel instead of dropping pure-black or pure-white
// ones. In the rotated path the source bound comes from \`insideSrc\`
// (coordinate), decoupled from the band, so the run never extends into padding.
bool runActive(sampler2D s, int a, int b, int axis, int keyMode, float lo, float hi, int masked, vec2 lowSize, vec2 boxSize, vec2 imgSize, vec2 rot) {
    if (masked == 1 && !insideSrc(a, b, axis, lowSize, boxSize, imgSize, rot)) return false;
    float k = key(texelFetch(s, toXY(a, b, axis), 0).rgb, keyMode);
    return k >= lo && k <= hi;
}

void scanSegment(sampler2D s, int a, int b, int L, int keyMode, float lo, float hi, int axis, int masked, vec2 lowSize, vec2 boxSize, vec2 imgSize, vec2 rot, out int segStart, out int segEnd) {
    segStart = a;
    for (int i = 0; i < 8192; i++) {
        if (segStart <= 0) break;
        if (i >= L) break;
        if (!runActive(s, segStart - 1, b, axis, keyMode, lo, hi, masked, lowSize, boxSize, imgSize, rot)) break;
        segStart--;
    }
    segEnd = a + 1;
    for (int i = 0; i < 8192; i++) {
        if (segEnd >= L) break;
        if (i >= L) break;
        if (!runActive(s, segEnd, b, axis, keyMode, lo, hi, masked, lowSize, boxSize, imgSize, rot)) break;
        segEnd++;
    }
}
`,nn=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 outColor;
uniform sampler2D src;
uniform vec2 srcSize;
uniform float threshold;
uniform float thresholdHigh;
uniform int keyMode;
uniform int direction;
uniform int axis;
uniform int masked;
uniform vec2 boxSize;
uniform vec2 imgSize;
uniform vec2 rot;
${qs}
${Ys}
void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    int a = axis == 0 ? p.x : p.y;
    int b = axis == 0 ? p.y : p.x;
    int L = int(axis == 0 ? srcSize.x : srcSize.y);
    float myKey = key(texelFetch(src, p, 0).rgb, keyMode);
    if (!runActive(src, a, b, axis, keyMode, threshold, thresholdHigh, masked, srcSize, boxSize, imgSize, rot)) {
        outColor = vec4(0.0, 0.0, 0.0, 1.0);
        return;
    }
    int segStart, segEnd;
    scanSegment(src, a, b, L, keyMode, threshold, thresholdHigh, axis, masked, srcSize, boxSize, imgSize, rot, segStart, segEnd);
    int rank = 0;
    for (int i = segStart; i < segEnd; i++) {
        if (i == a) continue;
        float k = key(texelFetch(src, toXY(i, b, axis), 0).rgb, keyMode);
        if (direction == 0) {
            if (k < myKey || (k == myKey && i < a)) rank++;
        } else {
            if (k > myKey || (k == myKey && i < a)) rank++;
        }
    }
    outColor = vec4(float(rank), float(segEnd - segStart), 0.0, 1.0);
}
`,an=`#version 300 es
precision highp float;
in vec2 uvSrc;
out vec4 outColor;
uniform sampler2D src;
uniform sampler2D srcHi;
uniform sampler2D rankTex;
uniform vec2 lowSize;
uniform float threshold;
uniform float thresholdHigh;
uniform int keyMode;
uniform int axis;
uniform int masked;
uniform vec2 boxSize;
uniform vec2 imgSize;
uniform vec2 rot;
${qs}
${Ys}
void main() {
    // Crisp source edge at full output resolution. The lenient low-res run
    // membership lets sorted content spill up to a cell into the padding;
    // clip it back to the exact rotated rect here so the boundary is sharp
    // and never reveals the padding, independent of sortRes.
    if (masked == 1) {
        vec2 sp = boxToSrc(uvSrc * boxSize - boxSize * 0.5, imgSize, rot);
        if (sp.x < 0.0 || sp.x > imgSize.x || sp.y < 0.0 || sp.y > imgSize.y) {
            outColor = vec4(0.0);
            return;
        }
    }
    int lowA = axis == 0 ? int(uvSrc.x * lowSize.x) : int(uvSrc.y * lowSize.y);
    int b    = axis == 0 ? int(uvSrc.y * lowSize.y) : int(uvSrc.x * lowSize.x);
    int L    = int(axis == 0 ? lowSize.x : lowSize.y);
    ivec2 lowP = toXY(lowA, b, axis);
    float myKey = key(texelFetch(src, lowP, 0).rgb, keyMode);
    if (!runActive(src, lowA, b, axis, keyMode, threshold, thresholdHigh, masked, lowSize, boxSize, imgSize, rot)) {
        // padding / out-of-band pixels skip the low-res buffer entirely.
        vec4 c = texture(srcHi, uvSrc);
        outColor = vec4(c.rgb * c.a, c.a);
        return;
    }
    int segStart, segEnd;
    scanSegment(src, lowA, b, L, keyMode, threshold, thresholdHigh, axis, masked, lowSize, boxSize, imgSize, rot, segStart, segEnd);
    int targetRank = lowA - segStart;
    for (int i = segStart; i < segEnd; i++) {
        int r = int(texelFetch(rankTex, toXY(i, b, axis), 0).r + 0.5);
        if (r == targetRank) {
            // unmoved pixels keep the hi-res source; moved pixels take the low-res sorted color
            if (i == lowA) {
                vec4 c = texture(srcHi, uvSrc);
                outColor = vec4(c.rgb * c.a, c.a);
            } else {
                vec4 c = texelFetch(src, toXY(i, b, axis), 0);
                outColor = vec4(c.rgb * c.a, c.a);
            }
            return;
        }
    }
    vec4 c = texture(srcHi, uvSrc);
    outColor = vec4(c.rgb * c.a, c.a);
}
`,fn=`#version 300 es
precision highp float;
in vec2 uvSrc;
out vec4 outColor;
uniform sampler2D src;
void main() {
    vec4 c = texture(src, uvSrc);
    outColor = vec4(c.rgb * c.a, c.a);
}
`,cn=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 outColor;
uniform sampler2D src;
uniform vec4 srcRectUv;
uniform vec2 srcSize;
uniform vec2 boxSize;
uniform vec2 rot;
void main() {
    vec2 dBox = uv * boxSize - boxSize * 0.5;
    vec2 dSrc = vec2(
        rot.x * dBox.x + rot.y * dBox.y,
        -rot.y * dBox.x + rot.x * dBox.y
    );
    vec2 uvS = clamp((dSrc + srcSize * 0.5) / srcSize, 0.0, 1.0);
    outColor = texture(src, srcRectUv.xy + uvS * srcRectUv.zw);
}
`,ln=`#version 300 es
precision highp float;
in vec2 uvContent;
out vec4 outColor;
uniform sampler2D src;
uniform vec2 srcSize;
uniform vec2 boxSize;
uniform vec2 rot;
void main() {
    vec2 dSrc = uvContent * srcSize - srcSize * 0.5;
    vec2 dBox = vec2(
        rot.x * dSrc.x - rot.y * dSrc.y,
        rot.y * dSrc.x + rot.x * dSrc.y
    );
    vec2 uvB = (dBox + boxSize * 0.5) / boxSize;
    outColor = texture(src, uvB);
}
`,Ks={right:{axis:0,direction:0},left:{axis:0,direction:1},down:{axis:1,direction:1},up:{axis:1,direction:0}},hn={luminance:0,r:1,g:2,b:3,hue:4,saturation:5},un={range:[0,1],sortRes:128,key:"luminance",direction:"up",angle:0,bypass:!1};class pn{constructor(e={}){ir.add(this),Ie.set(this,null),Ne.set(this,null),bt.set(this,null),yt.set(this,null),sr.set(this,0),or.set(this,0),nr.set(this,0),ar.set(this,0),fr.set(this,0),Ct.set(this,0),Ft.set(this,0),this.params={...un,...e},this.params.range=[...this.params.range]}setParams(e){Object.assign(this.params,e),e.range&&(this.params.range=[...e.range])}render(e){if(B(this,ir,"m",js).call(this,e),this.params.bypass||!B(this,Ie,"f")||!B(this,Ne,"f")){e.draw({frag:fn,uniforms:{src:e.src},target:e.target});return}const{axis:t,direction:r}=Ks[this.params.direction],s=[B(this,Ct,"f"),B(this,Ft,"f")],[n,a]=this.params.range,f=hn[this.params.key],[c,l]=e.dims.elementPixel,u=B(this,bt,"f"),d=B(this,yt,"f"),h=this.params.angle!==0&&u!==null&&d!==null;let m=e.src,p=e.src,g=e.target,x=[1,0],S=[c,l];if(h){const y=-this.params.angle*Math.PI/180;x=[Math.cos(y),Math.sin(y)],S=[B(this,ar,"f"),B(this,fr,"f")],e.draw({frag:cn,uniforms:{src:e.src,srcSize:[c,l],boxSize:S,rot:x},target:u}),m=u,p=u,g=d}e.blit(m,B(this,Ie,"f"));const b=h?1:0,_=[c,l];e.draw({frag:nn,uniforms:{src:B(this,Ie,"f"),srcSize:s,threshold:n,thresholdHigh:a,keyMode:f,direction:r,axis:t,masked:b,boxSize:S,imgSize:_,rot:x},target:B(this,Ne,"f")}),e.draw({frag:an,uniforms:{src:B(this,Ie,"f"),srcHi:p,rankTex:B(this,Ne,"f"),lowSize:s,threshold:n,thresholdHigh:a,keyMode:f,axis:t,masked:b,boxSize:S,imgSize:_,rot:x},target:g}),h&&e.draw({frag:ln,uniforms:{src:d,srcSize:[c,l],boxSize:S,rot:x},target:e.target})}dispose(){B(this,ir,"m",Ri).call(this),N(this,sr,0,"f"),N(this,or,0,"f"),N(this,nr,0,"f"),N(this,ar,0,"f"),N(this,fr,0,"f"),N(this,Ct,0,"f"),N(this,Ft,0,"f")}}Ie=new WeakMap,Ne=new WeakMap,bt=new WeakMap,yt=new WeakMap,sr=new WeakMap,or=new WeakMap,nr=new WeakMap,ar=new WeakMap,fr=new WeakMap,Ct=new WeakMap,Ft=new WeakMap,ir=new WeakSet,Ri=function(){B(this,Ie,"f")?.dispose(),B(this,Ne,"f")?.dispose(),B(this,bt,"f")?.dispose(),B(this,yt,"f")?.dispose(),N(this,Ie,null,"f"),N(this,Ne,null,"f"),N(this,bt,null,"f"),N(this,yt,null,"f")},js=function(e){const[t,r]=e.dims.elementPixel,{axis:s}=Ks[this.params.direction],{angle:n}=this.params,a=this.params.sortRes;let f=t,c=r;if(n!==0){const h=n*Math.PI/180,m=Math.abs(Math.cos(h)),p=Math.abs(Math.sin(h));f=Math.ceil(t*m+r*p),c=Math.ceil(t*p+r*m)}const l=s===0?Math.max(1,Math.round(a*f/t)):Math.max(1,Math.round(a*c/r)),u=s===0?l:f,d=s===0?c:l;B(this,sr,"f")===t&&B(this,or,"f")===r&&B(this,nr,"f")===n&&B(this,Ct,"f")===u&&B(this,Ft,"f")===d||(B(this,ir,"m",Ri).call(this),N(this,sr,t,"f"),N(this,or,r,"f"),N(this,nr,n,"f"),N(this,ar,f,"f"),N(this,fr,c,"f"),N(this,Ct,u,"f"),N(this,Ft,d,"f"),N(this,Ie,e.createRenderTarget({size:[u,d],filter:"nearest"}),"f"),N(this,Ne,e.createRenderTarget({size:[u,d],filter:"nearest",float:!0}),"f"),n!==0&&(N(this,bt,e.createRenderTarget({size:[f,c]}),"f"),N(this,yt,e.createRenderTarget({size:[f,c]}),"f")))};export{dn as B,mn as H,pn as P,Hs as V};
