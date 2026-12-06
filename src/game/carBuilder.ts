import * as THREE from 'three';
import {
  createCarLiveryTexture,
  createPoliceLiveryTexture,
  getContactShadowTexture,
} from './textures';
import type { CarSpec, CarVisuals } from './types';

export interface BuiltCarRig {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[];
  brakeLights: THREE.MeshStandardMaterial;
  nitroFlames: THREE.Mesh[];
  lightBarRed?: THREE.MeshStandardMaterial;
  lightBarBlue?: THREE.MeshStandardMaterial;
}

function makeSideProfileShape(spec: CarSpec): THREE.Shape {
  const halfL = spec.length * 0.5;
  const s = new THREE.Shape();
  const noseH = spec.bodyStyle === 'exotic' ? 0.42 : spec.bodyStyle === 'hatch' ? 0.54 : 0.48;
  const beltH = spec.bodyStyle === 'exotic' ? 0.64 : spec.bodyStyle === 'hatch' ? 0.78 : 0.72;
  const tailH = spec.bodyStyle === 'hatch' ? 0.84 : 0.74;

  s.moveTo(-halfL, 0.24);
  s.lineTo(halfL, 0.24);
  s.lineTo(halfL + 0.04, noseH);
  s.lineTo(halfL * 0.52, beltH);
  s.lineTo(-halfL * 0.78, tailH);
  s.lineTo(-halfL, tailH - 0.06);
  s.closePath();
  return s;
}

