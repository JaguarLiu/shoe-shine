import * as THREE from 'three';

/**
 * Procedural 3D workshop tools hovering over the 2.5D shoe surface (+Z up toward camera).
 * Foam Brush & Cream Dauber visually reflect their remaining charge (foam puffs / cognac cream dollop
 * shrink and disappear as they deplete, and pop back when dipped!).
 */
export class WorkshopTools3D {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);

    this.foamTipGroup = null;
    this.creamTipMesh = null;

    this.tools = {
      dryBrush: this._buildHorsehairBrush(),
      foamBrush: this._buildFoamDauber(),
      scraper: this._buildMetalScraper(),
      hairdryer: this._buildHairdryer(),
      creamDauber: this._buildCreamDauber(),
      buffCloth: this._buildBuffingCloth()
    };

    Object.values(this.tools).forEach((mesh) => {
      mesh.visible = false;
      this.root.add(mesh);
    });

    this.activeType = 'dryBrush';
    this.tools.dryBrush.visible = true;

    this.targetPos = new THREE.Vector3(0, 0.16, 0.35);
    this.currentPos = new THREE.Vector3(0, 0.16, 0.35);
    this.tiltX = 0;
    this.tiltY = 0;
    this.rollZ = 0;
    this.dipAnim = 0;
    this.time = 0;

    // Start both dippable brushes completely dry!
    this.setCharges(0, 0);
  }

  setTool(toolType) {
    if (!this.tools[toolType]) return;
    Object.entries(this.tools).forEach(([k, obj]) => {
      obj.visible = k === toolType;
    });
    this.activeType = toolType;
  }

  setCreamColor(hexColor) {
    if (this.creamTipMesh && this.creamTipMesh.material) {
      this.creamTipMesh.material.color.setHex(hexColor);
    }
  }

  setCharges(foamCharge, creamCharge) {
    if (this.foamTipGroup) {
      const hasFoam = foamCharge > 0.01;
      this.foamTipGroup.visible = hasFoam;
      if (hasFoam) {
        const s = 0.42 + 0.68 * Math.pow(foamCharge, 0.65);
        this.foamTipGroup.scale.set(s, s, s);
      }
    }
    if (this.creamTipMesh) {
      const hasCream = creamCharge > 0.01;
      this.creamTipMesh.visible = hasCream;
      if (hasCream) {
        const s = 0.40 + 0.72 * Math.pow(creamCharge, 0.65);
        this.creamTipMesh.scale.set(s, s, 0.56 * s);
      }
    }
  }

  triggerDipPulse(stationPos) {
    this.dipAnim = 1.0;
    if (stationPos) {
      this.currentPos.set(stationPos.x, stationPos.y, stationPos.z + 0.12);
      this.targetPos.copy(this.currentPos);
    }
  }

  _woodMat(color = 0x7b4a26, roughness = 0.45) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.05 });
  }

  _buildHorsehairBrush() {
    const g = new THREE.Group();
    const body = new THREE.Group();
    body.rotation.set(-0.26, 0.22, -0.45);

    const bristleMat = new THREE.MeshStandardMaterial({ color: 0x251c16, roughness: 0.94, metalness: 0.0 });
    const bristles = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.29, 8, 16), bristleMat);
    bristles.scale.set(1.0, 1.0, 0.85);
    bristles.position.set(0, 0, 0.065);
    bristles.castShadow = true;
    body.add(bristles);

    const handleMat = this._woodMat(0x8e5227, 0.34);
    const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.33, 10, 18), handleMat);
    handle.scale.set(1.0, 1.0, 0.56);
    handle.position.set(0, 0, 0.155);
    handle.castShadow = true;
    body.add(handle);

    const plate = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.028, 0.14, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xdfae55, roughness: 0.24, metalness: 0.85 })
    );
    plate.scale.set(1.0, 1.0, 0.35);
    plate.position.set(0, 0, 0.205);
    body.add(plate);

    g.add(body);
    return g;
  }

  _buildFoamDauber() {
    const g = new THREE.Group();

    // Dynamic white foam puff cluster on tip (scales to 0 when depleted!)
    const foamTipGroup = new THREE.Group();
    foamTipGroup.position.set(0, 0, 0.042);
    const foamMat = new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.62, metalness: 0.0 });
    const foamCore = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 14), foamMat);
    foamCore.scale.set(1, 1, 0.62);
    foamTipGroup.add(foamCore);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), foamMat);
      puff.position.set(Math.cos(ang) * 0.08, Math.sin(ang) * 0.08, 0.005);
      foamTipGroup.add(puff);
    }
    this.foamTipGroup = foamTipGroup;
    g.add(foamTipGroup);

    const bristles = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.105, 0.11, 20),
      new THREE.MeshStandardMaterial({ color: 0xd9cdb8, roughness: 0.85 })
    );
    bristles.rotation.x = Math.PI / 2;
    bristles.position.set(0, 0, 0.105);
    g.add(bristles);

    const handleGroup = new THREE.Group();
    handleGroup.position.set(0, 0, 0.155);
    handleGroup.rotation.x = -0.38;
    handleGroup.rotation.y = 0.25;

    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.075, 0.38, 16),
      this._woodMat(0x9a6234, 0.42)
    );
    neck.rotation.x = Math.PI / 2;
    neck.position.set(0, 0, 0.18);
    handleGroup.add(neck);

    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.066, 16, 12),
      this._woodMat(0x9a6234, 0.36)
    );
    knob.position.set(0, 0, 0.38);
    handleGroup.add(knob);
    g.add(handleGroup);

    return g;
  }

  _buildMetalScraper() {
    const g = new THREE.Group();
    const knifeGroup = new THREE.Group();
    // Hold the Rambo knife angled cleanly so the belly edge glides across the leather
    knifeGroup.rotation.set(-0.55, 0.18, 0.0);
    knifeGroup.position.set(0.0, 0.0, 0.02);

    // Classic Rambo Bowie clip-point blade with iconic sawback teeth!
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0.0, -0.048);
    bladeShape.lineTo(0.18, -0.048);
    // Sweeping bowie belly curve up to sharp clip-point tip
    bladeShape.quadraticCurveTo(0.265, -0.040, 0.32, 0.018);
    // Concave clip-point top swoop
    bladeShape.quadraticCurveTo(0.255, 0.028, 0.215, 0.052);
    // Iconic Rambo sawback spine teeth (5 sharp teeth)
    const teethCount = 5;
    const txStart = 0.20;
    const txEnd = 0.035;
    const stepX = (txStart - txEnd) / teethCount;
    for (let i = 0; i < teethCount; i++) {
      const xPeak = txStart - i * stepX;
      const xValley = xPeak - stepX * 0.55;
      bladeShape.lineTo(xPeak, 0.054);
      bladeShape.lineTo(xValley, 0.034);
    }
    bladeShape.lineTo(0.0, 0.046);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.0035,
      bevelSize: 0.003,
      bevelSegments: 2
    });
    bladeGeo.translate(0, 0, -0.006);

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xdbe2ea,
      roughness: 0.16,
      metalness: 0.94
    });
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    // Center belly edge near contact origin (0,0,0)
    blade.position.set(-0.14, 0.048, 0.04);
    blade.castShadow = true;
    knifeGroup.add(blade);

    // Subtle dark fuller (blood groove) along mid-blade
    const fuller = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.012, 0.021),
      new THREE.MeshStandardMaterial({ color: 0x3b4148, roughness: 0.45, metalness: 0.85 })
    );
    fuller.position.set(-0.045, 0.062, 0.04);
    knifeGroup.add(fuller);

    // Scraped white foam bead resting right along the cutting belly edge
    const foamEdge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.19, 10),
      new THREE.MeshStandardMaterial({ color: 0xf7f9fb, roughness: 0.72 })
    );
    foamEdge.rotation.z = Math.PI / 2;
    foamEdge.position.set(-0.04, 0.006, 0.048);
    knifeGroup.add(foamEdge);

    // Heavy gunmetal crossguard hilt
    const guardMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.32, metalness: 0.88 });
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.145, 0.036), guardMat);
    guard.position.set(-0.152, 0.048, 0.04);
    guard.castShadow = true;
    knifeGroup.add(guard);

    // Tactical cord-wrapped cylindrical survival handle
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x1d1c1b, roughness: 0.82, metalness: 0.08 });
    const handleCore = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.030, 0.19, 16), handleMat);
    handleCore.rotation.z = Math.PI / 2;
    handleCore.position.set(-0.258, 0.048, 0.04);
    handleCore.castShadow = true;
    knifeGroup.add(handleCore);

    // Cord-wrap tactile grip rings along handle
    const cordMat = new THREE.MeshStandardMaterial({ color: 0x3a3731, roughness: 0.9, metalness: 0.04 });
    for (let r = 0; r < 6; r++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0305, 0.0065, 8, 16), cordMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(-0.188 - r * 0.026, 0.048, 0.04);
      knifeGroup.add(ring);
    }

    // Knurled steel survival pommel end-cap
    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.031, 0.032, 16), guardMat);
    pommel.rotation.z = Math.PI / 2;
    pommel.position.set(-0.365, 0.048, 0.04);
    knifeGroup.add(pommel);

    // Rotate so knife stands ergonomically in hand pointing slightly diagonally
    knifeGroup.position.x = 0.08;
    g.add(knifeGroup);
    return g;
  }

  _buildHairdryer() {
    const g = new THREE.Group();
    const bodyGroup = new THREE.Group();
    bodyGroup.position.set(0.20, -0.15, 0.42);
    bodyGroup.rotation.set(0.35, -0.42, 0.55);

    const silverMat = new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.24, metalness: 0.85 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.48, metalness: 0.2 });

    const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.19, 0.12), darkMat);
    nozzle.position.set(0, 0, -0.19);
    bodyGroup.add(nozzle);

    const glow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.02, 16),
      new THREE.MeshBasicMaterial({ color: 0xff8a3c })
    );
    glow.rotation.x = Math.PI / 2;
    glow.position.set(0, 0, -0.15);
    bodyGroup.add(glow);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.10, 0.32, 20), silverMat);
    barrel.rotation.x = Math.PI / 2;
    bodyGroup.add(barrel);

    const backCap = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.082, 0.07, 20), darkMat);
    backCap.rotation.x = Math.PI / 2;
    backCap.position.set(0, 0, 0.185);
    bodyGroup.add(backCap);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.30, 14), darkMat);
    handle.position.set(0, -0.175, 0.05);
    handle.rotation.x = 0.22;
    bodyGroup.add(handle);

    g.add(bodyGroup);
    return g;
  }

  _buildCreamDauber() {
    const g = new THREE.Group();

    // Dynamic glossy cognac cream dollop on tip (scales to 0 when depleted!)
    const creamTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.102, 16, 12),
      new THREE.MeshPhysicalMaterial({
        color: 0x6b2c0c,
        roughness: 0.16,
        metalness: 0.04,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12
      })
    );
    creamTip.scale.set(1, 1, 0.56);
    creamTip.position.set(0, 0, 0.038);
    this.creamTipMesh = creamTip;
    g.add(creamTip);

    const bristles = new THREE.Mesh(
      new THREE.CylinderGeometry(0.084, 0.094, 0.10, 18),
      new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.78 })
    );
    bristles.rotation.x = Math.PI / 2;
    bristles.position.set(0, 0, 0.092);
    g.add(bristles);

    const handleGroup = new THREE.Group();
    handleGroup.position.set(0, 0, 0.138);
    handleGroup.rotation.x = -0.35;
    handleGroup.rotation.y = 0.22;

    const ferrule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.074, 0.078, 0.062, 16),
      new THREE.MeshStandardMaterial({ color: 0xd9a74e, roughness: 0.25, metalness: 0.85 })
    );
    ferrule.rotation.x = Math.PI / 2;
    ferrule.position.set(0, 0, 0.026);
    handleGroup.add(ferrule);

    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.040, 0.068, 0.39, 16),
      this._woodMat(0x5c3118, 0.35)
    );
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, 0, 0.23);
    handleGroup.add(handle);

    g.add(handleGroup);
    return g;
  }

  _buildBuffingCloth() {
    const g = new THREE.Group();
    const clothCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.42, 0, 0.23),
      new THREE.Vector3(-0.19, 0, 0.055),
      new THREE.Vector3(0.0, 0, 0.022),
      new THREE.Vector3(0.19, 0, 0.055),
      new THREE.Vector3(0.42, 0, 0.23)
    ]);

    const tubeGeo = new THREE.TubeGeometry(clothCurve, 28, 0.058, 8, false);
    tubeGeo.scale(1.0, 2.2, 0.26);

    const ribbon = new THREE.Mesh(
      tubeGeo,
      new THREE.MeshStandardMaterial({ color: 0x1f1c20, roughness: 0.52, metalness: 0.08 })
    );
    ribbon.castShadow = true;
    g.add(ribbon);

    const trimGeo = new THREE.TubeGeometry(clothCurve, 28, 0.013, 6, false);
    trimGeo.scale(1.0, 1.0, 0.5);
    const trim = new THREE.Mesh(
      trimGeo,
      new THREE.MeshStandardMaterial({ color: 0xd9a74e, roughness: 0.4, metalness: 0.45 })
    );
    trim.position.y = 0.115;
    g.add(trim);

    return g;
  }

  update(dt, pointerWorldPos, isPressing, velocityVec, visible) {
    this.time += dt;
    this.root.visible = visible;
    if (!visible) return;

    let dipZ = 0;
    if (this.dipAnim > 0) {
      this.dipAnim = Math.max(0, this.dipAnim - dt * 4.5);
      dipZ = -Math.sin(this.dipAnim * Math.PI) * 0.11;
    }

    const hoverLift = isPressing ? 0.0 : 0.13;
    this.targetPos.set(pointerWorldPos.x, pointerWorldPos.y, pointerWorldPos.z + hoverLift + dipZ);

    const lerpFactor = Math.min(1, dt * 24);
    this.currentPos.lerp(this.targetPos, lerpFactor);
    this.root.position.copy(this.currentPos);

    const vx = THREE.MathUtils.clamp(velocityVec.x, -1, 1);
    const vy = THREE.MathUtils.clamp(velocityVec.y, -1, 1);

    let targetTiltX = vy * 0.28;
    let targetTiltY = -vx * 0.28;
    let targetRoll = 0;

    if (this.activeType === 'scraper' && isPressing && (Math.abs(vx) + Math.abs(vy) > 0.03)) {
      targetRoll = Math.atan2(vy, vx) - Math.PI / 2;
    } else if (this.activeType === 'buffCloth' && isPressing) {
      targetTiltY += Math.sin(this.time * 28) * 0.18;
      this.root.position.x += Math.sin(this.time * 28) * 0.03;
    } else if (this.activeType === 'hairdryer' && isPressing) {
      this.root.position.x += Math.sin(this.time * 55) * 0.005;
      this.root.position.y += Math.cos(this.time * 48) * 0.005;
    }

    this.tiltX += (targetTiltX - this.tiltX) * Math.min(1, dt * 14);
    this.tiltY += (targetTiltY - this.tiltY) * Math.min(1, dt * 14);

    if (this.activeType === 'scraper') {
      let diff = targetRoll - this.rollZ;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.rollZ += diff * Math.min(1, dt * 10);
      this.root.rotation.set(this.tiltX * 0.35, this.tiltY * 0.35, this.rollZ);
    } else {
      this.rollZ *= Math.max(0, 1 - dt * 8);
      this.root.rotation.set(this.tiltX, this.tiltY, this.rollZ);
    }
  }
}
