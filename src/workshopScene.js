import * as THREE from 'three';

/**
 * Warm cozy artisanal cobbler workbench environment (Z-Up 2.5D Mobile Portrait POV):
 * - Studio softbox PMREM environment reflection
 * - Walnut wood workbench & stitched leather mat in center
 * - Left tabletop: Physical 3D wooden tool tray holding all 6 interactive 3D tools (lift off bench when picked!)
 * - Right tabletop: Interactive 3D Ceramic Foam Bowl & Open Cognac Polish Jar
 */
export function createStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x211711);

  const addPanel = (w, h, color, intensity, pos, rot) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide
      })
    );
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    envScene.add(mesh);
  };

  addPanel(5.5, 9.0, 0xfff3de, 3.6, [-4.0, 3.2, 6.5], [0.4, 0.55, 0]);
  addPanel(3.2, 7.5, 0xffe4be, 2.8, [4.8, -1.2, 5.8], [-0.25, -0.65, 0]);
  addPanel(6.0, 6.0, 0xfff8ee, 1.8, [0, 0.5, 9.0], [0, 0, 0]);
  addPanel(10.0, 10.0, 0x6b3a1e, 1.2, [0, -6.5, 1.0], [Math.PI / 2, 0, 0]);
  addPanel(4.0, 8.0, 0xb8d4f0, 1.1, [-6.5, -3.0, 2.5], [0, Math.PI / 2.2, 0]);

  const rt = pmrem.fromScene(envScene, 0.025);
  pmrem.dispose();
  return rt.texture;
}

function createWoodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#332116';
  ctx.fillRect(0, 0, 512, 512);

  const plankCount = 4;
  const plankW = 512 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const x0 = p * plankW;
    const toneShift = p % 2 === 0 ? 6 : -5;
    ctx.fillStyle = `rgb(${54 + toneShift}, ${35 + toneShift * 0.6}, ${23 + toneShift * 0.4})`;
    ctx.fillRect(x0, 0, plankW, 512);

    for (let i = 0; i < 160; i++) {
      const gx = x0 + Math.random() * plankW;
      const alpha = 0.04 + Math.random() * 0.08;
      ctx.strokeStyle = Math.random() > 0.5 ? `rgba(18, 9, 4, ${alpha})` : `rgba(120, 78, 46, ${alpha * 0.8})`;
      ctx.lineWidth = 0.7 + Math.random() * 1.8;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      const bend = (Math.random() - 0.5) * 14;
      ctx.bezierCurveTo(gx + bend, 170, gx - bend, 340, gx, 512);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(10, 5, 2, 0.55)';
    ctx.fillRect(x0, 0, 2, 512);
  }

  const grad = ctx.createRadialGradient(256, 256, 60, 256, 256, 360);
  grad.addColorStop(0, 'rgba(255, 210, 155, 0.09)');
  grad.addColorStop(1, 'rgba(8, 4, 2, 0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 2.2);
  return tex;
}

