import * as THREE_NS from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { gsap } from 'gsap';

// r128 rendered without color management; keep that look until an explicit sRGB re-tune.
THREE_NS.ColorManagement.enabled = false;

// Module namespaces are frozen; Playwright probes replace THREE.* constructors, so
// main.js reads this plain-object global instead of importing 'three' directly.
globalThis.THREE = { ...THREE_NS, OrbitControls };
globalThis.gsap = gsap;