export function buildVehicleMesh(
  spec: CarSpec,
  visuals: CarVisuals,
  options?: {
    policeVariant?: 'civic' | 'state' | 'corvette' | 'cross' | 'rhino';
    maxAniso?: number;
  },
): BuiltCarRig {
  const group = new THREE.Group();
  const maxAniso = options?.maxAniso ?? 8;
  const isRhino = options?.policeVariant === 'rhino';
  const bodyScaleW = visuals.bodyKit === 'widebody' ? 1.08 : visuals.bodyKit === 'street' ? 1.03 : 1.0;

  const w = (isRhino ? 2.2 : spec.width) * bodyScaleW;
  const l = isRhino ? 4.9 : spec.length;
  const h = isRhino ? 1.85 : spec.height;

  // Primary Paint / Livery Material (PBR Clearcoat)
  let bodyMat: THREE.MeshPhysicalMaterial;
  if (options?.policeVariant) {
    const tex = createPoliceLiveryTexture(
      options.policeVariant === 'rhino' ? 'state' : options.policeVariant,
      maxAniso,
    );
    bodyMat = new THREE.MeshPhysicalMaterial({
      map: tex,
      roughness: 0.28,
      metalness: 0.4,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
    });
  } else {
    const useLivery = visuals.vinyl !== 'none';
    const tex = useLivery ? createCarLiveryTexture(visuals, maxAniso) : null;
    bodyMat = new THREE.MeshPhysicalMaterial({
      color: useLivery ? 0xffffff : new THREE.Color(visuals.paintColor),
      map: tex,
      roughness: visuals.finish === 'matte' ? 0.62 : visuals.finish === 'metallic' ? 0.22 : 0.16,
      metalness: visuals.finish === 'matte' ? 0.18 : visuals.finish === 'metallic' ? 0.72 : 0.35,
      clearcoat: visuals.finish === 'matte' ? 0.08 : 1.0,
      clearcoatRoughness: visuals.finish === 'matte' ? 0.65 : 0.08,
    });
  }

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x16171a,
    roughness: 0.72,
    metalness: 0.25,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd9dfe8,
    roughness: 0.16,
    metalness: 0.92,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x101720,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: Math.max(0.55, Math.min(0.96, 0.45 + visuals.windowTint * 0.55)),
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffe4a8,
    emissiveIntensity: 1.8,
    roughness: 0.1,
    metalness: 0.1,
  });

  const brakeLights = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xdc2626,
    emissiveIntensity: 0.7,
    roughness: 0.2,
    metalness: 0.1,
  });

  // 1. Primary Sculpted Lower Hull (ExtrudeGeometry side silhouette rotated along +Z forward)
  if (isRhino) {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(w, 0.95, l), bodyMat);
    hull.position.set(0, 0.85, 0);
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Armored bullbar on front (+Z)
    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.55, 0.24), trimMat);
    bullbar.position.set(0, 0.62, l * 0.5 + 0.14);
    group.add(bullbar);
  } else {
    const profile = makeSideProfileShape(spec);
    const extrudeDepth = w * 0.88;
    const hullGeo = new THREE.ExtrudeGeometry(profile, {
      depth: extrudeDepth,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    hullGeo.center();
    // Extrude is in XY with depth Z; rotate Y so length is along Z (+Z = front)
    hullGeo.rotateY(-Math.PI / 2);
    const hullMesh = new THREE.Mesh(hullGeo, bodyMat);
    hullMesh.position.set(0, 0.54, 0);
    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    group.add(hullMesh);

    // Sculpted Hood Power Bulge / Vents
    const hoodLen = l * 0.34;
    const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(w * 0.64, 0.12, hoodLen), bodyMat);
    hoodMesh.position.set(0, 0.78, l * 0.22);
    hoodMesh.rotation.x = 0.08;
    hoodMesh.castShadow = true;
    group.add(hoodMesh);
  }

  // 2. Upper Greenhouse Cabin (Tapered)
  const cabinLen = isRhino ? l * 0.62 : spec.bodyStyle === 'hatch' ? l * 0.54 : l * 0.44;
  const cabinH = isRhino ? 0.68 : h * 0.44;
  const cabinZ = isRhino ? -l * 0.08 : spec.bodyStyle === 'exotic' ? -l * 0.04 : -l * 0.08;

  const cabinGeo = new THREE.CylinderGeometry(
    w * 0.46,
    w * 0.56,
    cabinH,
    4,
    1,
  );
  cabinGeo.rotateY(Math.PI / 4);
  cabinGeo.scale(1.0, 1.0, cabinLen / (w * 0.78));
  const cabin = new THREE.Mesh(cabinGeo, glassMat);
  cabin.position.set(0, isRhino ? 1.62 : 0.74 + cabinH * 0.48, cabinZ);
  cabin.castShadow = true;
  group.add(cabin);

  // Roof cap painted in body color
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.66, 0.07, cabinLen * 0.66),
    bodyMat,
  );
  roofCap.position.set(0, isRhino ? 1.97 : 0.74 + cabinH * 0.94, cabinZ - 0.05);
  group.add(roofCap);

  // Optional Roof Scoop
  if (visuals.roofScoop && !isRhino) {
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.52), trimMat);
    scoop.position.set(0, 0.74 + cabinH + 0.04, cabinZ + 0.05);
    group.add(scoop);
  }

  // 3. Front Splitter, Grille & Side Skirts (Body Kit)
  const splitterW = w * (visuals.bodyKit === 'widebody' ? 1.04 : 0.96);
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(splitterW, 0.12, 0.34), trimMat);
  splitter.position.set(0, 0.24, l * 0.46);
  group.add(splitter);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, 0.22, 0.1), trimMat);
  grille.position.set(0, 0.46, l * 0.5 + 0.02);
  group.add(grille);

  // Side Skirts
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, l * 0.62), trimMat);
    skirt.position.set(side * (w * 0.48), 0.26, 0);
    group.add(skirt);
  }

  // 4. Headlights & Multi-Element Rear Taillights (realistic rear view!)
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xd8d6cc,
    roughness: 0.45,
    metalness: 0.15,
  });
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.14), headlightMat);
    hl.position.set(side * (w * 0.34), 0.54, l * 0.48);
    group.add(hl);

    // Sculpted rear tail lamp cluster
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.17, 0.12), brakeLights);
    tl.position.set(side * (w * 0.31), 0.68, -l * 0.49);
    group.add(tl);

    // Inner amber turn/reverse strip
    const innerLamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.08, 0.13),
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.9,
      }),
    );
    innerLamp.position.set(side * (w * 0.18), 0.68, -l * 0.49);
    group.add(innerLamp);
  }

  // Rear license plate + recessed black fascia panel
  const rearFascia = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.24, 0.08), trimMat);
  rearFascia.position.set(0, 0.52, -l * 0.48);
  group.add(rearFascia);

  const licensePlate = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.06), plateMat);
  licensePlate.position.set(0, 0.48, -l * 0.5);
  group.add(licensePlate);

  // Rear deck intake vents (adds sports/exotic detail seen from chase cam)
  if (!isRhino) {
    for (const side of [-1, 1]) {
      const deckVent = new THREE.Mesh(new THREE.BoxGeometry(w * 0.22, 0.06, l * 0.18), trimMat);
      deckVent.position.set(side * (w * 0.2), 0.76, -l * 0.28);
      group.add(deckVent);
    }
  }

  // 5. Rear Diffuser, Quad Chrome Exhaust Tips & Nitrous Flame Cones
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.2, 0.24), trimMat);
  diffuser.position.set(0, 0.28, -l * 0.47);
  group.add(diffuser);

  const nitroFlames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.94,
  });
  for (const side of [-1, 1]) {
    for (const offset of [-0.08, 0.08]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.28, 10), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(side * (w * 0.26) + offset, 0.27, -l * 0.52);
      group.add(pipe);
    }

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.95, 8), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(side * (w * 0.26), 0.27, -l * 0.52 - 0.52);
    flame.visible = false;
    group.add(flame);
    nitroFlames.push(flame);
  }

  // 6. Spoiler (Customized)
  if (!isRhino && !options?.policeVariant && visuals.spoiler !== 'none') {
    const spoilerY = visuals.spoiler === 'lip' ? 0.88 : visuals.spoiler === 'drag' ? 1.02 : 1.18;
    const wingW = visuals.spoiler === 'lip' ? w * 0.88 : w * 1.04;
    const wingMat = visuals.spoiler === 'lip' ? bodyMat : trimMat;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.06, 0.28), wingMat);
    wing.position.set(0, spoilerY, -l * 0.44);
    wing.rotation.x = 0.1;
    wing.castShadow = true;
    group.add(wing);

    if (visuals.spoiler !== 'lip') {
      for (const side of [-1, 1]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, spoilerY - 0.78, 0.2), trimMat);
        strut.position.set(side * (w * 0.3), 0.78 + (spoilerY - 0.78) * 0.5, -l * 0.43);
        group.add(strut);

        const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.34), wingMat);
        endplate.position.set(side * (wingW * 0.5), spoilerY, -l * 0.44);
        group.add(endplate);
      }
    }
  }

  // 7. Police Lightbar (Red / Blue emissive strobes)
  let lightBarRed: THREE.MeshStandardMaterial | undefined;
  let lightBarBlue: THREE.MeshStandardMaterial | undefined;
  if (options?.policeVariant) {
    const barY = isRhino ? 2.04 : 0.74 + cabinH + 0.06;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.26), trimMat);
    base.position.set(0, barY, cabinZ + 0.08);
    group.add(base);

    lightBarRed = new THREE.MeshStandardMaterial({
      color: 0xff2222,
      emissive: 0xff1e1e,
      emissiveIntensity: 3.0,
      roughness: 0.2,
    });
    lightBarBlue = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });
    const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.22), lightBarRed);
    redPod.position.set(-0.3, barY + 0.08, cabinZ + 0.08);
    group.add(redPod);

    const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.22), lightBarBlue);
    bluePod.position.set(0.3, barY + 0.08, cabinZ + 0.08);
    group.add(bluePod);
  }

  // 8. Articulated Wheels (Rubber tire + metallic alloy rim + brake caliper)
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x18191b,
    roughness: 0.88,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options?.policeVariant ? '#23262d' : visuals.rimColor),
    roughness: 0.22,
    metalness: 0.88,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xd93829,
    roughness: 0.35,
    metalness: 0.5,
  });

  const wheelRadius = isRhino ? 0.44 : 0.36;
  const wheelThick = isRhino ? 0.32 : 0.26;
  const axleFrontZ = l * 0.31;
  const axleRearZ = -l * 0.31;
  const trackHalfX = w * 0.47;

  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Object3D[] = [];

  const wheelPositions = [
    { x: -trackHalfX, z: axleFrontZ, front: true },
    { x: trackHalfX, z: axleFrontZ, front: true },
    { x: -trackHalfX, z: axleRearZ, front: false },
    { x: trackHalfX, z: axleRearZ, front: false },
  ];

  for (const wp of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wp.x, wheelRadius, wp.z);

    const wheelSpinGroup = new THREE.Group();
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelThick, 16),
      tireMat,
    );
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wheelSpinGroup.add(tire);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelRadius * 0.64, wheelRadius * 0.64, wheelThick + 0.02, 12),
      rimMat,
    );
    rim.rotation.z = Math.PI / 2;
    wheelSpinGroup.add(rim);

    // Visual spoke cross so wheel spin is immediately visible
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(wheelThick + 0.03, wheelRadius * 1.15, 0.07),
      chromeMat,
    );
    wheelSpinGroup.add(spoke);

    const caliper = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.16, 0.16),
      caliperMat,
    );
    caliper.position.set(wp.x > 0 ? -0.05 : 0.05, 0.06, -0.08);
    pivot.add(caliper);

    pivot.add(wheelSpinGroup);
    group.add(pivot);
    wheels.push(wheelSpinGroup);
    if (wp.front) frontWheelPivots.push(pivot);
  }

  // 9. Grounded Soft Contact Shadow Plane
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.35, l * 1.25), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.03;
  group.add(contactShadow);

  return {
    group,
    wheels,
    frontWheelPivots,
    brakeLights,
    nitroFlames,
    lightBarRed,
    lightBarBlue,
  };
}