function createCreamSurfaceTexture(gradColors = ['#964718', '#682b0c', '#3d1605'], swirl = 'rgba(225, 138, 72, 0.30)') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(115, 110, 18, 128, 128, 124);
  grad.addColorStop(0, gradColors[0]);
  grad.addColorStop(0.55, gradColors[1]);
  grad.addColorStop(1, gradColors[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = swirl;
  ctx.lineWidth = 7;
  for (let r = 28; r <= 96; r += 22) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0.2, Math.PI * 1.45);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLidLabelTexture(bgColor = '#1e4f8a', topText = 'COGNAC', bottomText = 'CREAM') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#f5d489';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#fff3d6';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(topText, 128, 116);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(bottomText, 128, 152);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSlotNumberTexture(numStr) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d1c12';
  ctx.beginPath();
  ctx.arc(32, 32, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d9a74e';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#f5d896';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numStr, 32, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Build the 6 physical resting 3D tool miniatures laid neatly on the left wooden bench!
 */
function buildBenchToolModel(index) {
  const g = new THREE.Group();
  const wood = (c, r = 0.36) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0.05 });

  if (index === 0) {
    // 1. Horsehair Brush lying neatly on the bench
    const bristles = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.068, 0.23, 8, 14),
      new THREE.MeshStandardMaterial({ color: 0x221a14, roughness: 0.94 })
    );
    bristles.rotation.z = Math.PI / 2;
    bristles.scale.set(1, 1, 0.72);
    bristles.position.set(0, 0, 0.045);
    g.add(bristles);

    const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.25, 10, 16), wood(0x8e5227, 0.34));
    handle.rotation.z = Math.PI / 2;
    handle.scale.set(1, 1, 0.55);
    handle.position.set(0, 0, 0.098);
    handle.castShadow = true;
    g.add(handle);

    const plate = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.022, 0.11, 6, 10),
      new THREE.MeshStandardMaterial({ color: 0xe3b45a, roughness: 0.22, metalness: 0.88 })
    );
    plate.rotation.z = Math.PI / 2;
    plate.scale.set(1, 1, 0.35);
    plate.position.set(0, 0, 0.14);
    g.add(plate);
    g.rotation.z = 0.14;
  } else if (index === 1) {
    // 2. Round Foam Dauber Brush lying horizontally pointing right
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.054, 0.22, 14), wood(0xa36938, 0.38));
    neck.rotation.z = Math.PI / 2;
    neck.position.set(-0.06, 0, 0.055);
    neck.castShadow = true;
    g.add(neck);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 10), wood(0xa36938, 0.34));
    knob.position.set(-0.17, 0, 0.055);
    g.add(knob);

    const bristles = new THREE.Mesh(
      new THREE.CylinderGeometry(0.066, 0.062, 0.09, 16),
      new THREE.MeshStandardMaterial({ color: 0xe2d6c3, roughness: 0.85 })
    );
    bristles.rotation.z = Math.PI / 2;
    bristles.position.set(0.095, 0, 0.06);
    bristles.castShadow = true;
    g.add(bristles);

    // Tiny white soap sheen hint on tip
    const foamHint = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xf6fbff, roughness: 0.6 })
    );
    foamHint.scale.set(0.6, 1, 1);
    foamHint.position.set(0.145, 0, 0.06);
    g.add(foamHint);
    g.rotation.z = -0.10;
  } else if (index === 2) {
    // 3. Rambo Bowie Survival Knife lying flat on the wooden bench!
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0.0, -0.036);
    bladeShape.lineTo(0.125, -0.036);
    bladeShape.quadraticCurveTo(0.185, -0.030, 0.225, 0.014);
    bladeShape.quadraticCurveTo(0.180, 0.022, 0.152, 0.040);
    // 5 crisp Rambo sawback spine teeth
    const teethCount = 5;
    const txStart = 0.142;
    const txEnd = 0.024;
    const stepX = (txStart - txEnd) / teethCount;
    for (let i = 0; i < teethCount; i++) {
      const xPeak = txStart - i * stepX;
      const xValley = xPeak - stepX * 0.55;
      bladeShape.lineTo(xPeak, 0.042);
      bladeShape.lineTo(xValley, 0.026);
    }
    bladeShape.lineTo(0.0, 0.035);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.010,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.002,
      bevelSegments: 2
    });
    const blade = new THREE.Mesh(
      bladeGeo,
      new THREE.MeshStandardMaterial({ color: 0xdce3eb, roughness: 0.16, metalness: 0.94 })
    );
    blade.position.set(-0.02, 0, 0.032);
    blade.castShadow = true;
    g.add(blade);

    // Fuller groove accent
    const fuller = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.009, 0.016),
      new THREE.MeshStandardMaterial({ color: 0x3b4148, roughness: 0.45, metalness: 0.85 })
    );
    fuller.position.set(0.048, 0.008, 0.037);
    g.add(fuller);

    // Dark gunmetal crossguard
    const guardMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.32, metalness: 0.88 });
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.105, 0.026), guardMat);
    guard.position.set(-0.028, 0, 0.038);
    guard.castShadow = true;
    g.add(guard);

    // Tactical cord-wrapped black survival handle
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.024, 0.135, 14),
      new THREE.MeshStandardMaterial({ color: 0x1d1c1b, roughness: 0.84, metalness: 0.08 })
    );
    handle.rotation.z = Math.PI / 2;
    handle.position.set(-0.102, 0, 0.038);
    handle.castShadow = true;
    g.add(handle);

    const cordMat = new THREE.MeshStandardMaterial({ color: 0x45413a, roughness: 0.9 });
    for (let r = 0; r < 5; r++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 6, 12), cordMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(-0.056 - r * 0.021, 0, 0.038);
      g.add(ring);
    }

    // Steel pommel cap
    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.022, 14), guardMat);
    pommel.rotation.z = Math.PI / 2;
    pommel.position.set(-0.176, 0, 0.038);
    g.add(pommel);

    g.rotation.z = 0.08;
  } else if (index === 3) {
    // 4. Sleek Silver-and-Black Hairdryer resting on its side
    const silverMat = new THREE.MeshStandardMaterial({ color: 0xd0d8e0, roughness: 0.22, metalness: 0.86 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.46, metalness: 0.2 });

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.22, 16), silverMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(0.01, 0.03, 0.068);
    barrel.castShadow = true;
    g.add(barrel);

    const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.105, 0.065), darkMat);
    nozzle.position.set(0.145, 0.03, 0.068);
    g.add(nozzle);

    const backCap = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.054, 0.045, 16), darkMat);
    backCap.rotation.z = Math.PI / 2;
    backCap.position.set(-0.12, 0.03, 0.068);
    g.add(backCap);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.16, 12), darkMat);
    handle.position.set(-0.04, -0.065, 0.055);
    handle.rotation.z = 0.25;
    handle.castShadow = true;
    g.add(handle);
    g.rotation.z = -0.06;
  } else if (index === 4) {
    // 5. Dark Walnut & Brass-Ferrule Polish Cream Dauber
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.048, 0.21, 14), wood(0x5a2f16, 0.34));
    handle.rotation.z = Math.PI / 2;
    handle.position.set(-0.07, 0, 0.05);
    handle.castShadow = true;
    g.add(handle);

    const ferrule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.056, 0.05, 14),
      new THREE.MeshStandardMaterial({ color: 0xe0b25c, roughness: 0.22, metalness: 0.88 })
    );
    ferrule.rotation.z = Math.PI / 2;
    ferrule.position.set(0.05, 0, 0.055);
    g.add(ferrule);

    const bristles = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.054, 0.075, 14),
      new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.78 })
    );
    bristles.rotation.z = Math.PI / 2;
    bristles.position.set(0.11, 0, 0.055);
    bristles.castShadow = true;
    g.add(bristles);
    g.rotation.z = 0.10;
  } else {
    // 6. Folded Dark Luxury Buffing Cloth Ribbon with Gold Trim
    const foldMat = new THREE.MeshStandardMaterial({ color: 0x201d21, roughness: 0.56, metalness: 0.06 });
    const layer1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.028), foldMat);
    layer1.position.set(0, 0, 0.02);
    layer1.castShadow = true;
    g.add(layer1);

    const layer2 = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.145, 0.024), foldMat);
    layer2.position.set(0.015, 0.008, 0.046);
    layer2.rotation.z = 0.06;
    layer2.castShadow = true;
    g.add(layer2);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(0.272, 0.016, 0.027),
      new THREE.MeshStandardMaterial({ color: 0xe0b25c, roughness: 0.35, metalness: 0.55 })
    );
    trim.position.set(0.015, -0.048, 0.048);
    trim.rotation.z = 0.06;
    g.add(trim);
    g.rotation.z = -0.10;
  }

  return g;
}

