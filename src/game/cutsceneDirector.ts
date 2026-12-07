import * as THREE from 'three';
import { SoundEngine } from './audio';
import { buildVehicleMesh, disposeCarRig, type BuiltCarRig } from './carBuilder';
import {
  buildCharacterRig,
  disposeCharacterRig,
  updateCharacterRig,
  type CharacterRig,
} from './characterRig';
import { CAR_SPECS, getCarSpec } from './data';
import { getRockportGroundHeight } from './world';

export type Act2CutsceneStage =
  | 'pink_slip_handover'
  | 'police_bust'
  | 'precinct_pickup'
  | 'safehouse_drive_in';

// Reusable scratch vectors (zero per-frame GC allocations)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();

function carLocalToWorld(rig: BuiltCarRig, local: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  const h = rig.group.rotation.y;
  const sinH = Math.sin(h);
  const cosH = Math.cos(h);
  const wx = rig.group.position.x + local.x * cosH + local.z * sinH;
  const wz = rig.group.position.z - local.x * sinH + local.z * cosH;
  const wy = rig.group.position.y + local.y;
  return out.set(wx, wy, wz);
}

function easeOutCubic(t: number): number {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  return 1 - Math.pow(1 - u, 3);
}

function easeInOut(t: number): number {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}

export interface CutsceneEmitHooks {
  emitParticles: (
    x: number,
    y: number,
    z: number,
    count: number,
    color: number,
    speed: number,
    life: number,
  ) => void;
  sound: SoundEngine;
  maxAniso: number;
}

/**
 * Full 3D Character-Driven Cutscene & Interactive Showroom Director.
 * Choreographs physical car doors, skeletal human entry/exit, Act 1 Walk-Up,
 * Act 2 Exit/Theft/Police Arrest/Mia Rescue/Escape, Act 3 Safehouse 3-Car Lineup & Boarding,
 * Act 4 Rival Stance Reveals, and the Rising 3D Garage Shutter Rollout.
 */
export class CutsceneDirector {
  private scene: THREE.Scene;
  private hooks: CutsceneEmitHooks;

  // --- Act 1 Street Meet Walk-Up ---
  private act1Group: THREE.Group | null = null;
  private act1RazorRig: BuiltCarRig | null = null;
  private act1PlayerChar: CharacterRig | null = null;
  private act1RazorChar: CharacterRig | null = null;
  private act1LampLight: THREE.PointLight | null = null;
  private act1Clock = 0;
  private act1DoorOpenFired = false;
  private act1DoorCloseFired = false;
  private act1RevFired = false;

  // --- Act 2 Realistic Grounded Aftermath Cutscene ---
  public act2Stage: Act2CutsceneStage = 'pink_slip_handover';
  public act2Clock = 0;
  private act2AnchorX = 0;
  private act2AnchorY = 0;
  private act2AnchorZ = 0;
  private act2Heading = 0;
  private act2Group: THREE.Group | null = null;
  private act2M3Rig: BuiltCarRig | null = null;
  private act2RazorRig: BuiltCarRig | null = null;
  private act2AllyRig: BuiltCarRig | null = null;
  private act2Cops: BuiltCarRig[] = [];
  private act2PlayerChar: CharacterRig | null = null;
  private act2RazorChar: CharacterRig | null = null;
  private act2CrewChar: CharacterRig | null = null;
  private act2MiaChar: CharacterRig | null = null;
  private act2CopChars: CharacterRig[] = [];
  private act2StrobeLight: THREE.PointLight | null = null;
  private act2PrecinctGroup: THREE.Group | null = null;
  private act2PrecinctLeftDoor: THREE.Group | null = null;
  private act2PrecinctRightDoor: THREE.Group | null = null;
  private act2Flags = {
    a: false,
    b: false,
    c: false,
    d: false,
  };

  // --- Act 3 Safehouse 3-Car Lineup & Physical Boarding ---
  private act3Group: THREE.Group | null = null;
  private act3Cars: BuiltCarRig[] = [];
  private act3SpecIds: string[] = [];
  private act3SelectedIdx = 0;
  private act3PlayerChar: CharacterRig | null = null;
  private act3MiaChar: CharacterRig | null = null;
  private act3Boarding = false;
  private act3BoardingClock = 0;
  private act3BoardingDoorOpened = false;
  private act3BoardingDoorClosed = false;
  private act3BoardingRevFired = false;
  private act3BaseX = 0;
  private act3BaseY = 0;
  private act3BaseZ = 0;
  private act3Heading = 0;
  private act3SpotLight: THREE.PointLight | null = null;

  // --- Act 4 3D Rival Stance Beside Signature Car ---
  private rivalStanceChar: CharacterRig | null = null;
  private rivalStanceClock = 0;

  // --- Rising 3D Garage Shutter Rollout ---
  private shutterGroup: THREE.Group | null = null;
  private shutterDoorMesh: THREE.Mesh | null = null;
  private shutterClock = 0;
  private shutterActive = false;

  // --- Seated Driver Mesh inside Player Car during gameplay/rollout ---
  private seatedDriver: CharacterRig | null = null;

  constructor(scene: THREE.Scene, hooks: CutsceneEmitHooks) {
    this.scene = scene;
    this.hooks = hooks;
  }

  public getStarterCarSpecIds(): string[] {
    return CAR_SPECS.filter((c) => c.unlockRank === 16).map((c) => c.id);
  }

  // =========================================================================
  // SEATED 3D DRIVER ATTACHMENT (keeps driver physically gripping the wheel)
  // =========================================================================
  public syncSeatedDriver(playerRig: BuiltCarRig, visible: boolean, steerRad: number, dt: number, t: number) {
    if (!visible) {
      if (this.seatedDriver) this.seatedDriver.root.visible = false;
      return;
    }
    if (!this.seatedDriver) {
      this.seatedDriver = buildCharacterRig('player');
      this.seatedDriver.root.scale.setScalar(0.84);
    }
    if (this.seatedDriver.root.parent !== playerRig.group) {
      playerRig.group.add(this.seatedDriver.root);
    }
    this.seatedDriver.root.visible = true;
    this.seatedDriver.root.position.copy(playerRig.driverSeatLocal);
    this.seatedDriver.root.rotation.set(0, 0, 0);
    playerRig.steeringWheel.rotation.z = -steerRad * 1.4;
    updateCharacterRig(this.seatedDriver, 'drive_steer', t, dt, { steerRad });
  }

