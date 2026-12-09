import * as THREE from 'three';

/**
 * Multi-purpose 2.5D Z-up particle system for dust motes, soap bubbles,
 * scraped foam curls, hairdryer warm mist, cream sheen, and mirror-shine sparkles.
 */
export class WorkshopParticles {
  constructor(scene, maxCount = 320) {
    this.maxCount = maxCount;
    this.positions = new Float32Array(maxCount * 3);
    this.colors = new Float32Array(maxCount * 3);
    this.sizes = new Float32Array(maxCount);
    this.velocities = new Float32Array(maxCount * 3);
    this.life = new Float32Array(maxCount);
    this.maxLife = new Float32Array(maxCount);
    this.baseSizes = new Float32Array(maxCount);
    this.gravity = new Float32Array(maxCount);
    this.creamColor = [0.76, 0.40, 0.15];
    this.cursor = 0;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      },
      vertexShader: `
        attribute float aSize;
        varying vec3 vColor;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = aSize * uPixelRatio * (180.0 / max(-mvPosition.z, 0.5));
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float r = length(c);
          if (r > 0.5) discard;
          float soft = smoothstep(0.5, 0.08, r);
          float spec = smoothstep(0.24, 0.0, length(c - vec2(-0.12, 0.12)));
          vec3 col = vColor + vec3(0.35) * spec;
          gl_FragColor = vec4(col, soft * 0.85);
        }
      `,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.NormalBlending
    });

    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
  }

  setCreamColor(rgbArr) {
    if (Array.isArray(rgbArr) && rgbArr.length === 3) {
      this.creamColor = rgbArr;
    }
  }

  emit(toolType, worldPos, moveDir, count = 3) {
    const tmpColor = new THREE.Color();
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.maxCount;

      const jitter = toolType === 'hairdryer' ? 0.18 : 0.09;
      this.positions[i * 3] = worldPos.x + (Math.random() - 0.5) * jitter;
      this.positions[i * 3 + 1] = worldPos.y + (Math.random() - 0.5) * jitter;
      this.positions[i * 3 + 2] = worldPos.z + 0.04 + Math.random() * 0.04;

      const spreadX = (Math.random() - 0.5) * 0.65;
      const spreadY = (Math.random() - 0.5) * 0.65;

      if (toolType === 'dryBrush') {
        tmpColor.setRGB(0.76, 0.64, 0.50);
        this.velocities[i * 3] = moveDir.x * 0.65 + spreadX;
        this.velocities[i * 3 + 1] = moveDir.y * 0.65 + spreadY;
        this.velocities[i * 3 + 2] = 0.28 + Math.random() * 0.35;
        this.maxLife[i] = 0.45 + Math.random() * 0.35;
        this.baseSizes[i] = 0.055 + Math.random() * 0.06;
        this.gravity[i] = -0.15;
      } else if (toolType === 'foamBrush') {
        tmpColor.setRGB(0.96, 0.98, 1.0);
        this.velocities[i * 3] = moveDir.x * 0.35 + spreadX * 0.65;
        this.velocities[i * 3 + 1] = moveDir.y * 0.35 + spreadY * 0.65;
        this.velocities[i * 3 + 2] = 0.18 + Math.random() * 0.25;
        this.maxLife[i] = 0.48 + Math.random() * 0.42;
        this.baseSizes[i] = 0.065 + Math.random() * 0.085;
        this.gravity[i] = -0.05;
      } else if (toolType === 'scraper') {
        tmpColor.setRGB(0.94, 0.92, 0.88);
        this.velocities[i * 3] = moveDir.x * 1.15 + spreadX * 0.7;
        this.velocities[i * 3 + 1] = moveDir.y * 1.15 + spreadY * 0.7;
        this.velocities[i * 3 + 2] = 0.42 + Math.random() * 0.45;
        this.maxLife[i] = 0.42 + Math.random() * 0.28;
        this.baseSizes[i] = 0.07 + Math.random() * 0.07;
        this.gravity[i] = -1.6;
      } else if (toolType === 'hairdryer') {
        tmpColor.setRGB(1.0, 0.89, 0.75);
        this.velocities[i * 3] = (Math.random() - 0.5) * 1.1;
        this.velocities[i * 3 + 1] = (Math.random() - 0.5) * 1.1;
        this.velocities[i * 3 + 2] = 0.55 + Math.random() * 0.45;
        this.maxLife[i] = 0.35 + Math.random() * 0.25;
        this.baseSizes[i] = 0.09 + Math.random() * 0.09;
        this.gravity[i] = 0.2;
      } else if (toolType === 'creamDauber') {
        tmpColor.setRGB(this.creamColor[0], this.creamColor[1], this.creamColor[2]);
        this.velocities[i * 3] = moveDir.x * 0.3 + spreadX * 0.35;
        this.velocities[i * 3 + 1] = moveDir.y * 0.3 + spreadY * 0.35;
        this.velocities[i * 3 + 2] = 0.12 + Math.random() * 0.18;
        this.maxLife[i] = 0.36 + Math.random() * 0.22;
        this.baseSizes[i] = 0.05 + Math.random() * 0.045;
        this.gravity[i] = -0.3;
      } else {
        tmpColor.setRGB(1.0, 0.90, 0.64);
        this.velocities[i * 3] = moveDir.x * 0.4 + spreadX * 0.6;
        this.velocities[i * 3 + 1] = moveDir.y * 0.4 + spreadY * 0.6;
        this.velocities[i * 3 + 2] = 0.35 + Math.random() * 0.4;
        this.maxLife[i] = 0.45 + Math.random() * 0.35;
        this.baseSizes[i] = 0.075 + Math.random() * 0.075;
        this.gravity[i] = 0.05;
      }

      this.colors[i * 3] = tmpColor.r;
      this.colors[i * 3 + 1] = tmpColor.g;
      this.colors[i * 3 + 2] = tmpColor.b;
      this.life[i] = this.maxLife[i];
      this.sizes[i] = this.baseSizes[i];
    }
  }

  emitCelebration(centerPos) {
    const tmpColor = new THREE.Color();
    for (let n = 0; n < 48; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.maxCount;
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.random() * 0.45;
      this.positions[i * 3] = centerPos.x + Math.cos(ang) * rad;
      this.positions[i * 3 + 1] = centerPos.y + Math.sin(ang) * rad * 1.8;
      this.positions[i * 3 + 2] = centerPos.z + 0.15 + Math.random() * 0.25;

      this.velocities[i * 3] = Math.cos(ang) * (0.4 + Math.random() * 0.7);
      this.velocities[i * 3 + 1] = Math.sin(ang) * (0.4 + Math.random() * 0.7);
      this.velocities[i * 3 + 2] = 0.55 + Math.random() * 0.75;

      tmpColor.setHSL(0.1 + Math.random() * 0.05, 0.9, 0.68 + Math.random() * 0.2);
      this.colors[i * 3] = tmpColor.r;
      this.colors[i * 3 + 1] = tmpColor.g;
      this.colors[i * 3 + 2] = tmpColor.b;

      this.maxLife[i] = 0.8 + Math.random() * 0.55;
      this.life[i] = this.maxLife[i];
      this.baseSizes[i] = 0.08 + Math.random() * 0.09;
      this.sizes[i] = this.baseSizes[i];
      this.gravity[i] = -0.35;
    }
  }

  update(dt) {
    let dirty = false;
    for (let i = 0; i < this.maxCount; i++) {
      if (this.life[i] <= 0) continue;
      dirty = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.life[i] = 0;
        this.sizes[i] = 0;
        continue;
      }
      const t = this.life[i] / this.maxLife[i];
      this.velocities[i * 3 + 2] += this.gravity[i] * dt;
      this.positions[i * 3] += this.velocities[i * 3] * dt;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
      this.sizes[i] = this.baseSizes[i] * Math.sin(t * Math.PI);
    }

    if (dirty) {
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.color.needsUpdate = true;
      this.points.geometry.attributes.aSize.needsUpdate = true;
    }
  }
}