/**
 * Interactive 3D Left-Side Wooden Tool Bench holding all 6 physical tools right on the tabletop!
 */
function createPhysicalToolBench(parentGroup, woodTex) {
  const benchGroup = new THREE.Group();
  const baseX = -0.90;
  const startY = 1.15;
  const spacingY = 0.38;

  // Sleek beveled dark-walnut wooden tool organizer strip sitting on the workbench
  const trayBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 2.38, 0.032),
    new THREE.MeshStandardMaterial({
      map: woodTex,
      color: 0x7c5338,
      roughness: 0.52,
      metalness: 0.06
    })
  );
  trayBoard.position.set(baseX, 0.20, -0.02);
  trayBoard.receiveShadow = true;
  trayBoard.castShadow = true;
  benchGroup.add(trayBoard);

  // Thin brass frame inlay around the tool tray
  const trayBorder = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.44, 2.34)),
    new THREE.LineBasicMaterial({ color: 0xc2924c, transparent: true, opacity: 0.45 })
  );
  trayBorder.position.set(baseX, 0.20, -0.002);
  benchGroup.add(trayBorder);

  const slots = [];
  const toolHitTargets = [];

  for (let i = 0; i < 6; i++) {
    const sy = startY - i * spacingY;
    const slotGroup = new THREE.Group();
    slotGroup.position.set(baseX, sy, 0.0);

    // Subtle dark recessed oval resting pad for each tool
    const pad = new THREE.Mesh(
      new THREE.CircleGeometry(0.165, 24),
      new THREE.MeshStandardMaterial({ color: 0x1c120d, roughness: 0.88 })
    );
    pad.scale.set(1.22, 0.92, 1);
    pad.position.z = -0.001;
    slotGroup.add(pad);

    // Active / selected brass glow ring (visible when tool is lifted in hand!)
    const activeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.162, 0.184, 28),
      new THREE.MeshBasicMaterial({
        color: 0xf4c464,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide
      })
    );
    activeRing.scale.set(1.22, 0.92, 1);
    activeRing.position.z = 0.002;
    slotGroup.add(activeRing);

    // Tiny brass numbered medallion (1..6) matching the top circular step icons!
    const badge = new THREE.Mesh(
      new THREE.CircleGeometry(0.052, 20),
      new THREE.MeshBasicMaterial({ map: createSlotNumberTexture(String(i + 1)) })
    );
    badge.position.set(-0.18, 0.115, 0.006);
    slotGroup.add(badge);

    // Physical 3D Tool resting right on this bench slot!
    const toolMesh = buildBenchToolModel(i);
    toolMesh.position.set(0.015, -0.01, 0.004);
    slotGroup.add(toolMesh);

    // Generous invisible 3D tap/click target
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.36, 0.32),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitBox.position.z = 0.12;
    hitBox.userData = { toolIndex: i };
    slotGroup.add(hitBox);
    toolHitTargets.push(hitBox);

    benchGroup.add(slotGroup);
    slots.push({ slotGroup, toolMesh, activeRing, baseY: sy, index: i });
  }

  parentGroup.add(benchGroup);
  return { slots, toolHitTargets };
}

