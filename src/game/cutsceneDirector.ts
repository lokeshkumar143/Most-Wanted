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
  | 'exit_and_slam'
  | 'rival_steals_m3'
  | 'police_ambush'
  | 'ally_rescue'
  | 'ally_escape'
  | 'safehouse_arrival';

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

  // --- Act 2 Full Character-Driven Cutscene ---
  public act2Stage: Act2CutsceneStage = 'exit_and_slam';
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
  // ACT 2 — CHARACTER EXIT, HOOD SLAM, RAZOR STEALS M3, POLICE ARREST, MIA RESCUE
  // =========================================================================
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

    // 2. Razor's Mustang GT stopped just ahead
    const mustangSpec = getCarSpec('mustang_gt');
    const razorRig = buildVehicleMesh(
      mustangSpec,
      { ...mustangSpec.defaultVisuals, paintColor: '#191b1f', secondaryColor: '#b8252a', vinyl: 'flames' },
      { maxAniso: this.hooks.maxAniso },
    );
    const rx = anchorX + fwdX * 7.8 - leftX * 2.4;
    const rz = anchorZ + fwdZ * 7.8 - leftZ * 2.4;
    razorRig.group.position.set(rx, getRockportGroundHeight(rx, rz), rz);
    razorRig.group.rotation.y = heading + 0.16;
    group.add(razorRig.group);
    this.act2RazorRig = razorRig;

    // 3. Mia Townsend's tuned Mazda RX-8 rescue coupe
    const rx8Spec = getCarSpec('mazda_rx8');
    const allyRig = buildVehicleMesh(
      rx8Spec,
      {
        ...rx8Spec.defaultVisuals,
        paintColor: '#d2372a',
        secondaryColor: '#111827',
        vinyl: 'stripes',
        underglowColor: '#38bdf8',
      },
      { maxAniso: this.hooks.maxAniso },
    );
    allyRig.group.visible = false;
    group.add(allyRig.group);
    this.act2AllyRig = allyRig;

    // 4. Three Rockport PD Patrol Cruisers
    const copSpec = getCarSpec('lexus_is300');
    const variants: Array<'civic' | 'state' | 'cross'> = ['civic', 'state', 'cross'];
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

    const razorChar = buildCharacterRig('razor', { hasKeys: true });
    razorChar.root.visible = false;
    group.add(razorChar.root);
    this.act2RazorChar = razorChar;

    const crewChar = buildCharacterRig('crew');
    crewChar.root.visible = false;
    group.add(crewChar.root);
    this.act2CrewChar = crewChar;

    const miaChar = buildCharacterRig('mia', { hasTablet: false });
    miaChar.root.visible = false;
    group.add(miaChar.root);
    this.act2MiaChar = miaChar;

    this.act2CopChars = [0, 1].map(() => {
      const cop = buildCharacterRig('cop', { hasFlashlight: true, hasHandcuffs: true });
      cop.root.visible = false;
      group.add(cop.root);
      return cop;
    });

    // 6. Red/Blue Police Strobe Light
    const strobe = new THREE.PointLight(0xff1e38, 0, 52, 1.4);
    strobe.position.set(anchorX, this.act2AnchorY + 3.4, anchorZ);
    group.add(strobe);
    this.act2StrobeLight = strobe;

    this.scene.add(group);
    this.act2Group = group;
    this.setAct2Stage('exit_and_slam');
  }

  public setAct2Stage(stage: Act2CutsceneStage, safehousePos?: { x: number; z: number; heading: number }) {
    this.act2Stage = stage;
    this.act2Clock = 0;
    this.act2Flags = { a: false, b: false, c: false, d: false };

    if (stage === 'exit_and_slam') {
      this.hooks.sound.playBassImpact(0.95);
      if (this.act2M3Rig) {
        this.act2M3Rig.group.visible = true;
        this.act2M3Rig.group.position.set(this.act2AnchorX, this.act2AnchorY, this.act2AnchorZ);
        this.act2M3Rig.group.rotation.y = this.act2Heading;
        this.act2M3Rig.setDoorOpen('driver', 0);
      }
      if (this.act2RazorRig) this.act2RazorRig.group.visible = true;
      if (this.act2AllyRig) this.act2AllyRig.group.visible = false;
      for (const c of this.act2Cops) c.group.visible = false;
      for (const cc of this.act2CopChars) cc.root.visible = false;
      if (this.act2RazorChar) this.act2RazorChar.root.visible = false;
      if (this.act2CrewChar) this.act2CrewChar.root.visible = false;
      if (this.act2MiaChar) this.act2MiaChar.root.visible = false;
      if (this.act2PlayerChar) this.act2PlayerChar.root.visible = true;
    } else if (stage === 'rival_steals_m3') {
      this.hooks.sound.playBassImpact(1.0);
      if (this.act2M3Rig) {
        this.act2M3Rig.group.visible = true;
        this.act2M3Rig.group.position.set(this.act2AnchorX, this.act2AnchorY, this.act2AnchorZ);
        this.act2M3Rig.group.rotation.y = this.act2Heading;
        this.act2M3Rig.setDoorOpen('driver', 0);
      }
      if (this.act2RazorRig) {
        this.act2RazorRig.group.visible = true;
        this.act2RazorRig.setDoorOpen('driver', 0);
      }
      if (this.act2RazorChar) {
        this.act2RazorChar.root.visible = true;
        if (this.act2RazorChar.keysGroup) this.act2RazorChar.keysGroup.visible = false;
      }
      if (this.act2CrewChar) this.act2CrewChar.root.visible = true;
      if (this.act2PlayerChar) this.act2PlayerChar.root.visible = true;
    } else if (stage === 'police_ambush') {
      this.hooks.sound.playBassImpact(1.15);
      this.hooks.sound.playChime('radio');
      if (this.act2M3Rig) this.act2M3Rig.group.visible = false; // Razor already drove off with your M3!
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
    } else if (stage === 'ally_rescue') {
      this.hooks.sound.playGearShift(true, true);
      if (this.act2AllyRig) {
        this.act2AllyRig.group.visible = true;
        this.act2AllyRig.setDoorOpen('driver', 0);
        this.act2AllyRig.setDoorOpen('passenger', 0);
      }
      if (this.act2MiaChar) this.act2MiaChar.root.visible = true;
      for (const c of this.act2Cops) c.group.visible = true;
      for (const cc of this.act2CopChars) cc.root.visible = true;
      if (this.act2PlayerChar) this.act2PlayerChar.root.visible = true;
    } else if (stage === 'ally_escape') {
      this.hooks.sound.playIgnitionRev();
      if (this.act2AllyRig) {
        this.act2AllyRig.group.visible = true;
        this.act2AllyRig.setDoorOpen('passenger', 0);
      }
      if (this.act2MiaChar) this.act2MiaChar.root.visible = true;
      if (this.act2PlayerChar) this.act2PlayerChar.root.visible = true;
      for (const c of this.act2Cops) c.group.visible = true;
      for (const cc of this.act2CopChars) cc.root.visible = false;
    } else if (stage === 'safehouse_arrival' && safehousePos) {
      this.hooks.sound.playBassImpact(0.9);
      if (this.act2StrobeLight) this.act2StrobeLight.intensity = 0;
      if (this.act2M3Rig) this.act2M3Rig.group.visible = false;
      if (this.act2RazorRig) this.act2RazorRig.group.visible = false;
      if (this.act2RazorChar) this.act2RazorChar.root.visible = false;
      if (this.act2CrewChar) this.act2CrewChar.root.visible = false;
      for (const c of this.act2Cops) c.group.visible = false;
      for (const cc of this.act2CopChars) cc.root.visible = false;

      // Spawn the 3 starter cars right inside the Safehouse bay so Mia & Player walk right over to them!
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
    let rpm = 1100;
    let drifting = false;
    let throttle = false;
    let nitrous = false;
    let fov = 47;

    // Smoke rising from stalled M3 GTR during scenes 1 & 2
    if (
      (this.act2Stage === 'exit_and_slam' || (this.act2Stage === 'rival_steals_m3' && t < 5.0)) &&
      this.act2M3Rig &&
      Math.random() < 0.45
    ) {
      const m3p = this.act2M3Rig.group.position;
      this.hooks.emitParticles(m3p.x + fwdX * 1.75, m3p.y + 0.9, m3p.z + fwdZ * 1.75, 1, 0x262626, 2.7, 0.9);
    }

    // -----------------------------------------------------------------------
    // SCENE 1: EXIT STALLED M3 GTR & SLAM HAND ON SMOKING HOOD IN FRUSTRATION
    // -----------------------------------------------------------------------
    if (this.act2Stage === 'exit_and_slam' && this.act2M3Rig && this.act2PlayerChar) {
      const seatPos = carLocalToWorld(this.act2M3Rig, this.act2M3Rig.driverSeatLocal, _vA);
      const standPos = carLocalToWorld(this.act2M3Rig, this.act2M3Rig.driverStandLocal, _vB);
      const hoodPos = carLocalToWorld(this.act2M3Rig, this.act2M3Rig.hoodFrontLocal, _vC);
      // Offset hood standing point slightly to front-left fender corner
      const slamStandX = hoodPos.x + leftX * 0.48 - fwdX * 0.12;
      const slamStandZ = hoodPos.z + leftZ * 0.48 - fwdZ * 0.12;

      if (t < 0.85) {
        // Swing driver door open from inside
        const p = easeOutCubic(t / 0.85);
        if (!this.act2Flags.a) {
          this.act2Flags.a = true;
          this.hooks.sound.playDoorLatch(false);
        }
        this.act2M3Rig.setDoorOpen('driver', p);
        this.act2PlayerChar.root.position.copy(seatPos);
        this.act2PlayerChar.root.rotation.y = h;
        this.act2PlayerChar.root.scale.setScalar(0.85);
        updateCharacterRig(this.act2PlayerChar, 'drive_steer', t, dt);
      } else if (t < 2.1) {
        // Physically step out of the dead M3 onto the asphalt
        const p = easeInOut((t - 0.85) / 1.25);
        this.act2M3Rig.setDoorOpen('driver', 1.0);
        this.act2PlayerChar.root.position.lerpVectors(seatPos, standPos, p);
        this.act2PlayerChar.root.rotation.y = THREE.MathUtils.lerp(h, h + Math.PI * 0.42, p);
        this.act2PlayerChar.root.scale.setScalar(THREE.MathUtils.lerp(0.85, 1.0, p));
        updateCharacterRig(this.act2PlayerChar, 'exit_car', t, dt, { actionT: p });
      } else if (t < 3.45) {
        // Walk angrily forward to the smoking hood
        const p = easeInOut((t - 2.1) / 1.35);
        const cx = THREE.MathUtils.lerp(standPos.x, slamStandX, p);
        const cz = THREE.MathUtils.lerp(standPos.z, slamStandZ, p);
        this.act2PlayerChar.root.position.set(cx, getRockportGroundHeight(cx, cz), cz);
        this.act2PlayerChar.root.rotation.y = THREE.MathUtils.lerp(h + 0.1, h + Math.PI * 0.88, p);
        this.act2PlayerChar.root.scale.setScalar(1.0);
        this.act2M3Rig.setDoorOpen('driver', Math.max(0.25, 1.0 - p * 0.75));
        updateCharacterRig(this.act2PlayerChar, 'walk', t, dt);
      } else {
        // Slam both hands down onto the hot smoking hood in frustration!
        const p = THREE.MathUtils.clamp((t - 3.45) / 1.9, 0, 1);
        this.act2PlayerChar.root.position.set(slamStandX, getRockportGroundHeight(slamStandX, slamStandZ), slamStandZ);
        this.act2PlayerChar.root.rotation.y = h + Math.PI * 0.88;
        this.act2PlayerChar.root.scale.setScalar(1.0);
        updateCharacterRig(this.act2PlayerChar, 'frustrated_slam_hood', t, dt, { actionT: p });
        if (p > 0.42 && !this.act2Flags.b) {
          this.act2Flags.b = true;
          this.hooks.sound.playHoodSlam();
          this.hooks.emitParticles(
            this.act2AnchorX + fwdX * 1.85,
            this.act2AnchorY + 0.92,
            this.act2AnchorZ + fwdZ * 1.85,
            10,
            0xff9f38,
            4.5,
            0.55,
          );
        }
      }

      const sweep = easeInOut(t / 5.2);
      camTargetOut.set(
        this.act2AnchorX + leftX * (3.7 - sweep * 0.8) + fwdX * (1.2 + sweep * 3.4),
        this.act2AnchorY + 1.48 - sweep * 0.16,
        this.act2AnchorZ + leftZ * (3.7 - sweep * 0.8) + fwdZ * (1.2 + sweep * 3.4),
      );
      camLookOut.set(
        this.act2PlayerChar.root.position.x,
        this.act2AnchorY + 1.05,
        this.act2PlayerChar.root.position.z,
      );
      fov = 45;
    }

    // -----------------------------------------------------------------------
    // SCENE 2: RAZOR EXITS MUSTANG, SMIRKS, TAKES KEYS, GETS INTO YOUR M3 & DRIVES OFF!
    // -----------------------------------------------------------------------
    else if (
      this.act2Stage === 'rival_steals_m3' &&
      this.act2M3Rig &&
      this.act2RazorRig &&
      this.act2PlayerChar &&
      this.act2RazorChar &&
      this.act2CrewChar
    ) {
      const m3Stand = carLocalToWorld(this.act2M3Rig, this.act2M3Rig.driverStandLocal, _vA).clone();
      const m3Seat = carLocalToWorld(this.act2M3Rig, this.act2M3Rig.driverSeatLocal, _vB).clone();
      const razSeat = carLocalToWorld(this.act2RazorRig, this.act2RazorRig.driverSeatLocal, _vC).clone();
      const razStand = carLocalToWorld(this.act2RazorRig, this.act2RazorRig.driverStandLocal, new THREE.Vector3());

      // Player stands tense near front-left of M3 watching helplessly
      const pStandX = this.act2AnchorX + leftX * 2.15 + fwdX * 2.1;
      const pStandZ = this.act2AnchorZ + leftZ * 2.15 + fwdZ * 2.1;
      this.act2PlayerChar.root.position.set(pStandX, getRockportGroundHeight(pStandX, pStandZ), pStandZ);
      this.act2PlayerChar.root.rotation.y = Math.atan2(
        this.act2RazorChar.root.position.x - pStandX,
        this.act2RazorChar.root.position.z - pStandZ,
      );
      this.act2PlayerChar.root.scale.setScalar(1.0);
      updateCharacterRig(this.act2PlayerChar, 'idle', t, dt);

      // Crew member walks to Razor's Mustang driver door, gets in, and follows Razor!
      const crewStartX = razStand.x + leftX * 2.8 + fwdX * 1.4;
      const crewStartZ = razStand.z + leftZ * 2.8 + fwdZ * 1.4;
      if (t < 3.6) {
        const cp = easeInOut(t / 3.6);
        const cx = THREE.MathUtils.lerp(crewStartX, razStand.x, cp);
        const cz = THREE.MathUtils.lerp(crewStartZ, razStand.z, cp);
        this.act2CrewChar.root.position.set(cx, getRockportGroundHeight(cx, cz), cz);
        this.act2CrewChar.root.rotation.y = Math.atan2(razStand.x - crewStartX, razStand.z - crewStartZ);
        updateCharacterRig(this.act2CrewChar, 'walk', t, dt);
      } else if (t < 4.9) {
        const cp = easeInOut((t - 3.6) / 1.3);
        this.act2CrewChar.root.position.lerpVectors(razStand, razSeat, cp);
        this.act2CrewChar.root.rotation.y = this.act2RazorRig.group.rotation.y;
        this.act2CrewChar.root.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.85, cp));
        this.act2RazorRig.setDoorOpen('driver', 1.0 - Math.max(0, (cp - 0.7) / 0.3));
        updateCharacterRig(this.act2CrewChar, 'enter_car', t, dt, { actionT: cp });
      } else {
        this.act2RazorRig.setDoorOpen('driver', 0);
        const driveT = Math.max(0, t - 5.4);
        const moveDist = driveT * driveT * 10.5;
        const nx = this.act2AnchorX + fwdX * (7.8 + moveDist) - leftX * 2.4;
        const nz = this.act2AnchorZ + fwdZ * (7.8 + moveDist) - leftZ * 2.4;
        this.act2RazorRig.group.position.set(nx, getRockportGroundHeight(nx, nz), nz);
        this.act2RazorRig.group.rotation.y = h;
        for (const w of this.act2RazorRig.wheels) w.rotation.x += dt * driveT * 24;
        carLocalToWorld(this.act2RazorRig, this.act2RazorRig.driverSeatLocal, _vC);
        this.act2CrewChar.root.position.copy(_vC);
        this.act2CrewChar.root.rotation.y = h;
        this.act2CrewChar.root.scale.setScalar(0.85);
        updateCharacterRig(this.act2CrewChar, 'drive_steer', t, dt);
      }

      // Razor timeline:
      // 0..1.2s exit Mustang -> 1.2..2.5s walk over to Player -> 2.5..3.5s smirk & snatch keys ->
      // 3.5..4.4s walk to M3 door & open it -> 4.4..5.4s enter M3 & close door -> 5.4..7.2s fire up & steal M3!
      const tauntX = pStandX - leftX * 1.15 + fwdX * 0.75;
      const tauntZ = pStandZ - leftZ * 1.15 + fwdZ * 0.75;

      if (t < 1.2) {
        const p = easeInOut(t / 1.2);
        this.act2RazorRig.setDoorOpen('driver', Math.min(1, p * 1.4));
        this.act2RazorChar.root.position.lerpVectors(razSeat, razStand, p);
        this.act2RazorChar.root.rotation.y = h + Math.PI;
        this.act2RazorChar.root.scale.setScalar(THREE.MathUtils.lerp(0.86, 1.0, p));
        updateCharacterRig(this.act2RazorChar, 'exit_car', t, dt, { actionT: p });
      } else if (t < 2.5) {
        const p = easeInOut((t - 1.2) / 1.3);
        const cx = THREE.MathUtils.lerp(razStand.x, tauntX, p);
        const cz = THREE.MathUtils.lerp(razStand.z, tauntZ, p);
        this.act2RazorChar.root.position.set(cx, getRockportGroundHeight(cx, cz), cz);
        this.act2RazorChar.root.rotation.y = Math.atan2(tauntX - razStand.x, tauntZ - razStand.z);
        this.act2RazorChar.root.scale.setScalar(1.0);
        updateCharacterRig(this.act2RazorChar, 'walk', t, dt);
      } else if (t < 3.6) {
        this.act2RazorChar.root.position.set(tauntX, getRockportGroundHeight(tauntX, tauntZ), tauntZ);
        this.act2RazorChar.root.rotation.y = Math.atan2(pStandX - tauntX, pStandZ - tauntZ);
        if (this.act2RazorChar.keysGroup) this.act2RazorChar.keysGroup.visible = true;
        updateCharacterRig(this.act2RazorChar, 'taunt', t, dt);
      } else if (t < 4.55) {
        const p = easeInOut((t - 3.6) / 0.95);
        const cx = THREE.MathUtils.lerp(tauntX, m3Stand.x, p);
        const cz = THREE.MathUtils.lerp(tauntZ, m3Stand.z, p);
        this.act2RazorChar.root.position.set(cx, getRockportGroundHeight(cx, cz), cz);
        this.act2RazorChar.root.rotation.y = Math.atan2(m3Stand.x - tauntX, m3Stand.z - tauntZ);
        if (p > 0.65) {
          if (!this.act2Flags.a) {
            this.act2Flags.a = true;
            this.hooks.sound.playDoorLatch(false);
          }
          this.act2M3Rig.setDoorOpen('driver', easeOutCubic((p - 0.65) / 0.35));
          updateCharacterRig(this.act2RazorChar, 'open_door', t, dt, { actionT: (p - 0.65) / 0.35, doorSide: 1 });
        } else {
          updateCharacterRig(this.act2RazorChar, 'walk', t, dt);
        }
      } else if (t < 5.55) {
        const p = easeInOut((t - 4.55) / 1.0);
        this.act2RazorChar.root.position.lerpVectors(m3Stand, m3Seat, p);
        this.act2RazorChar.root.rotation.y = THREE.MathUtils.lerp(h - Math.PI * 0.45, h, p);
        this.act2RazorChar.root.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.85, p));
        if (p > 0.72) {
          this.act2M3Rig.setDoorOpen('driver', 1.0 - (p - 0.72) / 0.28);
          if (p > 0.92 && !this.act2Flags.b) {
            this.act2Flags.b = true;
            this.hooks.sound.playDoorLatch(true);
            this.hooks.sound.playIgnitionRev();
          }
        } else {
          this.act2M3Rig.setDoorOpen('driver', 1.0);
        }
        updateCharacterRig(this.act2RazorChar, 'enter_car', t, dt, { actionT: p });
      } else {
        // Razor speeds off in YOUR stolen BMW M3 GTR!
        engineActive = true;
        throttle = true;
        rpm = 6500;
        const driveT = t - 5.55;
        const dist = driveT * driveT * 14.5;
        const mx = this.act2AnchorX + fwdX * dist;
        const mz = this.act2AnchorZ + fwdZ * dist;
        this.act2M3Rig.group.position.set(mx, getRockportGroundHeight(mx, mz), mz);
        this.act2M3Rig.setDoorOpen('driver', 0);
        for (const w of this.act2M3Rig.wheels) w.rotation.x += dt * driveT * 32;
        if (Math.random() < 0.6) {
          this.hooks.emitParticles(mx - fwdX * 2.1, this.act2AnchorY + 0.28, mz - fwdZ * 2.1, 2, 0xd1d5db, 3.4, 0.45);
        }
        carLocalToWorld(this.act2M3Rig, this.act2M3Rig.driverSeatLocal, _vB);
        this.act2RazorChar.root.position.copy(_vB);
        this.act2RazorChar.root.rotation.y = h;
        this.act2RazorChar.root.scale.setScalar(0.85);
        updateCharacterRig(this.act2RazorChar, 'drive_steer', t, dt);
      }

      camTargetOut.set(
        this.act2AnchorX + leftX * 5.2 + fwdX * 3.8,
        this.act2AnchorY + 1.75,
        this.act2AnchorZ + leftZ * 5.2 + fwdZ * 3.8,
      );
      camLookOut.set(
        this.act2RazorChar.root.position.x,
        this.act2AnchorY + 1.08,
        this.act2RazorChar.root.position.z,
      );
      fov = 46;
    }

    // -----------------------------------------------------------------------
    // SCENE 3: POLICE AMBUSH — CRUISERS BOX IN & 2 OFFICERS EXIT WITH FLASHLIGHTS & HANDCUFFS
    // -----------------------------------------------------------------------
    else if (this.act2Stage === 'police_ambush' && this.act2PlayerChar) {
      sirensOn = true;
      engineActive = true;
      rpm = 2200;

      // Player stands stranded on the street raising hands slightly / looking around at sirens
      const pX = this.act2AnchorX + leftX * 1.1;
      const pZ = this.act2AnchorZ + leftZ * 1.1;
      this.act2PlayerChar.root.position.set(pX, getRockportGroundHeight(pX, pZ), pZ);
      this.act2PlayerChar.root.rotation.y = h + Math.sin(t * 1.6) * 0.55;
      this.act2PlayerChar.root.scale.setScalar(1.0);
      updateCharacterRig(this.act2PlayerChar, 'idle', t, dt);

      const brakeT = easeOutCubic(t / 1.7);
      this.act2Cops.forEach((cop, idx) => {
        const startFwd = idx === 0 ? 28 : idx === 1 ? -26 : 22;
        const endFwd = idx === 0 ? 7.8 : idx === 1 ? -8.5 : 5.4;
        const lat = idx === 0 ? 2.4 : idx === 1 ? -2.2 : -3.8;
        const curFwd = THREE.MathUtils.lerp(startFwd, endFwd, brakeT);
        const cx = this.act2AnchorX + fwdX * curFwd + leftX * lat;
        const cz = this.act2AnchorZ + fwdZ * curFwd + leftZ * lat;
        cop.group.position.set(cx, getRockportGroundHeight(cx, cz), cz);
        cop.group.rotation.y = h + (idx === 1 ? 0.14 : Math.PI - 0.18);
        if (brakeT < 0.96) {
          for (const w of cop.wheels) w.rotation.x += dt * (1 - brakeT) * 28;
        }
        if (cop.lightBarRed && cop.lightBarBlue) {
          const flash = Math.floor((t + idx * 0.16) * 9) % 2 === 0;
          cop.lightBarRed.emissiveIntensity = flash ? 5.8 : 0.35;
          cop.lightBarBlue.emissiveIntensity = flash ? 0.35 : 5.8;
        }
      });

      // Two uniformed Highway Patrol Officers exit Cruiser 0 and Cruiser 2 & advance with flashlights & handcuffs!
      const officerCruisers = [this.act2Cops[0], this.act2Cops[2]];
      this.act2CopChars.forEach((officer, idx) => {
        const cruiser = officerCruisers[idx];
        if (!cruiser) return;
        const cSeat = carLocalToWorld(cruiser, cruiser.driverSeatLocal, _vA).clone();
        const cStand = carLocalToWorld(cruiser, cruiser.driverStandLocal, _vB).clone();
        if (t < 1.75) {
          officer.root.position.copy(cSeat);
          officer.root.rotation.y = cruiser.group.rotation.y;
          officer.root.scale.setScalar(0.85);
          updateCharacterRig(officer, 'drive_steer', t, dt);
        } else if (t < 2.8) {
          const ep = easeInOut((t - 1.75) / 1.05);
          if (!this.act2Flags.a && idx === 0) {
            this.act2Flags.a = true;
            this.hooks.sound.playDoorLatch(false);
          }
          cruiser.setDoorOpen('driver', Math.min(1, ep * 1.4));
          officer.root.position.lerpVectors(cSeat, cStand, ep);
          officer.root.rotation.y = Math.atan2(pX - cStand.x, pZ - cStand.z);
          officer.root.scale.setScalar(THREE.MathUtils.lerp(0.85, 1.0, ep));
          updateCharacterRig(officer, 'exit_car', t, dt, { actionT: ep });
        } else {
          const wp = THREE.MathUtils.clamp((t - 2.8) / 2.2, 0, 1);
          const targetX = pX + (idx === 0 ? fwdX * 1.9 + leftX * 0.6 : fwdX * 1.5 - leftX * 1.2);
          const targetZ = pZ + (idx === 0 ? fwdZ * 1.9 + leftZ * 0.6 : fwdZ * 1.5 - leftZ * 1.2);
          const ox = THREE.MathUtils.lerp(cStand.x, targetX, wp);
          const oz = THREE.MathUtils.lerp(cStand.z, targetZ, wp);
          officer.root.position.set(ox, getRockportGroundHeight(ox, oz), oz);
          officer.root.rotation.y = Math.atan2(pX - ox, pZ - oz);
          officer.root.scale.setScalar(1.0);
          updateCharacterRig(officer, 'arrest_walk', t, dt);
        }
      });

      const orbitAng = h + 0.5 + t * 0.25;
      camTargetOut.set(
        pX + Math.sin(orbitAng) * 6.8,
        this.act2AnchorY + 1.85,
        pZ + Math.cos(orbitAng) * 6.8,
      );
      camLookOut.set(pX, this.act2AnchorY + 1.08, pZ);
      fov = 50;
    }

    // -----------------------------------------------------------------------
    // SCENE 4: MIA DRIFTS AROUND CORNER, PUSHES PASSENGER DOOR OPEN, PLAYER SPRINTS & JUMPS IN!
    // -----------------------------------------------------------------------
    else if (
      this.act2Stage === 'ally_rescue' &&
      this.act2AllyRig &&
      this.act2PlayerChar &&
      this.act2MiaChar
    ) {
      sirensOn = true;
      engineActive = true;
      rpm = 5400;
      drifting = t < 1.85;

      const pStartX = this.act2AnchorX + leftX * 1.1;
      const pStartZ = this.act2AnchorZ + leftZ * 1.1;

      // Mia's RX-8 drifts sideways into frame right beside the player!
      const slideT = THREE.MathUtils.clamp(t / 1.9, 0, 1);
      const ease = easeOutCubic(slideT);
      const lat = THREE.MathUtils.lerp(18, 4.4, ease);
      const fwd = THREE.MathUtils.lerp(-14, 0.2, ease);
      const ax = this.act2AnchorX + leftX * lat + fwdX * fwd;
      const az = this.act2AnchorZ + leftZ * lat + fwdZ * fwd;
      const ay = getRockportGroundHeight(ax, az);
      const driftYaw = Math.sin(slideT * Math.PI) * 0.78;
      this.act2AllyRig.group.position.set(ax, ay, az);
      this.act2AllyRig.group.rotation.y = h + driftYaw;
      if (slideT < 0.9) {
        for (const w of this.act2AllyRig.wheels) w.rotation.x += dt * 34;
        if (Math.random() < 0.8) {
          this.hooks.emitParticles(ax, ay + 0.26, az, 2, 0xe5e7eb, 3.8, 0.55);
        }
      }

      // Mia seated in driver seat (+X), leaning over to push open passenger door (-X)!
      const miaSeat = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.driverSeatLocal, _vA);
      this.act2MiaChar.root.position.copy(miaSeat);
      this.act2MiaChar.root.rotation.y = this.act2AllyRig.group.rotation.y;
      this.act2MiaChar.root.scale.setScalar(0.85);
      updateCharacterRig(this.act2MiaChar, 'drive_steer', t, dt, { steerRad: driftYaw });

      const passStand = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.passengerStandLocal, _vB).clone();
      const passSeat = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.passengerSeatLocal, _vC).clone();

      // Cops keep closing in desperately
      this.act2CopChars.forEach((officer, idx) => {
        const ox = pStartX + fwdX * (2.6 - Math.min(1.4, t * 0.45)) + (idx === 0 ? leftX * 0.4 : -leftX * 1.1);
        const oz = pStartZ + fwdZ * (2.6 - Math.min(1.4, t * 0.45)) + (idx === 0 ? leftZ * 0.4 : -leftZ * 1.1);
        officer.root.position.set(ox, getRockportGroundHeight(ox, oz), oz);
        officer.root.rotation.y = Math.atan2(this.act2PlayerChar!.root.position.x - ox, this.act2PlayerChar!.root.position.z - oz);
        updateCharacterRig(officer, 'arrest_walk', t, dt);
      });

      // Passenger door swings wide open as soon as Mia stops -> Player sprints -> jumps into passenger seat -> slams door shut!
      if (t < 1.85) {
        this.act2AllyRig.setDoorOpen('passenger', 0);
        this.act2PlayerChar.root.position.set(pStartX, getRockportGroundHeight(pStartX, pStartZ), pStartZ);
        this.act2PlayerChar.root.rotation.y = Math.atan2(ax - pStartX, az - pStartZ);
        updateCharacterRig(this.act2PlayerChar, 'idle', t, dt);
      } else if (t < 3.15) {
        // Mia pushes passenger door open while player SPRINTS across the asphalt!
        const rp = easeInOut((t - 1.85) / 1.3);
        if (!this.act2Flags.a) {
          this.act2Flags.a = true;
          this.hooks.sound.playDoorLatch(false);
        }
        this.act2AllyRig.setDoorOpen('passenger', easeOutCubic(Math.min(1, rp * 2.2)));
        const pxNow = THREE.MathUtils.lerp(pStartX, passStand.x, rp);
        const pzNow = THREE.MathUtils.lerp(pStartZ, passStand.z, rp);
        this.act2PlayerChar.root.position.set(pxNow, getRockportGroundHeight(pxNow, pzNow), pzNow);
        this.act2PlayerChar.root.rotation.y = Math.atan2(passStand.x - pStartX, passStand.z - pStartZ);
        this.act2PlayerChar.root.scale.setScalar(1.0);
        updateCharacterRig(this.act2PlayerChar, 'run', t, dt);
      } else if (t < 4.25) {
        // Player leaps physically into the passenger seat!
        const ep = easeInOut((t - 3.15) / 1.1);
        this.act2AllyRig.setDoorOpen('passenger', 1.0);
        this.act2PlayerChar.root.position.lerpVectors(passStand, passSeat, ep);
        this.act2PlayerChar.root.rotation.y = THREE.MathUtils.lerp(h + Math.PI * 0.45, h, ep);
        this.act2PlayerChar.root.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.85, ep));
        updateCharacterRig(this.act2PlayerChar, 'enter_car', t, dt, { actionT: ep });
      } else {
        // Slam passenger door shut & brace!
        const cp = easeInOut((t - 4.25) / 0.55);
        this.act2AllyRig.setDoorOpen('passenger', 1.0 - cp);
        if (cp > 0.8 && !this.act2Flags.b) {
          this.act2Flags.b = true;
          this.hooks.sound.playDoorLatch(true);
        }
        this.act2PlayerChar.root.position.copy(passSeat);
        this.act2PlayerChar.root.rotation.y = h;
        this.act2PlayerChar.root.scale.setScalar(0.85);
        updateCharacterRig(this.act2PlayerChar, 'passenger_sit', t, dt);
      }

      camTargetOut.set(
        this.act2AnchorX - leftX * 2.6 - fwdX * 4.4,
        this.act2AnchorY + 1.42,
        this.act2AnchorZ - leftZ * 2.6 - fwdZ * 4.4,
      );
      camLookOut.set(
        THREE.MathUtils.lerp(pStartX, ax, 0.55),
        this.act2AnchorY + 0.96,
        THREE.MathUtils.lerp(pStartZ, az, 0.55),
      );
      fov = 48;
    }

    // -----------------------------------------------------------------------
    // SCENE 5: HIGH-SPEED NIGHT ESCAPE WITH MIA DRIVING & PLAYER IN PASSENGER SEAT
    // -----------------------------------------------------------------------
    else if (
      this.act2Stage === 'ally_escape' &&
      this.act2AllyRig &&
      this.act2MiaChar &&
      this.act2PlayerChar
    ) {
      sirensOn = true;
      engineActive = true;
      throttle = true;
      nitrous = t > 1.8;
      rpm = 6900;

      const travel = t * 44;
      const weave = Math.sin(t * 2.1) * 2.6;
      const ax = this.act2AnchorX + fwdX * travel + leftX * (4.4 + weave);
      const az = this.act2AnchorZ + fwdZ * travel + leftZ * (4.4 + weave);
      const ay = getRockportGroundHeight(ax, az);
      const steerYaw = Math.cos(t * 2.1) * 0.16;
      this.act2AllyRig.group.position.set(ax, ay, az);
      this.act2AllyRig.group.rotation.y = h + steerYaw;
      this.act2AllyRig.setDoorOpen('driver', 0);
      this.act2AllyRig.setDoorOpen('passenger', 0);
      for (const w of this.act2AllyRig.wheels) w.rotation.x += dt * 38;

      carLocalToWorld(this.act2AllyRig, this.act2AllyRig.driverSeatLocal, _vA);
      this.act2MiaChar.root.position.copy(_vA);
      this.act2MiaChar.root.rotation.y = h + steerYaw;
      this.act2MiaChar.root.scale.setScalar(0.85);
      updateCharacterRig(this.act2MiaChar, 'drive_steer', t, dt, { steerRad: steerYaw * 2.4 });

      carLocalToWorld(this.act2AllyRig, this.act2AllyRig.passengerSeatLocal, _vB);
      this.act2PlayerChar.root.position.copy(_vB);
      this.act2PlayerChar.root.rotation.y = h + steerYaw;
      this.act2PlayerChar.root.scale.setScalar(0.85);
      updateCharacterRig(this.act2PlayerChar, 'passenger_sit', t, dt);

      if (this.act2StrobeLight) {
        this.act2StrobeLight.position.set(ax - fwdX * 14, ay + 3.0, az - fwdZ * 14);
      }
      this.act2Cops.forEach((cop, idx) => {
        const lag = 15 + idx * 7.5 + t * 3.1;
        const cx = this.act2AnchorX + fwdX * (travel - lag) + leftX * (4.4 + (idx === 0 ? -2.2 : 2.2));
        const cz = this.act2AnchorZ + fwdZ * (travel - lag) + leftZ * (4.4 + (idx === 0 ? -2.2 : 2.2));
        cop.group.position.set(cx, getRockportGroundHeight(cx, cz), cz);
        cop.group.rotation.y = h;
        cop.setDoorOpen('driver', 0);
        for (const w of cop.wheels) w.rotation.x += dt * 34;
        if (cop.lightBarRed && cop.lightBarBlue) {
          const flash = Math.floor((t + idx * 0.2) * 9) % 2 === 0;
          cop.lightBarRed.emissiveIntensity = flash ? 5.5 : 0.4;
          cop.lightBarBlue.emissiveIntensity = flash ? 0.4 : 5.5;
        }
      });

      camTargetOut.set(
        ax - fwdX * 6.2 + leftX * Math.sin(t * 1.2) * 2.4,
        ay + 1.65,
        az - fwdZ * 6.2 + leftZ * Math.sin(t * 1.2) * 2.4,
      );
      camLookOut.set(ax + fwdX * 12, ay + 0.9, az + fwdZ * 12);
      fov = 63;
    }

    // -----------------------------------------------------------------------
    // SCENE 6: ARRIVING AT SAFEHOUSE — BOTH MIA & PLAYER STEP OUT & WALK TO 3 STARTER CARS!
    // -----------------------------------------------------------------------
    else if (
      this.act2Stage === 'safehouse_arrival' &&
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

      // RX-8 slides cleanly in front-left of the 3-car starter lineup and parks
      const slideT = easeOutCubic(t / 1.5);
      const rxEndX = safehousePos.x - shFwdX * 6.8 + shLeftX * 2.4;
      const rxEndZ = safehousePos.z - shFwdZ * 6.8 + shLeftZ * 2.4;
      const rxStartX = rxEndX - shFwdX * 13;
      const rxStartZ = rxEndZ - shFwdZ * 13;
      const rxX = THREE.MathUtils.lerp(rxStartX, rxEndX, slideT);
      const rxZ = THREE.MathUtils.lerp(rxStartZ, rxEndZ, slideT);
      this.act2AllyRig.group.position.set(rxX, getRockportGroundHeight(rxX, rxZ), rxZ);
      this.act2AllyRig.group.rotation.y = shH - 0.22 * slideT;
      if (slideT < 0.96) {
        for (const w of this.act2AllyRig.wheels) w.rotation.x += dt * (1 - slideT) * 26;
      }

      const miaSeat = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.driverSeatLocal, _vA).clone();
      const miaStand = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.driverStandLocal, _vB).clone();
      const pSeat = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.passengerSeatLocal, _vC).clone();
      const pStand = carLocalToWorld(this.act2AllyRig, this.act2AllyRig.passengerStandLocal, new THREE.Vector3());

      // Target standing positions facing the 3-car lineup
      const miaDestX = safehousePos.x - shFwdX * 3.8 + shLeftX * 0.9;
      const miaDestZ = safehousePos.z - shFwdZ * 3.8 + shLeftZ * 0.9;
      const pDestX = safehousePos.x - shFwdX * 4.0 - shLeftX * 0.65;
      const pDestZ = safehousePos.z - shFwdZ * 4.0 - shLeftZ * 0.65;

      if (t < 1.55) {
        this.act2MiaChar.root.position.copy(miaSeat);
        this.act2MiaChar.root.rotation.y = this.act2AllyRig.group.rotation.y;
        this.act2MiaChar.root.scale.setScalar(0.85);
        updateCharacterRig(this.act2MiaChar, 'drive_steer', t, dt);

        this.act2PlayerChar.root.position.copy(pSeat);
        this.act2PlayerChar.root.rotation.y = this.act2AllyRig.group.rotation.y;
        this.act2PlayerChar.root.scale.setScalar(0.85);
        updateCharacterRig(this.act2PlayerChar, 'passenger_sit', t, dt);
      } else if (t < 2.85) {
        // Both doors swing open and BOTH Mia & Player physically step out of the RX-8!
        const ep = easeInOut((t - 1.55) / 1.3);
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
        // Walk together toward the 3 spotlight-lit starter cars!
        const wp = easeInOut((t - 2.85) / 1.65);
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
        updateCharacterRig(this.act2MiaChar, wp < 0.96 ? 'walk' : 'hold_tablet', t, dt);

        const pxNow = THREE.MathUtils.lerp(pStand.x, pDestX, wp);
        const pzNow = THREE.MathUtils.lerp(pStand.z, pDestZ, wp);
        this.act2PlayerChar.root.position.set(pxNow, getRockportGroundHeight(pxNow, pzNow), pzNow);
        this.act2PlayerChar.root.rotation.y = shH;
        updateCharacterRig(this.act2PlayerChar, wp < 0.96 ? 'walk' : 'idle', t, dt);
      }

      camTargetOut.set(
        safehousePos.x - shFwdX * 11.2 - shLeftX * 4.4,
        shY + 2.35,
        safehousePos.z - shFwdZ * 11.2 - shLeftZ * 4.4,
      );
      camLookOut.set(
        safehousePos.x - shFwdX * 1.2,
        shY + 1.05,
        safehousePos.z - shFwdZ * 1.2,
      );
      fov = 48;
    }

    // Update red/blue police strobe point light
    if (this.act2StrobeLight) {
      if (sirensOn) {
        const isRed = Math.floor(t * 7.5) % 2 === 0;
        this.act2StrobeLight.color.setHex(isRed ? 0xff1e38 : 0x2563eb);
        this.act2StrobeLight.intensity = 44;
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