export function buildPoliceHelicopter(): {
  group: THREE.Group;
  mainRotor: THREE.Object3D;
  tailRotor: THREE.Object3D;
  spotlightCone: THREE.Mesh;
} {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1c212b,
    roughness: 0.35,
    metalness: 0.65,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xeceae2,
    roughness: 0.4,
    metalness: 0.3,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.5,
  });

  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, 5.2), bodyMat);
  group.add(fuselage);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.36, 4.8), accentMat);
  stripe.position.y = -0.25;
  group.add(stripe);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 2.0), glassMat);
  canopy.position.set(0, 0.25, 2.1);
  group.add(canopy);

  const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 5.4), bodyMat);
  tailBoom.position.set(0, 0.2, -4.8);
  group.add(tailBoom);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.8, 1.0), accentMat);
  tailFin.position.set(0, 0.6, -7.2);
  group.add(tailFin);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.3, 0);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.08, 0.38), bodyMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 9.5), bodyMat);
  mainRotor.add(blade1, blade2);
  group.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.38, 0.6, -7.2);
  const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.8, 0.22), accentMat);
  tailRotor.add(tBlade);
  group.add(tailRotor);

  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const spotlightCone = new THREE.Mesh(new THREE.ConeGeometry(8.5, 28, 16, 1, true), coneMat);
  spotlightCone.position.set(0, -14.5, 2.5);
  group.add(spotlightCone);

  return { group, mainRotor, tailRotor, spotlightCone };
}