/**
 * Interactive 3D Foam Bowl station placed on the right side beside the shoe.
 */
function createInteractiveFoamBowl() {
  const g = new THREE.Group();

  const bowlOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.18, 0.18, 32),
    new THREE.MeshStandardMaterial({ color: 0xefe9e0, roughness: 0.22, metalness: 0.05 })
  );
  bowlOuter.rotation.x = Math.PI / 2;
  bowlOuter.position.z = 0.09;
  bowlOuter.castShadow = true;
  bowlOuter.receiveShadow = true;
  g.add(bowlOuter);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.228, 0.016, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0xf8f5ef, roughness: 0.18 })
  );
  rim.position.z = 0.175;
  g.add(rim);

  const foamGroup = new THREE.Group();
  const foamMat = new THREE.MeshStandardMaterial({ color: 0xf8fcff, roughness: 0.58, metalness: 0.0 });
  const mainFoam = new THREE.Mesh(new THREE.SphereGeometry(0.20, 22, 16), foamMat);
  mainFoam.scale.set(1, 1, 0.42);
  mainFoam.position.z = 0.165;
  foamGroup.add(mainFoam);

  const puffOffsets = [
    [-0.08, 0.06, 0.19, 0.072],
    [0.08, 0.05, 0.195, 0.066],
    [-0.04, -0.08, 0.19, 0.068],
    [0.07, -0.07, 0.185, 0.064],
    [0.0, 0.01, 0.215, 0.080],
    [-0.12, -0.02, 0.18, 0.054]
  ];
  puffOffsets.forEach(([x, y, z, r]) => {
    const p = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), foamMat);
    p.position.set(x, y, z);
    foamGroup.add(p);
  });
  g.add(foamGroup);

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.26, 0.30, 36),
    new THREE.MeshBasicMaterial({
      color: 0xffd573,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide
    })
  );
  glowRing.position.z = 0.006;
  g.add(glowRing);

  const hitTarget = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.45, 16),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitTarget.rotation.x = Math.PI / 2;
  hitTarget.position.z = 0.15;
  hitTarget.userData = { station: 'foam' };
  g.add(hitTarget);

  return { group: g, inner: foamGroup, glowRing, hitTarget, bounce: 0 };
}