  // =========================================================================
  // ACT 1 — PRE-RACE STREET MEET WALK-UP & DOOR ENTRY
  // =========================================================================
  public startAct1Walkup(playerM3Rig: BuiltCarRig, px: number, py: number, pz: number, heading: number) {
    this.endAct1Walkup();
    const group = new THREE.Group();
    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    // 1. Flickering sodium streetlamp overhead illuminating the night street meet
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a313d, roughness: 0.55, metalness: 0.72 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 7.6, 8), poleMat);
    const lampX = px + rightX * 5.6 + fwdX * 1.8;
    const lampZ = pz + rightZ * 5.6 + fwdZ * 1.8;
    const lampY = getRockportGroundHeight(lampX, lampZ);
    pole.position.set(lampX, lampY + 3.8, lampZ);
    group.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.1), poleMat);
    arm.position.set(lampX - rightX * 1.2, lampY + 7.5, lampZ - rightZ * 1.2);
    arm.rotation.y = heading;
    group.add(arm);

    const sodiumBulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.12, 0.28),
      new THREE.MeshBasicMaterial({ color: 0xffb347 }),
    );
    sodiumBulb.position.set(lampX - rightX * 2.3, lampY + 7.42, lampZ - rightZ * 2.3);
    group.add(sodiumBulb);

    const lampLight = new THREE.PointLight(0xff9f38, 42, 34, 1.4);
    lampLight.position.set(lampX - rightX * 2.3, lampY + 6.9, lampZ - rightZ * 2.3);
    group.add(lampLight);
    this.act1LampLight = lampLight;

    // 2. Razor's dark Mustang GT lined up right beside the BMW M3 GTR (on passenger/right side -X -> -rightX in world)
    const mustangSpec = getCarSpec('mustang_gt');
    const razorRig = buildVehicleMesh(
      mustangSpec,
      { ...mustangSpec.defaultVisuals, paintColor: '#17191e', secondaryColor: '#c81e2b', vinyl: 'flames' },
      { maxAniso: this.hooks.maxAniso },
    );
    // Notice in car coords +X is left (driver side). World right vector is (+cosH, -sinH), wait:
    // Let's align Razor beside player's right/left so player walks up on the open driver side (+X)!
    // Player's driver door is on local +X -> world (+cosH, -sinH). So park Razor on local -X -> world (-cosH, +sinH)!
    const rx = px - rightX * 3.45 + fwdX * 0.45;
    const rz = pz - rightZ * 3.45 + fwdZ * 0.45;
    razorRig.group.position.set(rx, getRockportGroundHeight(rx, rz), rz);
    razorRig.group.rotation.y = heading;
    group.add(razorRig.group);
    this.act1RazorRig = razorRig;

    // 3. Animated 3D Player Character walking up beside the M3 GTR
    const playerChar = buildCharacterRig('player');
    group.add(playerChar.root);
    this.act1PlayerChar = playerChar;

    // 4. Razor seated inside his Mustang leaning out the driver (+X) window toward you!
    const razorChar = buildCharacterRig('razor');
    razorChar.root.scale.setScalar(0.88);
    razorRig.group.add(razorChar.root);
    razorChar.root.position.copy(razorRig.driverSeatLocal);
    this.act1RazorChar = razorChar;

    playerM3Rig.setDoorOpen('driver', 0);
    playerM3Rig.setDoorOpen('passenger', 0);

    this.scene.add(group);
    this.act1Group = group;
    this.act1Clock = 0;
    this.act1DoorOpenFired = false;
    this.act1DoorCloseFired = false;
    this.act1RevFired = false;
  }

  public updateAct1Walkup(
    playerM3Rig: BuiltCarRig,
    dt: number,
    camTargetOut: THREE.Vector3,
    camLookOut: THREE.Vector3,
  ): { revving: boolean } {
    if (!this.act1Group || !this.act1PlayerChar || !this.act1RazorRig || !this.act1RazorChar) {
      return { revving: false };
    }
    this.act1Clock += dt;
    const t = this.act1Clock;
    const heading = playerM3Rig.group.rotation.y;
    const px = playerM3Rig.group.position.x;
    const py = playerM3Rig.group.position.y;
    const pz = playerM3Rig.group.position.z;
    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const leftX = Math.cos(heading);
    const leftZ = -Math.sin(heading);

    // Subtle realistic sodium streetlamp flicker
    if (this.act1LampLight) {
      const flicker =
        Math.sin(t * 23) * Math.sin(t * 7.3) > 0.72 ? 22 : 42 + Math.sin(t * 4.5) * 3;
      this.act1LampLight.intensity = flicker;
    }

    // Razor leans out his Mustang's driver window mocking & locking in the Pink-Slip Rule
    updateCharacterRig(this.act1RazorChar, 'lean_window', t, dt);

    // Player physical walk-up -> open driver door -> enter seat -> close door -> grip wheel & rev V8
    const standPos = carLocalToWorld(playerM3Rig, playerM3Rig.driverStandLocal, _vA);
    const seatPos = carLocalToWorld(playerM3Rig, playerM3Rig.driverSeatLocal, _vB);
    const startX = standPos.x - fwdX * 4.4 + leftX * 0.45;
    const startZ = standPos.z - fwdZ * 4.4 + leftZ * 0.45;

    let revving = false;

    if (t < 2.2) {
      // Phase 1: Walk up beside the tuned BMW M3 GTR
      const p = easeInOut(t / 2.2);
      const cx = THREE.MathUtils.lerp(startX, standPos.x, p);
      const cz = THREE.MathUtils.lerp(startZ, standPos.z, p);
      this.act1PlayerChar.root.position.set(cx, getRockportGroundHeight(cx, cz), cz);
      this.act1PlayerChar.root.rotation.y = heading - 0.18 * p;
      this.act1PlayerChar.root.scale.setScalar(1.0);
      playerM3Rig.setDoorOpen('driver', 0);
      updateCharacterRig(this.act1PlayerChar, 'walk', t, dt);

      camTargetOut.set(
        cx + leftX * 3.1 + fwdX * 2.8,
        py + 1.45,
        cz + leftZ * 3.1 + fwdZ * 2.8,
      );
      camLookOut.set(px + leftX * 0.6, py + 1.05, pz + leftZ * 0.6);
    } else if (t < 3.2) {
      // Phase 2: Reach for handle & physically swing driver door open
      const p = THREE.MathUtils.clamp((t - 2.2) / 1.0, 0, 1);
      if (!this.act1DoorOpenFired) {
        this.act1DoorOpenFired = true;
        this.hooks.sound.playDoorLatch(false);
      }
      this.act1PlayerChar.root.position.copy(standPos);
      this.act1PlayerChar.root.rotation.y = heading - Math.PI * 0.48;
      playerM3Rig.setDoorOpen('driver', easeOutCubic(p));
      updateCharacterRig(this.act1PlayerChar, 'open_door', t, dt, { actionT: p, doorSide: 1 });

      camTargetOut.set(
        px + leftX * 3.5 + fwdX * 1.8,
        py + 1.38,
        pz + leftZ * 3.5 + fwdZ * 1.8,
      );
      camLookOut.set(standPos.x - leftX * 0.4, py + 0.95, standPos.z - leftZ * 0.4);
    } else if (t < 4.55) {
      // Phase 3: Physically step into driver bucket seat & duck under roofline
      const p = easeInOut((t - 3.2) / 1.35);
      this.act1PlayerChar.root.position.lerpVectors(standPos, seatPos, p);
      this.act1PlayerChar.root.rotation.y = THREE.MathUtils.lerp(heading - Math.PI * 0.48, heading, p);
      this.act1PlayerChar.root.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.85, p));
      playerM3Rig.setDoorOpen('driver', 1.0);
      updateCharacterRig(this.act1PlayerChar, 'enter_car', t, dt, { actionT: p });

      camTargetOut.set(
        px + leftX * 3.3 + fwdX * 2.3,
        py + 1.35,
        pz + leftZ * 3.3 + fwdZ * 2.3,
      );
      camLookOut.set(seatPos.x, py + 0.92, seatPos.z);
    } else if (t < 5.3) {
      // Phase 4: Pull driver door firmly shut (door thud!) & grip wheel
      const p = easeInOut((t - 4.55) / 0.75);
      this.act1PlayerChar.root.position.copy(seatPos);
      this.act1PlayerChar.root.rotation.y = heading;
      this.act1PlayerChar.root.scale.setScalar(0.85);
      playerM3Rig.setDoorOpen('driver', 1.0 - p);
      if (p > 0.85 && !this.act1DoorCloseFired) {
        this.act1DoorCloseFired = true;
        this.hooks.sound.playDoorLatch(true);
      }
      updateCharacterRig(this.act1PlayerChar, 'drive_steer', t, dt, { steerRad: Math.sin(t * 3) * 0.08 });

      camTargetOut.set(
        px + leftX * 2.8 + fwdX * 3.4,
        py + 1.22,
        pz + leftZ * 2.8 + fwdZ * 3.4,
      );
      camLookOut.set(px - leftX * 1.1, py + 0.88, pz - leftZ * 1.1);
    } else {
      // Phase 5: Seated gripping wheel, V8 roars while camera pans across both cars & Razor leaning out!
      if (!this.act1RevFired) {
        this.act1RevFired = true;
        this.hooks.sound.playIgnitionRev();
      }
      revving = t < 7.2;
      this.act1PlayerChar.root.position.copy(seatPos);
      this.act1PlayerChar.root.rotation.y = heading;
      this.act1PlayerChar.root.scale.setScalar(0.85);
      playerM3Rig.setDoorOpen('driver', 0);
      updateCharacterRig(this.act1PlayerChar, 'drive_steer', t, dt, { steerRad: Math.sin(t * 2.4) * 0.12 });

      const orbit = Math.sin((t - 5.3) * 0.45) * 0.65;
      const ang = heading + 0.35 + orbit;
      const midX = (px + this.act1RazorRig.group.position.x) * 0.5;
      const midZ = (pz + this.act1RazorRig.group.position.z) * 0.5;
      camTargetOut.set(
        midX + Math.sin(ang) * 6.4,
        py + 1.18 + Math.sin(t * 0.8) * 0.14,
        midZ + Math.cos(ang) * 6.4,
      );
      camLookOut.set(midX, py + 0.82, midZ);
    }

    return { revving };
  }

  public endAct1Walkup() {
    if (this.act1Group) {
      this.scene.remove(this.act1Group);
      this.act1Group = null;
    }
    if (this.act1RazorRig) {
      disposeCarRig(this.act1RazorRig);
      this.act1RazorRig = null;
    }
    if (this.act1PlayerChar) {
      disposeCharacterRig(this.act1PlayerChar);
      this.act1PlayerChar = null;
    }
    if (this.act1RazorChar) {
      disposeCharacterRig(this.act1RazorChar);
      this.act1RazorChar = null;
    }
    this.act1LampLight = null;
  }

  // =========================================================================
  // ACT 2 — REALISTIC AFTERMATH: PINK-SLIP HANDOVER, POLICE BUST, PRECINCT PICKUP, SAFEHOUSE
  // =========================================================================
  private buildPrecinctFacade(anchorX: number, anchorY: number, anchorZ: number, heading: number): THREE.Group {
    const group = new THREE.Group();
    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const leftX = Math.cos(heading);
    const leftZ = -Math.sin(heading);

    // Position the precinct entrance cleanly facing the curb (offset to driver-left +X side of the road)
    const bx = anchorX + leftX * 7.8 + fwdX * 1.5;
    const bz = anchorZ + leftZ * 7.8 + fwdZ * 1.5;
    const by = getRockportGroundHeight(bx, bz);
    group.position.set(bx, by, bz);
    // Rotate so facade local +Z faces toward the street curb (-leftX, -leftZ)
    group.rotation.y = Math.atan2(-leftX, -leftZ);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.82, metalness: 0.08 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.68, metalness: 0.16 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x313640, roughness: 0.9, metalness: 0.04 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x162436,
      roughness: 0.18,
      metalness: 0.72,
      emissive: 0x1d3557,
      emissiveIntensity: 0.35,
    });
    const headerSignMat = new THREE.MeshStandardMaterial({
      color: 0x111c2d,
      emissive: 0x2563eb,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });
    const warmLobbyMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });

    // Main civic masonry precinct wall
    const wall = new THREE.Mesh(new THREE.BoxGeometry(15.5, 7.2, 3.4), stoneMat);
    wall.position.set(0, 3.6, -1.9);
    group.add(wall);

    // Concrete sidewalk & 3 wide civic steps leading down to the curb
    const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.16, 4.6), concreteMat);
    sidewalk.position.set(0, 0.08, 2.5);
    group.add(sidewalk);

    for (let i = 0; i < 3; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 1.35 - i * 0.34), trimMat);
      step.position.set(0, 0.18 + i * 0.14, 1.05 - i * 0.25);
      group.add(step);
    }

    // Civic entrance pillars & canopy cornice
    for (const sx of [-2.4, 2.4]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 4.3, 0.72), trimMat);
      pillar.position.set(sx, 2.5, 0.45);
      group.add(pillar);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.72, 1.8), trimMat);
    canopy.position.set(0, 4.65, 0.4);
    group.add(canopy);

    // Illuminated Rockport Police Precinct 04 fascia strip + warm lobby glow behind doors
    const signBar = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.44, 0.12), headerSignMat);
    signBar.position.set(0, 4.65, 1.32);
    group.add(signBar);

    const lobbyBack = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.55), warmLobbyMat);
    lobbyBack.position.set(0, 1.82, -0.18);
    group.add(lobbyBack);

    // Hinged steel-and-glass double entrance doors (swing outward toward sidewalk +Z!)
    const buildLeaf = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 1.12, 0.56, 0.05);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.08, 2.45, 0.09), trimMat);
      frame.position.set(-side * 0.54, 1.225, 0);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.92, 0.11), glassMat);
      pane.position.set(-side * 0.54, 1.32, 0);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.07, 0.15), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.2 }));
      bar.position.set(-side * 0.54, 1.05, 0.04);
      pivot.add(frame, pane, bar);
      group.add(pivot);
      return pivot;
    };

    this.act2PrecinctLeftDoor = buildLeaf(-1);
    this.act2PrecinctRightDoor = buildLeaf(1);

    // Warm sodium entrance light spilling onto the steps & curb
    const entryLight = new THREE.PointLight(0xffd29d, 26, 18, 1.5);
    entryLight.position.set(0, 4.0, 1.8);
    group.add(entryLight);

    // Subtle police blue exterior accent sconces
    const blueLamp = new THREE.PointLight(0x3b82f6, 12, 12, 1.7);
    blueLamp.position.set(-2.4, 3.2, 1.1);
    group.add(blueLamp);

    void anchorY;
    return group;
  }

  public startAct2Cutscene(anchorX: number, anchorZ: number, heading: number) {
    this.endAct2Cutscene();
    this.act2AnchorX = anchorX;
    this.act2AnchorZ = anchorZ;
    this.act2AnchorY = getRockportGroundHeight(anchorX, anchorZ);
    this.act2Heading = heading;

    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const leftX = Math.cos(heading);
    const leftZ = -Math.sin(heading);

    const group = new THREE.Group();

    // 1. Stalled Smoking Hero BMW M3 GTR
    const m3Spec = getCarSpec('bmw_m3_gtr');
    const m3Rig = buildVehicleMesh(m3Spec, m3Spec.defaultVisuals, { maxAniso: this.hooks.maxAniso });
    m3Rig.group.position.set(anchorX, this.act2AnchorY, anchorZ);
    m3Rig.group.rotation.y = heading;
    group.add(m3Rig.group);
    this.act2M3Rig = m3Rig;

    // 2. Razor's Mustang GT pulled up ahead
    const mustangSpec = getCarSpec('mustang_gt');
    const razorRig = buildVehicleMesh(
      mustangSpec,
      { ...mustangSpec.defaultVisuals, paintColor: '#191b1f', secondaryColor: '#b8252a', vinyl: 'flames' },
      { maxAniso: this.hooks.maxAniso },
    );
    const rx = anchorX + fwdX * 7.6 - leftX * 2.2;
    const rz = anchorZ + fwdZ * 7.6 - leftZ * 2.2;
    razorRig.group.position.set(rx, getRockportGroundHeight(rx, rz), rz);
    razorRig.group.rotation.y = heading + 0.14;
    group.add(razorRig.group);
    this.act2RazorRig = razorRig;

    // 3. Mia Townsend's tuned red/dark Mazda RX-8
    const rx8Spec = getCarSpec('mazda_rx8');
    const allyRig = buildVehicleMesh(
      rx8Spec,
      {
        ...rx8Spec.defaultVisuals,
        paintColor: '#b8252a',
        secondaryColor: '#141820',
        vinyl: 'stripes',
        underglowColor: '#000000',
      },
      { maxAniso: this.hooks.maxAniso },
    );
    allyRig.group.visible = false;
    group.add(allyRig.group);
    this.act2AllyRig = allyRig;

    // 4. Sergeant Cross's unmarked black-and-white interceptor + 2 Rockport PD patrol cruisers
    const copSpec = getCarSpec('lexus_is300');
    const variants: Array<'cross' | 'civic' | 'state'> = ['cross', 'civic', 'state'];
    this.act2Cops = variants.map((variant) => {
      const rig = buildVehicleMesh(copSpec, copSpec.defaultVisuals, {
        policeVariant: variant,
        maxAniso: this.hooks.maxAniso,
      });
      rig.group.visible = false;
      group.add(rig.group);
      return rig;
    });

    // 5. Animated 3D Human Cast
    const playerChar = buildCharacterRig('player');
    group.add(playerChar.root);
    this.act2PlayerChar = playerChar;

    const razorChar = buildCharacterRig('razor', { hasKeys: true, hasPhone: true });
    razorChar.root.visible = false;
    group.add(razorChar.root);
    this.act2RazorChar = razorChar;

    const crewChar = buildCharacterRig('crew');
    crewChar.root.visible = false;
    group.add(crewChar.root);
    this.act2CrewChar = crewChar;

    const miaChar = buildCharacterRig('mia', { hasTablet: false, hasPhone: true });
    miaChar.root.visible = false;
    group.add(miaChar.root);
    this.act2MiaChar = miaChar;

    this.act2CopChars = [0, 1].map(() => {
      const cop = buildCharacterRig('cop', { hasFlashlight: true, hasHandcuffs: true });
      cop.root.visible = false;
      group.add(cop.root);
      return cop;
    });

    // 6. Rockport Police Precinct 04 3D Facade (visible during precinct_pickup)
    const precinctGroup = this.buildPrecinctFacade(anchorX, this.act2AnchorY, anchorZ, heading);
    precinctGroup.visible = false;
    group.add(precinctGroup);
    this.act2PrecinctGroup = precinctGroup;

    // 7. Police Strobe Light
    const strobe = new THREE.PointLight(0xff1e38, 0, 52, 1.4);
    strobe.position.set(anchorX, this.act2AnchorY + 3.4, anchorZ);
    group.add(strobe);
    this.act2StrobeLight = strobe;

    this.scene.add(group);
    this.act2Group = group;
    this.setAct2Stage('pink_slip_handover');
  }

  public setAct2Stage(stage: Act2CutsceneStage, safehousePos?: { x: number; z: number; heading: number }) {
    this.act2Stage = stage;
    this.act2Clock = 0;
    this.act2Flags = { a: false, b: false, c: false, d: false };

    if (this.act2PrecinctGroup) this.act2PrecinctGroup.visible = false;
    if (this.act2PrecinctLeftDoor) this.act2PrecinctLeftDoor.rotation.y = 0;
    if (this.act2PrecinctRightDoor) this.act2PrecinctRightDoor.rotation.y = 0;
    if (this.act2RazorChar?.phoneGroup) this.act2RazorChar.phoneGroup.visible = false;
    if (this.act2RazorChar?.keysGroup) this.act2RazorChar.keysGroup.visible = false;
    if (this.act2MiaChar?.phoneGroup) this.act2MiaChar.phoneGroup.visible = false;

    if (stage === 'pink_slip_handover') {
      this.hooks.sound.playBassImpact(0.85);
      if (this.act2M3Rig) {
        this.act2M3Rig.group.visible = true;
        this.act2M3Rig.group.position.set(this.act2AnchorX, this.act2AnchorY, this.act2AnchorZ);
        this.act2M3Rig.group.rotation.y = this.act2Heading;
        this.act2M3Rig.setDoorOpen('driver', 0);
      }
      if (this.act2RazorRig) {
        const fwdX = Math.sin(this.act2Heading);
        const fwdZ = Math.cos(this.act2Heading);
        const leftX = Math.cos(this.act2Heading);
        const leftZ = -Math.sin(this.act2Heading);
        const rx = this.act2AnchorX + fwdX * 7.6 - leftX * 2.2;
        const rz = this.act2AnchorZ + fwdZ * 7.6 - leftZ * 2.2;
        this.act2RazorRig.group.visible = true;
        this.act2RazorRig.group.position.set(rx, getRockportGroundHeight(rx, rz), rz);
        this.act2RazorRig.group.rotation.y = this.act2Heading + 0.14;
        this.act2RazorRig.setDoorOpen('driver', 0);
      }
      if (this.act2AllyRig) this.act2AllyRig.group.visible = false;
      for (const c of this.act2Cops) c.group.visible = false;
      for (const cc of this.act2CopChars) cc.root.visible = false;
      if (this.act2MiaChar) this.act2MiaChar.root.visible = false;
      if (this.act2PlayerChar) this.act2PlayerChar.root.visible = true;
      if (this.act2RazorChar) this.act2RazorChar.root.visible = true;
      if (this.act2CrewChar) this.act2CrewChar.root.visible = true;
    } else if (stage === 'police_bust') {
      this.hooks.sound.playBassImpact(1.0);
      this.hooks.sound.playChime('radio');
      if (this.act2M3Rig) this.act2M3Rig.group.visible = false; // Razor drove off with your BMW M3
      if (this.act2RazorRig) this.act2RazorRig.group.visible = false;
      if (this.act2RazorChar) this.act2RazorChar.root.visible = false;
      if (this.act2CrewChar) this.act2CrewChar.root.visible = false;
      if (this.act2AllyRig) this.act2AllyRig.group.visible = false;
      if (this.act2MiaChar) this.act2MiaChar.root.visible = false;
      for (const c of this.act2Cops) {
        c.group.visible = true;
        c.setDoorOpen('driver', 0);
        c.setDoorOpen('passenger', 0);
      }
      for (const cc of this.act2CopChars) cc.root.visible = true;
      if (this.act2PlayerChar) this.act2PlayerChar.root.visible = true;
    } else if (stage === 'precinct_pickup') {
      this.hooks.sound.playBassImpact(0.75);
      if (this.act2StrobeLight) this.act2StrobeLight.intensity = 0;
      if (this.act2M3Rig) this.act2M3Rig.group.visible = false;
      if (this.act2RazorRig) this.act2RazorRig.group.visible = false;
      if (this.act2RazorChar) this.act2RazorChar.root.visible = false;
      if (this.act2CrewChar) this.act2CrewChar.root.visible = false;
      for (const cc of this.act2CopChars) cc.root.visible = false;

      // Show Rockport PD Precinct facade + 1 parked cruiser near the edge of the precinct curb
      if (this.act2PrecinctGroup) this.act2PrecinctGroup.visible = true;
      this.act2Cops.forEach((c, idx) => {
        c.group.visible = idx === 1;
        c.setDoorOpen('driver', 0);
      });
      if (this.act2AllyRig) {
        this.act2AllyRig.group.visible = true;
        this.act2AllyRig.setDoorOpen('driver', 0);
        this.act2AllyRig.setDoorOpen('passenger', 0);
      }
      if (this.act2MiaChar) this.act2MiaChar.root.visible = true;
      if (this.act2PlayerChar) this.act2PlayerChar.root.visible = true;
    } else if (stage === 'safehouse_drive_in' && safehousePos) {
      this.hooks.sound.playBassImpact(0.8);
      if (this.act2StrobeLight) this.act2StrobeLight.intensity = 0;
      if (this.act2M3Rig) this.act2M3Rig.group.visible = false;
      if (this.act2RazorRig) this.act2RazorRig.group.visible = false;
      if (this.act2RazorChar) this.act2RazorChar.root.visible = false;
      if (this.act2CrewChar) this.act2CrewChar.root.visible = false;
      for (const c of this.act2Cops) c.group.visible = false;
      for (const cc of this.act2CopChars) cc.root.visible = false;

      // Spawn the 3 realistic starter cars inside the Safehouse bays
      this.startAct3Showroom(safehousePos.x, safehousePos.z, safehousePos.heading, false);
      if (this.act3PlayerChar) this.act3PlayerChar.root.visible = false;
      if (this.act3MiaChar) this.act3MiaChar.root.visible = false;

      if (this.act2AllyRig) {
        this.act2AllyRig.group.visible = true;
        this.act2AllyRig.setDoorOpen('driver', 0);
        this.act2AllyRig.setDoorOpen('passenger', 0);
      }
      if (this.act2MiaChar) this.act2MiaChar.root.visible = true;
      if (this.act2PlayerChar) this.act2PlayerChar.root.visible = true;
    }
  }

  public updateAct2Cutscene(
    dt: number,
    camTargetOut: THREE.Vector3,
    camLookOut: THREE.Vector3,
    safehousePos: { x: number; z: number; heading: number },
  ): {
    sirensOn: boolean;
    engineActive: boolean;
    rpm: number;
    drifting: boolean;
    throttle: boolean;
    nitrous: boolean;
    fov: number;
  } {
    this.act2Clock += dt;
    const t = this.act2Clock;
    const h = this.act2Heading;
    const fwdX = Math.sin(h);
    const fwdZ = Math.cos(h);
    const leftX = Math.cos(h);
    const leftZ = -Math.sin(h);

    let sirensOn = false;
    let engineActive = false;
    let rpm = 1050;
    const drifting = false;
    let throttle = false;
    const nitrous = false;
    let fov = 45;

    // Realistic white-grey coolant/oil vapor venting from the stalled M3 during handover
    if (this.act2Stage === 'pink_slip_handover' && t < 5.6 && this.act2M3Rig && Math.random() < 0.45) {
      const m3p = this.act2M3Rig.group.position;
      this.hooks.emitParticles(m3p.x + fwdX * 1.72, m3p.y + 0.88, m3p.z + fwdZ * 1.72, 1, 0xd4dae2, 2.1, 1.15);
    }

    // -----------------------------------------------------------------------
    // SCENE 1: PINK-SLIP HANDOVER & RAZOR'S SECRET POLICE DISPATCH TIP-OFF
    // -----------------------------------------------------------------------
    if (
      this.act2Stage === 'pink_slip_handover' &&
      this.act2M3Rig &&
      this.act2RazorRig &&
      this.act2PlayerChar &&
      this.act2RazorChar &&
      this.act2CrewChar
    ) {
      const m3Seat = carLocalToWorld(this.act2M3Rig, this.act2M3Rig.driverSeatLocal, _vA).clone();
      const m3Stand = carLocalToWorld(this.act2M3Rig, this.act2M3Rig.driverStandLocal, _vB).clone();
      const razSeat = carLocalToWorld(this.act2RazorRig, this.act2RazorRig.driverSeatLocal, _vC).clone();
      const razStand = carLocalToWorld(this.act2RazorRig, this.act2RazorRig.driverStandLocal, new THREE.Vector3());

      const pStepBackX = this.act2AnchorX + leftX * 2.3 + fwdX * 1.6;
      const pStepBackZ = this.act2AnchorZ + leftZ * 2.3 + fwdZ * 1.6;
      const meetX = pStepBackX - leftX * 1.1 + fwdX * 0.65;
      const meetZ = pStepBackZ - leftZ * 1.1 + fwdZ * 0.65;

      // Player exits dead M3 calmly and steps beside front fender
      if (t < 0.7) {
        const p = easeOutCubic(t / 0.7);
        if (!this.act2Flags.a) {
          this.act2Flags.a = true;
          this.hooks.sound.playDoorLatch(false);
        }
        this.act2M3Rig.setDoorOpen('driver', p);
        this.act2PlayerChar.root.position.copy(m3Seat);
        this.act2PlayerChar.root.rotation.y = h;
        this.act2PlayerChar.root.scale.setScalar(0.85);
        updateCharacterRig(this.act2PlayerChar, 'drive_steer', t, dt);
      } else if (t < 1.65) {
        const p = easeInOut((t - 0.7) / 0.95);
        this.act2M3Rig.setDoorOpen('driver', 1.0);
        this.act2PlayerChar.root.position.lerpVectors(m3Seat, m3Stand, p);
        this.act2PlayerChar.root.rotation.y = THREE.MathUtils.lerp(h, h + Math.PI * 0.36, p);
        this.act2PlayerChar.root.scale.setScalar(THREE.MathUtils.lerp(0.85, 1.0, p));
        updateCharacterRig(this.act2PlayerChar, 'exit_car', t, dt, { actionT: p });
      } else if (t < 2.65) {
        const p = easeInOut((t - 1.65) / 1.0);
        const cx = THREE.MathUtils.lerp(m3Stand.x, pStepBackX, p);
        const cz = THREE.MathUtils.lerp(m3Stand.z, pStepBackZ, p);
        this.act2PlayerChar.root.position.set(cx, getRockportGroundHeight(cx, cz), cz);
        this.act2PlayerChar.root.rotation.y = Math.atan2(meetX - cx, meetZ - cz);
        this.act2PlayerChar.root.scale.setScalar(1.0);
        this.act2M3Rig.setDoorOpen('driver', Math.max(0.18, 1.0 - p * 0.82));
        updateCharacterRig(this.act2PlayerChar, 'walk', t, dt);
      } else {
        this.act2PlayerChar.root.position.set(pStepBackX, getRockportGroundHeight(pStepBackX, pStepBackZ), pStepBackZ);
        this.act2PlayerChar.root.rotation.y = Math.atan2(
          this.act2RazorChar.root.position.x - pStepBackX,
          this.act2RazorChar.root.position.z - pStepBackZ,
        );
        this.act2PlayerChar.root.scale.setScalar(1.0);
        updateCharacterRig(this.act2PlayerChar, 'idle', t, dt);
      }

      // Crew member quietly takes over Razor's Mustang GT
      const crewStartX = razStand.x + leftX * 2.5 + fwdX * 1.2;
      const crewStartZ = razStand.z + leftZ * 2.5 + fwdZ * 1.2;
      if (t < 4.0) {
        const cp = easeInOut(Math.max(0, (t - 1.2) / 2.8));
        const cx = THREE.MathUtils.lerp(crewStartX, razStand.x, cp);
        const cz = THREE.MathUtils.lerp(crewStartZ, razStand.z, cp);
        this.act2CrewChar.root.position.set(cx, getRockportGroundHeight(cx, cz), cz);
        this.act2CrewChar.root.rotation.y = Math.atan2(razStand.x - crewStartX, razStand.z - crewStartZ);
        updateCharacterRig(this.act2CrewChar, cp > 0.02 && cp < 0.98 ? 'walk' : 'idle', t, dt);
      } else if (t < 5.2) {
        const cp = easeInOut((t - 4.0) / 1.2);
        this.act2CrewChar.root.position.lerpVectors(razStand, razSeat, cp);
        this.act2CrewChar.root.rotation.y = this.act2RazorRig.group.rotation.y;
        this.act2CrewChar.root.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.85, cp));
        this.act2RazorRig.setDoorOpen('driver', 1.0 - Math.max(0, (cp - 0.7) / 0.3));
        updateCharacterRig(this.act2CrewChar, 'enter_car', t, dt, { actionT: cp });
      } else {
        this.act2RazorRig.setDoorOpen('driver', 0);
        const driveT = Math.max(0, t - 5.9);
        const moveDist = driveT * driveT * 7.8;
        const nx = this.act2AnchorX + fwdX * (7.6 + moveDist) - leftX * 2.2;
        const nz = this.act2AnchorZ + fwdZ * (7.6 + moveDist) - leftZ * 2.2;
        this.act2RazorRig.group.position.set(nx, getRockportGroundHeight(nx, nz), nz);
        this.act2RazorRig.group.rotation.y = h;
        for (const w of this.act2RazorRig.wheels) w.rotation.x += dt * driveT * 18;
        carLocalToWorld(this.act2RazorRig, this.act2RazorRig.driverSeatLocal, _vC);
        this.act2CrewChar.root.position.copy(_vC);
        this.act2CrewChar.root.rotation.y = h;
        this.act2CrewChar.root.scale.setScalar(0.85);
        updateCharacterRig(this.act2CrewChar, 'drive_steer', t, dt);
      }

      // Razor timeline: exit Mustang -> take pink slip/keys -> secret phone tip-off to police -> drive off in your M3!
      if (t < 1.3) {
        const p = easeInOut(t / 1.3);
        this.act2RazorRig.setDoorOpen('driver', Math.min(1, p * 1.4));
        this.act2RazorChar.root.position.lerpVectors(razSeat, razStand, p);
        this.act2RazorChar.root.rotation.y = h + Math.PI;
        this.act2RazorChar.root.scale.setScalar(THREE.MathUtils.lerp(0.85, 1.0, p));
        updateCharacterRig(this.act2RazorChar, 'exit_car', t, dt, { actionT: p });
      } else if (t < 2.65) {
        const p = easeInOut((t - 1.3) / 1.35);
        const cx = THREE.MathUtils.lerp(razStand.x, meetX, p);
        const cz = THREE.MathUtils.lerp(razStand.z, meetZ, p);
        this.act2RazorChar.root.position.set(cx, getRockportGroundHeight(cx, cz), cz);
        this.act2RazorChar.root.rotation.y = Math.atan2(meetX - razStand.x, meetZ - razStand.z);
        this.act2RazorChar.root.scale.setScalar(1.0);
        updateCharacterRig(this.act2RazorChar, 'walk', t, dt);
      } else if (t < 3.65) {
        // Claims the BMW M3 keys by street rule
        this.act2RazorChar.root.position.set(meetX, getRockportGroundHeight(meetX, meetZ), meetZ);
        this.act2RazorChar.root.rotation.y = Math.atan2(pStepBackX - meetX, pStepBackZ - meetZ);
        if (this.act2RazorChar.keysGroup) this.act2RazorChar.keysGroup.visible = true;
        if (this.act2RazorChar.phoneGroup) this.act2RazorChar.phoneGroup.visible = false;
        updateCharacterRig(this.act2RazorChar, 'taunt', t, dt);
      } else if (t < 4.95) {
        // Turns away toward M3 and secretly calls police dispatch on his phone
        const p = easeInOut((t - 3.65) / 1.3);
        const cx = THREE.MathUtils.lerp(meetX, m3Stand.x, p);
        const cz = THREE.MathUtils.lerp(meetZ, m3Stand.z, p);
        this.act2RazorChar.root.position.set(cx, getRockportGroundHeight(cx, cz), cz);
        this.act2RazorChar.root.rotation.y = Math.atan2(m3Stand.x - meetX, m3Stand.z - meetZ);
        if (this.act2RazorChar.keysGroup) this.act2RazorChar.keysGroup.visible = false;
        if (this.act2RazorChar.phoneGroup) this.act2RazorChar.phoneGroup.visible = true;
        if (p > 0.72) {
          if (!this.act2Flags.b) {
            this.act2Flags.b = true;
            this.hooks.sound.playDoorLatch(false);
          }
          this.act2M3Rig.setDoorOpen('driver', easeOutCubic((p - 0.72) / 0.28));
        }
        updateCharacterRig(this.act2RazorChar, 'phone_call', t, dt);
      } else if (t < 5.95) {
        // Razor enters your BMW M3 GTR & closes the door
        const p = easeInOut((t - 4.95) / 1.0);
        if (this.act2RazorChar.phoneGroup) this.act2RazorChar.phoneGroup.visible = false;
        this.act2RazorChar.root.position.lerpVectors(m3Stand, m3Seat, p);
        this.act2RazorChar.root.rotation.y = THREE.MathUtils.lerp(h - Math.PI * 0.45, h, p);
        this.act2RazorChar.root.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.85, p));
        if (p > 0.72) {
          this.act2M3Rig.setDoorOpen('driver', 1.0 - (p - 0.72) / 0.28);
          if (p > 0.92 && !this.act2Flags.c) {
            this.act2Flags.c = true;
            this.hooks.sound.playDoorLatch(true);
            this.hooks.sound.playIgnitionRev();
          }
        } else {
          this.act2M3Rig.setDoorOpen('driver', 1.0);
        }
        updateCharacterRig(this.act2RazorChar, 'enter_car', t, dt, { actionT: p });
      } else {
        // Razor drives off cleanly in your BMW M3 GTR
        engineActive = true;
        throttle = true;
        rpm = 5400;
        const driveT = t - 5.95;
        const dist = driveT * driveT * 10.5;
        const mx = this.act2AnchorX + fwdX * dist;
        const mz = this.act2AnchorZ + fwdZ * dist;
        this.act2M3Rig.group.position.set(mx, getRockportGroundHeight(mx, mz), mz);
        this.act2M3Rig.setDoorOpen('driver', 0);
        for (const w of this.act2M3Rig.wheels) w.rotation.x += dt * driveT * 24;
        carLocalToWorld(this.act2M3Rig, this.act2M3Rig.driverSeatLocal, _vB);
        this.act2RazorChar.root.position.copy(_vB);
        this.act2RazorChar.root.rotation.y = h;
        this.act2RazorChar.root.scale.setScalar(0.85);
        updateCharacterRig(this.act2RazorChar, 'drive_steer', t, dt);
      }

      const pan = easeInOut(t / 7.8);
      camTargetOut.set(
        this.act2AnchorX + leftX * (5.2 - pan * 0.6) + fwdX * (2.6 + pan * 2.2),
        this.act2AnchorY + 1.58,
        this.act2AnchorZ + leftZ * (5.2 - pan * 0.6) + fwdZ * (2.6 + pan * 2.2),
      );
      camLookOut.set(
        THREE.MathUtils.lerp(this.act2PlayerChar.root.position.x, this.act2RazorChar.root.position.x, 0.55),
        this.act2AnchorY + 1.05,
        THREE.MathUtils.lerp(this.act2PlayerChar.root.position.z, this.act2RazorChar.root.position.z, 0.55),
      );
      fov = 44;
    }

    // -----------------------------------------------------------------------
    // SCENE 2: POLICE BUST — SERGEANT CROSS INTERCEPTOR & REALISTIC ARREST
    // -----------------------------------------------------------------------
    else if (this.act2Stage === 'police_bust' && this.act2PlayerChar) {
      sirensOn = true;
      engineActive = t < 2.2;
      rpm = 1800;

      const pX = this.act2AnchorX + leftX * 1.05;
      const pZ = this.act2AnchorZ + leftZ * 1.05;
      this.act2PlayerChar.root.position.set(pX, getRockportGroundHeight(pX, pZ), pZ);
      this.act2PlayerChar.root.scale.setScalar(1.0);

      // Unmarked black-and-white Cross interceptor leads two patrol cruisers pulling up cleanly
      const brakeT = easeOutCubic(t / 1.85);
      this.act2Cops.forEach((cop, idx) => {
        const startFwd = idx === 0 ? 24 : idx === 1 ? -24 : 28;
        const endFwd = idx === 0 ? 6.2 : idx === 1 ? -7.8 : 9.4;
        const lat = idx === 0 ? 1.8 : idx === 1 ? -2.4 : -3.4;
        const curFwd = THREE.MathUtils.lerp(startFwd, endFwd, brakeT);
        const cx = this.act2AnchorX + fwdX * curFwd + leftX * lat;
        const cz = this.act2AnchorZ + fwdZ * curFwd + leftZ * lat;
        cop.group.position.set(cx, getRockportGroundHeight(cx, cz), cz);
        cop.group.rotation.y = h + (idx === 1 ? 0.12 : Math.PI - 0.14);
        if (brakeT < 0.96) {
          for (const w of cop.wheels) w.rotation.x += dt * (1 - brakeT) * 24;
        }
        if (cop.lightBarRed && cop.lightBarBlue) {
          const flash = Math.floor((t + idx * 0.16) * 8) % 2 === 0;
          cop.lightBarRed.emissiveIntensity = flash ? 5.2 : 0.35;
          cop.lightBarBlue.emissiveIntensity = flash ? 0.35 : 5.2;
        }
      });

      // Sergeant Cross (cruiser 0) & patrol officer (cruiser 2) exit and handcuff the stranded player
      const officerCruisers = [this.act2Cops[0], this.act2Cops[2]];
      this.act2CopChars.forEach((officer, idx) => {
        const cruiser = officerCruisers[idx];
        if (!cruiser) return;
        const cSeat = carLocalToWorld(cruiser, cruiser.driverSeatLocal, _vA).clone();
        const cStand = carLocalToWorld(cruiser, cruiser.driverStandLocal, _vB).clone();
        if (t < 1.85) {
          officer.root.position.copy(cSeat);
          officer.root.rotation.y = cruiser.group.rotation.y;
          officer.root.scale.setScalar(0.85);
          updateCharacterRig(officer, 'drive_steer', t, dt);
        } else if (t < 2.95) {
          const ep = easeInOut((t - 1.85) / 1.1);
          if (!this.act2Flags.a && idx === 0) {
            this.act2Flags.a = true;
            this.hooks.sound.playDoorLatch(false);
          }
          cruiser.setDoorOpen('driver', Math.min(1, ep * 1.35));
          officer.root.position.lerpVectors(cSeat, cStand, ep);
          officer.root.rotation.y = Math.atan2(pX - cStand.x, pZ - cStand.z);
          officer.root.scale.setScalar(THREE.MathUtils.lerp(0.85, 1.0, ep));
          updateCharacterRig(officer, 'exit_car', t, dt, { actionT: ep });
        } else {
          const wp = easeInOut((t - 2.95) / 1.6);
          const targetX = pX + (idx === 0 ? fwdX * 0.95 + leftX * 0.28 : fwdX * 1.8 - leftX * 1.15);
          const targetZ = pZ + (idx === 0 ? fwdZ * 0.95 + leftZ * 0.28 : fwdZ * 1.8 - leftZ * 1.15);
          const ox = THREE.MathUtils.lerp(cStand.x, targetX, wp);
          const oz = THREE.MathUtils.lerp(cStand.z, targetZ, wp);
          officer.root.position.set(ox, getRockportGroundHeight(ox, oz), oz);
          officer.root.rotation.y = Math.atan2(pX - ox, pZ - oz);
          officer.root.scale.setScalar(1.0);
          updateCharacterRig(officer, wp < 0.94 ? 'arrest_walk' : 'idle', t, dt);
        }
      });

      // Player complies & gets handcuffed once Sergeant Cross reaches them (~4.3s)
      if (t < 4.25) {
        this.act2PlayerChar.root.rotation.y = h + Math.sin(t * 1.2) * 0.28;
        updateCharacterRig(this.act2PlayerChar, 'idle', t, dt);
      } else {
        if (!this.act2Flags.b) {
          this.act2Flags.b = true;
          this.hooks.sound.playMetalSlam();
        }
        this.act2PlayerChar.root.rotation.y = h + Math.PI;
        updateCharacterRig(this.act2PlayerChar, 'handcuffed', t, dt);
      }

      const orbitAng = h + 0.45 + t * 0.16;
      camTargetOut.set(
        pX + Math.sin(orbitAng) * 6.4,
        this.act2AnchorY + 1.65,
        pZ + Math.cos(orbitAng) * 6.4,
      );
      camLookOut.set(pX, this.act2AnchorY + 1.05, pZ);
      fov = 46;
    }

    // -----------------------------------------------------------------------
    // SCENE 3: PRECINCT RELEASE & MIA'S CURBSIDE RX-8 PICKUP (NO STUNTS)
    // -----------------------------------------------------------------------
    else if (
      this.act2Stage === 'precinct_pickup' &&
      this.act2PrecinctGroup &&
      this.act2AllyRig &&
      this.act2MiaChar &&
      this.act2PlayerChar
    ) {
      // Facade sits at anchor + left * 7.8 + fwd * 1.5, facing toward the curb (-left)
      const doorWorldX = this.act2AnchorX + leftX * 7.5 + fwdX * 1.5;
      const doorWorldZ = this.act2AnchorZ + leftZ * 7.5 + fwdZ * 1.5;
      const curbWaitX = this.act2AnchorX + leftX * 4.3 + fwdX * 1.5;
      const curbWaitZ = this.act2AnchorZ + leftZ * 4.3 + fwdZ * 1.5;

      // Park one background cruiser down the block from the precinct
      const bgCop = this.act2Cops[1];
      if (bgCop) {
        const bx = this.act2AnchorX + leftX * 2.8 - fwdX * 9.5;
        const bz = this.act2AnchorZ + leftZ * 2.8 - fwdZ * 9.5;
        bgCop.group.position.set(bx, getRockportGroundHeight(bx, bz), bz);
        bgCop.group.rotation.y = h;
        if (bgCop.lightBarRed && bgCop.lightBarBlue) {
          bgCop.lightBarRed.emissiveIntensity = 0.25;
          bgCop.lightBarBlue.emissiveIntensity = 0.25;
        }
      }

      // Precinct double doors swing open cleanly as player walks out onto the sidewalk
      const doorOpen =
        t < 1.35
          ? easeOutCubic(t / 1.0)
          : Math.max(0, 1 - easeInOut((t - 1.7) / 1.0));
      if (this.act2PrecinctLeftDoor) this.act2PrecinctLeftDoor.rotation.y = -doorOpen * 1.25;
      if (this.act2PrecinctRightDoor) this.act2PrecinctRightDoor.rotation.y = doorOpen * 1.25;

      // Mia's RX-8 rolls calmly down the street and stops right at the curb (heading + PI so passenger side -X is closest to sidewalk +left!)
      const rxHeading = h + Math.PI;
      const pullInT = easeOutCubic(Math.max(0, (t - 0.9) / 2.2));
      const driveOutT = Math.max(0, t - 5.9);
      const rxFwdOffset =
        driveOutT > 0
          ? 1.5 - driveOutT * driveOutT * 6.2
          : THREE.MathUtils.lerp(18.5, 1.5, pullInT);
      const rxX = this.act2AnchorX + leftX * 2.1 + fwdX * rxFwdOffset;
      const rxZ = this.act2AnchorZ + leftZ * 2.1 + fwdZ * rxFwdOffset;
      const rxY = getRockportGroundHeight(rxX, rxZ);
      this.act2AllyRig.group.position.set(rxX, rxY, rxZ);
      this.act2AllyRig.group.rotation.y = rxHeading;

      if (pullInT > 0 && pullInT < 0.98) {
        engineActive = true;
        rpm = 1900;
        for (const w of this.act2AllyRig.wheels) w.rotation.x += dt * (1 - pullInT) * 18;
      } else if (driveOutT > 0) {
        engineActive = true;
        throttle = true;
        rpm = 3800;
        for (const w of this.act2AllyRig.wheels) w.rotation.x += dt * driveOutT * 18;
      }

      // Mia seated in driver seat
      const miaSeat = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.driverSeatLocal, _vA);
      this.act2MiaChar.root.position.copy(miaSeat);
      this.act2MiaChar.root.rotation.y = rxHeading;
      this.act2MiaChar.root.scale.setScalar(0.85);
      updateCharacterRig(this.act2MiaChar, 'drive_steer', t, dt);

      const passStand = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.passengerStandLocal, _vB).clone();
      const passSeat = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.passengerSeatLocal, _vC).clone();

      // Player exits precinct -> walks down steps to curb -> Mia pops passenger door -> Player gets in & closes door!
      if (t < 2.3) {
        const wp = easeInOut(t / 2.3);
        const pxNow = THREE.MathUtils.lerp(doorWorldX, curbWaitX, wp);
        const pzNow = THREE.MathUtils.lerp(doorWorldZ, curbWaitZ, wp);
        const stepY = getRockportGroundHeight(pxNow, pzNow) + Math.max(0, (1 - wp * 1.45) * 0.45);
        this.act2PlayerChar.root.position.set(pxNow, stepY, pzNow);
        this.act2PlayerChar.root.rotation.y = Math.atan2(-leftX, -leftZ);
        this.act2PlayerChar.root.scale.setScalar(1.0);
        updateCharacterRig(this.act2PlayerChar, 'walk', t, dt);
      } else if (t < 3.4) {
        // Stands at curb watching Mia's RX-8 pull up
        this.act2PlayerChar.root.position.set(curbWaitX, getRockportGroundHeight(curbWaitX, curbWaitZ), curbWaitZ);
        this.act2PlayerChar.root.rotation.y = Math.atan2(rxX - curbWaitX, rxZ - curbWaitZ);
        this.act2PlayerChar.root.scale.setScalar(1.0);
        updateCharacterRig(this.act2PlayerChar, 'idle', t, dt);
      } else if (t < 4.35) {
        // Mia pops passenger door open; player walks calmly to the open door
        const wp = easeInOut((t - 3.4) / 0.95);
        if (!this.act2Flags.a) {
          this.act2Flags.a = true;
          this.hooks.sound.playDoorLatch(false);
        }
        this.act2AllyRig.setDoorOpen('passenger', easeOutCubic(Math.min(1, wp * 1.8)));
        const pxNow = THREE.MathUtils.lerp(curbWaitX, passStand.x, wp);
        const pzNow = THREE.MathUtils.lerp(curbWaitZ, passStand.z, wp);
        this.act2PlayerChar.root.position.set(pxNow, getRockportGroundHeight(pxNow, pzNow), pzNow);
        this.act2PlayerChar.root.rotation.y = Math.atan2(passStand.x - curbWaitX, passStand.z - curbWaitZ);
        updateCharacterRig(this.act2PlayerChar, 'walk', t, dt);
      } else if (t < 5.35) {
        // Player physically enters passenger seat
        const ep = easeInOut((t - 4.35) / 1.0);
        this.act2AllyRig.setDoorOpen('passenger', 1.0);
        this.act2PlayerChar.root.position.lerpVectors(passStand, passSeat, ep);
        this.act2PlayerChar.root.rotation.y = THREE.MathUtils.lerp(Math.atan2(-leftX, -leftZ), rxHeading, ep);
        this.act2PlayerChar.root.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.85, ep));
        updateCharacterRig(this.act2PlayerChar, 'enter_car', t, dt, { actionT: ep });
      } else {
        // Closes passenger door cleanly & Mia pulls away from the precinct
        const cp = easeInOut(Math.min(1, (t - 5.35) / 0.55));
        this.act2AllyRig.setDoorOpen('passenger', 1.0 - cp);
        if (cp > 0.85 && !this.act2Flags.b) {
          this.act2Flags.b = true;
          this.hooks.sound.playDoorLatch(true);
        }
        this.act2PlayerChar.root.position.copy(passSeat);
        this.act2PlayerChar.root.rotation.y = rxHeading;
        this.act2PlayerChar.root.scale.setScalar(0.85);
        updateCharacterRig(this.act2PlayerChar, 'passenger_sit', t, dt);
      }

      camTargetOut.set(
        this.act2AnchorX - leftX * 3.8 + fwdX * (driveOutT > 0 ? 1.5 - driveOutT * 2.5 : 5.8),
        this.act2AnchorY + 1.9,
        this.act2AnchorZ - leftZ * 3.8 + fwdZ * (driveOutT > 0 ? 1.5 - driveOutT * 2.5 : 5.8),
      );
      camLookOut.set(
        THREE.MathUtils.lerp(curbWaitX, rxX, 0.45),
        this.act2AnchorY + 1.25,
        THREE.MathUtils.lerp(curbWaitZ, rxZ, 0.45),
      );
      fov = 44;
    }

    // -----------------------------------------------------------------------
    // SCENE 4: SAFEHOUSE DRIVE-IN — MIA CALLS LOCAL CAR-LOT CONTACT
    // -----------------------------------------------------------------------
    else if (
      this.act2Stage === 'safehouse_drive_in' &&
      this.act2AllyRig &&
      this.act2MiaChar &&
      this.act2PlayerChar
    ) {
      const shH = safehousePos.heading;
      const shFwdX = Math.sin(shH);
      const shFwdZ = Math.cos(shH);
      const shLeftX = Math.cos(shH);
      const shLeftZ = -Math.sin(shH);
      const shY = getRockportGroundHeight(safehousePos.x, safehousePos.z);

      // RX-8 pulls calmly into the discreet Safehouse garage and parks
      const slideT = easeOutCubic(t / 1.65);
      const rxEndX = safehousePos.x - shFwdX * 6.8 + shLeftX * 2.4;
      const rxEndZ = safehousePos.z - shFwdZ * 6.8 + shLeftZ * 2.4;
      const rxStartX = rxEndX - shFwdX * 11;
      const rxStartZ = rxEndZ - shFwdZ * 11;
      const rxX = THREE.MathUtils.lerp(rxStartX, rxEndX, slideT);
      const rxZ = THREE.MathUtils.lerp(rxStartZ, rxEndZ, slideT);
      this.act2AllyRig.group.position.set(rxX, getRockportGroundHeight(rxX, rxZ), rxZ);
      this.act2AllyRig.group.rotation.y = shH - 0.14 * slideT;
      if (slideT < 0.96) {
        engineActive = true;
        rpm = 1600;
        for (const w of this.act2AllyRig.wheels) w.rotation.x += dt * (1 - slideT) * 18;
      }

      const miaSeat = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.driverSeatLocal, _vA).clone();
      const miaStand = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.driverStandLocal, _vB).clone();
      const pSeat = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.passengerSeatLocal, _vC).clone();
      const pStand = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.passengerStandLocal, new THREE.Vector3());

      const miaDestX = safehousePos.x - shFwdX * 3.8 + shLeftX * 0.9;
      const miaDestZ = safehousePos.z - shFwdZ * 3.8 + shLeftZ * 0.9;
      const pDestX = safehousePos.x - shFwdX * 4.0 - shLeftX * 0.65;
      const pDestZ = safehousePos.z - shFwdZ * 4.0 - shLeftZ * 0.65;

      if (t < 1.7) {
        this.act2MiaChar.root.position.copy(miaSeat);
        this.act2MiaChar.root.rotation.y = this.act2AllyRig.group.rotation.y;
        this.act2MiaChar.root.scale.setScalar(0.85);
        updateCharacterRig(this.act2MiaChar, 'drive_steer', t, dt);

        this.act2PlayerChar.root.position.copy(pSeat);
        this.act2PlayerChar.root.rotation.y = this.act2AllyRig.group.rotation.y;
        this.act2PlayerChar.root.scale.setScalar(0.85);
        updateCharacterRig(this.act2PlayerChar, 'passenger_sit', t, dt);
      } else if (t < 2.95) {
        const ep = easeInOut((t - 1.7) / 1.25);
        if (!this.act2Flags.a) {
          this.act2Flags.a = true;
          this.hooks.sound.playDoorLatch(false);
        }
        this.act2AllyRig.setDoorOpen('driver', Math.min(1, ep * 1.4));
        this.act2AllyRig.setDoorOpen('passenger', Math.min(1, ep * 1.4));

        this.act2MiaChar.root.position.lerpVectors(miaSeat, miaStand, ep);
        this.act2MiaChar.root.rotation.y = shH;
        this.act2MiaChar.root.scale.setScalar(THREE.MathUtils.lerp(0.85, 1.0, ep));
        updateCharacterRig(this.act2MiaChar, 'exit_car', t, dt, { actionT: ep });

        this.act2PlayerChar.root.position.lerpVectors(pSeat, pStand, ep);
        this.act2PlayerChar.root.rotation.y = shH;
        this.act2PlayerChar.root.scale.setScalar(THREE.MathUtils.lerp(0.85, 1.0, ep));
        updateCharacterRig(this.act2PlayerChar, 'exit_car', t, dt, { actionT: ep });
      } else {
        const wp = easeInOut((t - 2.95) / 1.6);
        this.act2AllyRig.setDoorOpen('driver', Math.max(0, 1 - wp * 1.6));
        this.act2AllyRig.setDoorOpen('passenger', Math.max(0, 1 - wp * 1.6));
        if (wp > 0.65 && !this.act2Flags.b) {
          this.act2Flags.b = true;
          this.hooks.sound.playDoorLatch(true);
        }

        const mx = THREE.MathUtils.lerp(miaStand.x, miaDestX, wp);
        const mz = THREE.MathUtils.lerp(miaStand.z, miaDestZ, wp);
        this.act2MiaChar.root.position.set(mx, getRockportGroundHeight(mx, mz), mz);
        this.act2MiaChar.root.rotation.y = shH;
        if (this.act2MiaChar.phoneGroup) this.act2MiaChar.phoneGroup.visible = wp >= 0.88;
        updateCharacterRig(this.act2MiaChar, wp < 0.92 ? 'walk' : 'phone_call', t, dt);

        const pxNow = THREE.MathUtils.lerp(pStand.x, pDestX, wp);
        const pzNow = THREE.MathUtils.lerp(pStand.z, pDestZ, wp);
        this.act2PlayerChar.root.position.set(pxNow, getRockportGroundHeight(pxNow, pzNow), pzNow);
        this.act2PlayerChar.root.rotation.y = shH;
        updateCharacterRig(this.act2PlayerChar, wp < 0.92 ? 'walk' : 'idle', t, dt);
      }

      camTargetOut.set(
        safehousePos.x - shFwdX * 11.0 - shLeftX * 4.2,
        shY + 2.25,
        safehousePos.z - shFwdZ * 11.0 - shLeftZ * 4.2,
      );
      camLookOut.set(
        safehousePos.x - shFwdX * 1.2,
        shY + 1.05,
        safehousePos.z - shFwdZ * 1.2,
      );
      fov = 46;
    }

    // Update red/blue police strobe point light
    if (this.act2StrobeLight) {
      if (sirensOn) {
        const isRed = Math.floor(t * 7.5) % 2 === 0;
        this.act2StrobeLight.color.setHex(isRed ? 0xff1e38 : 0x2563eb);
        this.act2StrobeLight.intensity = 40;
      } else {
        this.act2StrobeLight.intensity = 0;
      }
    }

    return { sirensOn, engineActive, rpm, drifting, throttle, nitrous, fov };
  }

  public endAct2Cutscene() {
    if (this.act2Group) {
      this.scene.remove(this.act2Group);
      this.act2Group = null;
    }
    if (this.act2PrecinctGroup) {
      this.act2PrecinctGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
      this.act2PrecinctGroup = null;
      this.act2PrecinctLeftDoor = null;
      this.act2PrecinctRightDoor = null;
    }
    if (this.act2M3Rig) {
      disposeCarRig(this.act2M3Rig);
      this.act2M3Rig = null;
    }
    if (this.act2RazorRig) {
      disposeCarRig(this.act2RazorRig);
      this.act2RazorRig = null;
    }
    if (this.act2AllyRig) {
      disposeCarRig(this.act2AllyRig);
      this.act2AllyRig = null;
    }
    for (const c of this.act2Cops) disposeCarRig(c);
    this.act2Cops = [];
    if (this.act2PlayerChar) {
      disposeCharacterRig(this.act2PlayerChar);
      this.act2PlayerChar = null;
    }
    if (this.act2RazorChar) {
      disposeCharacterRig(this.act2RazorChar);
      this.act2RazorChar = null;
    }
    if (this.act2CrewChar) {
      disposeCharacterRig(this.act2CrewChar);
      this.act2CrewChar = null;
    }
    if (this.act2MiaChar) {
      disposeCharacterRig(this.act2MiaChar);
      this.act2MiaChar = null;
    }
    for (const cc of this.act2CopChars) disposeCharacterRig(cc);
    this.act2CopChars = [];
    this.act2StrobeLight = null;
  }

  // =========================================================================
  // ACT 3 — SAFEHOUSE 3-CAR LINEUP UNDER SPOTLIGHTS + PHYSICAL BOARDING & ROLL-IN
  // =========================================================================
  public startAct3Showroom(baseX: number, baseZ: number, heading: number, showCharacters = true) {
    this.endAct3Showroom();
    this.act3BaseX = baseX;
    this.act3BaseZ = baseZ;
    this.act3BaseY = getRockportGroundHeight(baseX, baseZ);
    this.act3Heading = heading;
    this.act3Boarding = false;
    this.act3BoardingClock = 0;

    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const leftX = Math.cos(heading);
    const leftZ = -Math.sin(heading);

    const group = new THREE.Group();
    const starterSpecs = CAR_SPECS.filter((c) => c.unlockRank === 16).slice(0, 3);
    this.act3SpecIds = starterSpecs.map((s) => s.id);

    // Park the 3 starter cars side-by-side in spotlighted garage bays!
    const lateralOffsets = [3.6, 0, -3.6];
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffe8b6,
      transparent: true,
      opacity: 0.085,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const bayMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.45, metalness: 0.35 });

    this.act3Cars = starterSpecs.map((spec, idx) => {
      const lat = lateralOffsets[idx] ?? 0;
      const cx = baseX + leftX * lat + fwdX * 0.8;
      const cz = baseZ + leftZ * lat + fwdZ * 0.8;
      const cy = getRockportGroundHeight(cx, cz);

      const rig = buildVehicleMesh(spec, spec.defaultVisuals, { maxAniso: this.hooks.maxAniso });
      rig.group.position.set(cx, cy, cz);
      rig.group.rotation.y = heading + Math.PI; // Facing toward Mia & Player!
      group.add(rig.group);

      // Painted concrete bay pad + overhead spotlight beam cone
      const pad = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.04, 5.2), bayMat);
      pad.position.set(cx, cy + 0.015, cz);
      pad.rotation.y = heading;
      group.add(pad);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.5, 5.6, 16, 1, true), coneMat);
      cone.position.set(cx, cy + 3.0, cz);
      group.add(cone);

      return rig;
    });

    // Overhead focused spotlight that follows the currently selected starter car
    const spot = new THREE.PointLight(0xfff1d0, 48, 20, 1.3);
    spot.position.set(baseX + leftX * lateralOffsets[0], this.act3BaseY + 4.4, baseZ + leftZ * lateralOffsets[0]);
    group.add(spot);
    this.act3SpotLight = spot;

    // Mia holding glowing clipboard/tablet + Player standing beside her inspecting the 3 cars
    const miaChar = buildCharacterRig('mia', { hasTablet: true });
    const mX = baseX - fwdX * 3.8 + shOffset(leftX, 1.0);
    const mZ = baseZ - fwdZ * 3.8 + shOffset(leftZ, 1.0);
    miaChar.root.position.set(mX, getRockportGroundHeight(mX, mZ), mZ);
    miaChar.root.rotation.y = heading - 0.35;
    miaChar.root.visible = showCharacters;
    group.add(miaChar.root);
    this.act3MiaChar = miaChar;

    const playerChar = buildCharacterRig('player');
    const pX = baseX - fwdX * 4.0 - shOffset(leftX, 0.65);
    const pZ = baseZ - fwdZ * 4.0 - shOffset(leftZ, 0.65);
    playerChar.root.position.set(pX, getRockportGroundHeight(pX, pZ), pZ);
    playerChar.root.rotation.y = heading + 0.15;
    playerChar.root.visible = showCharacters;
    group.add(playerChar.root);
    this.act3PlayerChar = playerChar;

    this.scene.add(group);
    this.act3Group = group;
    this.act3SelectedIdx = 0;
  }

  public isAct3Active(): boolean {
    return this.act3Group !== null;
  }

  public selectAct3Starter(specId: string) {
    const idx = this.act3SpecIds.indexOf(specId);
    if (idx >= 0) {
      this.act3SelectedIdx = idx;
      if (this.act3PlayerChar) this.act3PlayerChar.root.visible = true;
      if (this.act3MiaChar) this.act3MiaChar.root.visible = true;
    }
  }

  /**
   * Triggers the Act 3 physical boarding sequence:
   * Player walks over to chosen starter car -> opens door -> sits in driver seat ->
   * shuts door -> starts engine -> rolls it forward into the main garage bay!
   */
  public startAct3StarterBoarding(specId: string) {
    this.selectAct3Starter(specId);
    this.act3Boarding = true;
    this.act3BoardingClock = 0;
    this.act3BoardingDoorOpened = false;
    this.act3BoardingDoorClosed = false;
    this.act3BoardingRevFired = false;
    if (this.act3PlayerChar) this.act3PlayerChar.root.visible = true;
    if (this.act3MiaChar) this.act3MiaChar.root.visible = true;
  }

  public updateAct3Showroom(
    dt: number,
    tClock: number,
    camTargetOut: THREE.Vector3,
    camLookOut: THREE.Vector3,
  ) {
    if (!this.act3Group || this.act3Cars.length === 0) return;

    const selectedCar = this.act3Cars[this.act3SelectedIdx] ?? this.act3Cars[0];
    const h = this.act3Heading;
    const fwdX = Math.sin(h);
    const fwdZ = Math.cos(h);
    const leftX = Math.cos(h);
    const leftZ = -Math.sin(h);

    const carPos = selectedCar.group.position;

    if (this.act3SpotLight) {
      this.act3SpotLight.position.x = THREE.MathUtils.damp(this.act3SpotLight.position.x, carPos.x, 7, dt);
      this.act3SpotLight.position.z = THREE.MathUtils.damp(this.act3SpotLight.position.z, carPos.z, 7, dt);
    }

    if (this.act3MiaChar) {
      updateCharacterRig(this.act3MiaChar, 'hold_tablet', tClock, dt);
    }

    if (!this.act3Boarding) {
      // Interactive browsing: Player turns head & body toward the highlighted starter bay!
      if (this.act3PlayerChar) {
        const px = this.act3PlayerChar.root.position.x;
        const pz = this.act3PlayerChar.root.position.z;
        const lookYaw = Math.atan2(carPos.x - px, carPos.z - pz);
        this.act3PlayerChar.root.rotation.y = THREE.MathUtils.damp(
          this.act3PlayerChar.root.rotation.y,
          lookYaw,
          6,
          dt,
        );
        updateCharacterRig(this.act3PlayerChar, 'idle', tClock, dt);
      }

      const sway = Math.sin(tClock * 0.45) * 0.85;
      camTargetOut.set(
        carPos.x - fwdX * 6.4 + leftX * (1.2 + sway),
        carPos.y + 1.95,
        carPos.z - fwdZ * 6.4 + leftZ * (1.2 + sway),
      );
      camLookOut.set(carPos.x, carPos.y + 0.78, carPos.z);
      return;
    }

    // Physical boarding + engine ignition + rolling into main garage bay (~3.8s)
    this.act3BoardingClock += dt;
    const bt = this.act3BoardingClock;
    const playerChar = this.act3PlayerChar;
    if (!playerChar) return;

    const startX = this.act3BaseX - fwdX * 4.0 - leftX * 0.65;
    const startZ = this.act3BaseZ - fwdZ * 4.0 - leftZ * 0.65;
    const standPos = carLocalToWorld(selectedCar, selectedCar.driverStandLocal, _vA).clone();
    const seatPos = carLocalToWorld(selectedCar, selectedCar.driverSeatLocal, _vB).clone();

    if (bt < 1.35) {
      // 1. Walk over to the selected starter car's driver door
      const p = easeInOut(bt / 1.35);
      const cx = THREE.MathUtils.lerp(startX, standPos.x, p);
      const cz = THREE.MathUtils.lerp(startZ, standPos.z, p);
      playerChar.root.position.set(cx, getRockportGroundHeight(cx, cz), cz);
      playerChar.root.rotation.y = Math.atan2(standPos.x - startX, standPos.z - startZ);
      playerChar.root.scale.setScalar(1.0);
      updateCharacterRig(playerChar, 'walk', bt, dt);
    } else if (bt < 2.0) {
      // 2. Open the driver's door
      const p = easeOutCubic((bt - 1.35) / 0.65);
      if (!this.act3BoardingDoorOpened) {
        this.act3BoardingDoorOpened = true;
        this.hooks.sound.playDoorLatch(false);
      }
      selectedCar.setDoorOpen('driver', p);
      playerChar.root.position.copy(standPos);
      playerChar.root.rotation.y = selectedCar.group.rotation.y - Math.PI * 0.48;
      updateCharacterRig(playerChar, 'open_door', bt, dt, { actionT: p, doorSide: 1 });
    } else if (bt < 2.95) {
      // 3. Physically climb into the driver's seat & close door
      const p = easeInOut((bt - 2.0) / 0.95);
      playerChar.root.position.lerpVectors(standPos, seatPos, p);
      playerChar.root.rotation.y = THREE.MathUtils.lerp(
        selectedCar.group.rotation.y - Math.PI * 0.48,
        selectedCar.group.rotation.y,
        p,
      );
      playerChar.root.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.85, p));
      if (p > 0.72) {
        selectedCar.setDoorOpen('driver', 1.0 - (p - 0.72) / 0.28);
        if (p > 0.9 && !this.act3BoardingDoorClosed) {
          this.act3BoardingDoorClosed = true;
          this.hooks.sound.playDoorLatch(true);
        }
      } else {
        selectedCar.setDoorOpen('driver', 1.0);
      }
      updateCharacterRig(playerChar, 'enter_car', bt, dt, { actionT: p });
    } else {
      // 4. Fire up the engine and roll smoothly forward into the main garage bay!
      if (!this.act3BoardingRevFired) {
        this.act3BoardingRevFired = true;
        this.hooks.sound.playIgnitionRev();
      }
      selectedCar.setDoorOpen('driver', 0);
      const rollP = easeOutCubic((bt - 2.95) / 1.15);
      const carFwdX = Math.sin(selectedCar.group.rotation.y);
      const carFwdZ = Math.cos(selectedCar.group.rotation.y);
      const lateralOffsets = [3.6, 0, -3.6];
      const lat = lateralOffsets[this.act3SelectedIdx] ?? 0;
      const origX = this.act3BaseX + leftX * lat + fwdX * 0.8;
      const origZ = this.act3BaseZ + leftZ * lat + fwdZ * 0.8;
      const nx = origX + carFwdX * (rollP * 3.1);
      const nz = origZ + carFwdZ * (rollP * 3.1);
      selectedCar.group.position.set(nx, getRockportGroundHeight(nx, nz), nz);
      for (const w of selectedCar.wheels) w.rotation.x += dt * (1 - rollP) * 14;
      carLocalToWorld(selectedCar, selectedCar.driverSeatLocal, _vB);
      playerChar.root.position.copy(_vB);
      playerChar.root.rotation.y = selectedCar.group.rotation.y;
      playerChar.root.scale.setScalar(0.85);
      updateCharacterRig(playerChar, 'drive_steer', bt, dt);
    }

    camTargetOut.set(
      carPos.x - fwdX * 5.2 + leftX * 2.4,
      carPos.y + 1.55,
      carPos.z - fwdZ * 5.2 + leftZ * 2.4,
    );
    camLookOut.set(carPos.x, carPos.y + 0.92, carPos.z);
  }

  public endAct3Showroom() {
    if (this.act3Group) {
      this.scene.remove(this.act3Group);
      this.act3Group = null;
    }
    for (const c of this.act3Cars) disposeCarRig(c);
    this.act3Cars = [];
    this.act3SpecIds = [];
    if (this.act3PlayerChar) {
      disposeCharacterRig(this.act3PlayerChar);
      this.act3PlayerChar = null;
    }
    if (this.act3MiaChar) {
      disposeCharacterRig(this.act3MiaChar);
      this.act3MiaChar = null;
    }
    this.act3SpotLight = null;
    this.act3Boarding = false;
  }

  // =========================================================================
  // ACT 4 — 3D RIVAL CHARACTER STANDING IN HERO STANCE BESIDE SIGNATURE CAR
  // =========================================================================
  public setRivalStancePreview(
    rank: number | null,
    accentColor: string,
    secondaryColor: string,
    carRig: BuiltCarRig,
  ) {
    if (this.rivalStanceChar) {
      this.scene.remove(this.rivalStanceChar.root);
      disposeCharacterRig(this.rivalStanceChar);
      this.rivalStanceChar = null;
    }
    if (rank === null) return;

    const role = rank === 1 ? 'razor' : 'rival';
    const char = buildCharacterRig(role, { accentColor, secondaryColor });
    this.scene.add(char.root);
    this.rivalStanceChar = char;
    this.rivalStanceClock = 0;
    this.positionRivalStance(carRig, 0.016);
  }

  public positionRivalStance(carRig: BuiltCarRig, dt: number) {
    if (!this.rivalStanceChar) return;
    this.rivalStanceClock += dt;
    // Stand right beside the front-left fender facing outward at a dramatic 3/4 angle
    _vA.set(1.55, 0, 0.72);
    carLocalToWorld(carRig, _vA, _vB);
    this.rivalStanceChar.root.position.copy(_vB);
    this.rivalStanceChar.root.rotation.y = carRig.group.rotation.y + 0.58;
    updateCharacterRig(this.rivalStanceChar, 'stance', this.rivalStanceClock, dt);
  }

  public clearRivalStancePreview() {
    if (this.rivalStanceChar) {
      this.scene.remove(this.rivalStanceChar.root);
      disposeCharacterRig(this.rivalStanceChar);
      this.rivalStanceChar = null;
    }
  }

  // =========================================================================
  // RISING 3D GARAGE SHUTTER DOOR ROLLOUT
  // =========================================================================
  public spawnRisingGarageShutter(px: number, py: number, pz: number, heading: number) {
    this.clearGarageShutter();
    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const group = new THREE.Group();
    const sx = px + fwdX * 4.8;
    const sz = pz + fwdZ * 4.8;
    const sy = getRockportGroundHeight(sx, sz);

    group.position.set(sx, sy, sz);
    group.rotation.y = heading;

    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x1e2530,
      roughness: 0.6,
      metalness: 0.55,
    });
    const shutterMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.42,
      metalness: 0.78,
    });
    const hazardMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    // Concrete/steel archway frame around Safehouse exit
    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.4, 0.9), pillarMat);
    leftPillar.position.set(3.2, 2.2, 0);
    const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.4, 0.9), pillarMat);
    rightPillar.position.set(-3.2, 2.2, 0);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.75, 1.05), pillarMat);
    lintel.position.set(0, 4.35, 0);
    const hazardStripe = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 0.95), hazardMat);
    hazardStripe.position.set(0, 3.96, 0.08);
    group.add(leftPillar, rightPillar, lintel, hazardStripe);

    // Corrugated rolling steel shutter door that physically rises overhead!
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.85, 0.16), shutterMat);
    doorMesh.position.set(0, 1.95, 0);
    group.add(doorMesh);

    this.scene.add(group);
    this.shutterGroup = group;
    this.shutterDoorMesh = doorMesh;
    this.shutterClock = 0;
    this.shutterActive = true;
  }

  public updateGarageShutter(dt: number) {
    if (!this.shutterActive || !this.shutterDoorMesh) return;
    this.shutterClock += dt;
    // Physically rise shutter smoothly over 1.35s so car glides cleanly underneath!
    const lift = easeOutCubic(this.shutterClock / 1.35);
    this.shutterDoorMesh.position.y = THREE.MathUtils.lerp(1.95, 5.2, lift);
    this.shutterDoorMesh.scale.y = Math.max(0.12, 1.0 - lift * 0.85);
    if (this.shutterClock > 7.5) {
      this.clearGarageShutter();
    }
  }

  public clearGarageShutter() {
    if (this.shutterGroup) {
      this.scene.remove(this.shutterGroup);
      this.shutterGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
      this.shutterGroup = null;
      this.shutterDoorMesh = null;
    }
    this.shutterActive = false;
  }

  public dispose() {
    this.endAct1Walkup();
    this.endAct2Cutscene();
    this.endAct3Showroom();
    this.clearRivalStancePreview();
    this.clearGarageShutter();
    if (this.seatedDriver) {
      this.seatedDriver.root.parent?.remove(this.seatedDriver.root);
      disposeCharacterRig(this.seatedDriver);
      this.seatedDriver = null;
    }
  }
}

function shOffset(dir: number, amount: number): number {
  return dir * amount;
}