/**
 * Interactive 3D Open Cognac Polish Jar station placed right below the Foam Bowl.
 */
function createInteractiveCreamJar() {
  const g = new THREE.Group();

  const tinBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.235, 0.235, 0.15, 32),
    new THREE.MeshStandardMaterial({ color: 0x1d4b82, roughness: 0.28, metalness: 0.62 })
  );
  tinBody.rotation.x = Math.PI / 2;
  tinBody.position.z = 0.075;
  tinBody.castShadow = true;
  tinBody.receiveShadow = true;
  g.add(tinBody);

  const brassLip = new THREE.Mesh(
    new THREE.TorusGeometry(0.228, 0.015, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0xe0b25c, roughness: 0.22, metalness: 0.88 })
  );
  brassLip.position.z = 0.160;
  g.add(brassLip);

  const creamSurf = new THREE.Mesh(
    new THREE.CircleGeometry(0.218, 32),
    new THREE.MeshPhysicalMaterial({
      map: createCreamSurfaceTexture(),
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14
    })
  );
  creamSurf.position.z = 0.156;
  g.add(creamSurf);

  const openLid = new THREE.Group();
  const lidDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.03, 28),
    new THREE.MeshStandardMaterial({ color: 0x1e4f8a, roughness: 0.3, metalness: 0.55 })
  );
  lidDisc.rotation.x = Math.PI / 2;
  openLid.add(lidDisc);

  const lidTop = new THREE.Mesh(
    new THREE.CircleGeometry(0.175, 28),
    new THREE.MeshStandardMaterial({ map: createLidLabelTexture(), roughness: 0.28, metalness: 0.35 })
  );
  lidTop.position.z = 0.017;
  openLid.add(lidTop);
  openLid.position.set(0.06, -0.25, 0.055);
  openLid.rotation.set(0.32, -0.18, 0.25);
  g.add(openLid);

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.26, 0.30, 36),
    new THREE.MeshBasicMaterial({
      color: 0xffd573,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide
    })
  );
  glowRing.position.z = 0.006;
  g.add(glowRing);

  const hitTarget = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.45, 16),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitTarget.rotation.x = Math.PI / 2;
  hitTarget.position.z = 0.15;
  hitTarget.userData = { station: 'cream' };
  g.add(hitTarget);

  return {
    group: g,
    inner: creamSurf,
    tinBody,
    lidDisc,
    lidTop,
    glowRing,
    hitTarget,
    bounce: 0
  };
}

export function buildWorkshopBackdrop(parentGroup) {
  const woodTex = createWoodTexture();
  const table = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.72,
      metalness: 0.05
    })
  );
  table.position.z = -0.04;
  table.receiveShadow = true;
  parentGroup.add(table);

  // Center leather workbench mat beneath the shoe (leaving clean room left & right!)
  const matMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.22, 2.74),
    new THREE.MeshStandardMaterial({
      color: 0x221a16,
      roughness: 0.88,
      metalness: 0.02
    })
  );
  matMesh.position.set(0.0, 0.18, -0.025);
  matMesh.receiveShadow = true;
  parentGroup.add(matMesh);

  const borderGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(1.14, 2.64));
  const borderLines = new THREE.LineSegments(
    borderGeo,
    new THREE.LineBasicMaterial({ color: 0x9c7240, transparent: true, opacity: 0.45 })
  );
  borderLines.position.set(0.0, 0.18, -0.02);
  parentGroup.add(borderLines);

  // Left tabletop: Physical 3D tools resting on wooden organizer tray
  const { slots, toolHitTargets } = createPhysicalToolBench(parentGroup, woodTex);

  // Right tabletop: Interactive 3D Foam Bowl & Open Cognac Polish Jar
  const foamStation = createInteractiveFoamBowl();
  foamStation.group.position.set(0.90, 0.68, -0.01);
  parentGroup.add(foamStation.group);

  const creamStation = createInteractiveCreamJar();
  creamStation.group.position.set(0.90, -0.24, -0.01);
  parentGroup.add(creamStation.group);

  let animTime = 0;
  function updateStations(dt, needsFoamDip, needsCreamDip, activeToolIndex, isGameComplete, hoveredToolIndex) {
    animTime += dt;
    const pulse = 0.45 + 0.55 * Math.sin(animTime * 5.2);

    // Foam bowl & polish jar dip prompts
    foamStation.glowRing.material.opacity = needsFoamDip ? 0.35 + pulse * 0.55 : 0.0;
    foamStation.glowRing.scale.setScalar(needsFoamDip ? 1.0 + pulse * 0.08 : 1.0);
    creamStation.glowRing.material.opacity = needsCreamDip ? 0.35 + pulse * 0.55 : 0.0;
    creamStation.glowRing.scale.setScalar(needsCreamDip ? 1.0 + pulse * 0.08 : 1.0);

    [foamStation, creamStation].forEach((st) => {
      if (st.bounce > 0.001) {
        st.bounce = Math.max(0, st.bounce - dt * 4.2);
        const s = 1.0 + Math.sin(st.bounce * Math.PI) * 0.14;
        st.group.scale.set(s, s, 1.0 / Math.sqrt(s));
      } else {
        st.group.scale.set(1, 1, 1);
      }
    });

    // Physical 3D bench tools: picked-up tool lifts off the bench (hidden on tray, ring glows warmly!)
    slots.forEach((slot) => {
      const isPicked = !isGameComplete && slot.index === activeToolIndex;
      const isHovered = !isGameComplete && slot.index === hoveredToolIndex;

      slot.toolMesh.visible = !isPicked;
      if (isPicked) {
        slot.activeRing.material.opacity = 0.55 + pulse * 0.3;
      } else if (isHovered) {
        slot.activeRing.material.opacity = 0.45;
      } else {
        slot.activeRing.material.opacity = 0.0;
      }

      // Gentle hover lift on resting 3D tool so player feels tactile feedback before clicking
      const targetZ = isHovered ? 0.045 : 0.004;
      slot.toolMesh.position.z += (targetZ - slot.toolMesh.position.z) * Math.min(1, dt * 16);
    });
  }

  function setCreamTheme(shoeConfig) {
    if (!shoeConfig) return;
    const newCreamTex = createCreamSurfaceTexture(shoeConfig.creamGrad, shoeConfig.creamSwirl);
    if (creamStation.inner.material.map) creamStation.inner.material.map.dispose();
    creamStation.inner.material.map = newCreamTex;
    creamStation.inner.material.needsUpdate = true;

    const newLidTex = createLidLabelTexture(shoeConfig.lidBg, shoeConfig.lidTopText, shoeConfig.lidBottomText);
    if (creamStation.lidTop.material.map) creamStation.lidTop.material.map.dispose();
    creamStation.lidTop.material.map = newLidTex;
    creamStation.lidTop.material.needsUpdate = true;

    creamStation.tinBody.material.color.setHex(shoeConfig.tinBodyColor);
    creamStation.lidDisc.material.color.setHex(shoeConfig.tinBodyColor);
  }

  return {
    foamStation,
    creamStation,
    slots,
    stationHitTargets: [foamStation.hitTarget, creamStation.hitTarget],
    toolHitTargets,
    setCreamTheme,
    updateStations
  };
}
