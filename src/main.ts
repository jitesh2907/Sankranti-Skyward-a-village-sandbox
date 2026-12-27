import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { dynamicSoundscape } from './GameRoot/Audio/DynamicSoundscape';
import { FestivalSpiritSystem } from './GameRoot/Core/FestivalSpiritSystem';
import { SaveStateManager } from './GameRoot/Core/SaveStateManager';
import { TimeOfDayManager } from './GameRoot/Core/TimeOfDayManager';
import {
  KITE_SKINS,
  PHASES,
  POWDER_HEX,
  type BlessingBuffs,
  type CollectibleKind,
  type CourtyardPad,
  type InteractableTarget,
  type InventoryState,
  type KitePhysicsConfig,
  type KiteSkinId,
  type MugguEvaluation,
  type PhaseIndex,
  type PowderColor,
} from './GameRoot/Core/types';
import { DEFAULT_KITE_PHYSICS_CONFIG, KiteTetherPhysics } from './GameRoot/Player/KiteTetherPhysics';
import { RooftopController } from './GameRoot/Player/RooftopController';
import { CourtyardGrid } from './GameRoot/World/CourtyardGrid';
import { DuskArenaSystem } from './GameRoot/World/DuskArenaSystem';
import { NightFinaleSystem } from './GameRoot/World/NightFinaleSystem';
import { NPC_Scheduler } from './GameRoot/World/NPC_Scheduler';
import { VillageWorld } from './GameRoot/World/VillageWorld';
import { WindFieldSystem } from './GameRoot/World/WindFieldSystem';

interface SkyLantern {
  mesh: THREE.Group;
  vel: THREE.Vector3;
  life: number;
}

class SankrantiGame {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  // GameRoot Modules
  private readonly saveManager: SaveStateManager;
  private readonly spiritSystem: FestivalSpiritSystem;
  private readonly timeManager: TimeOfDayManager;
  private readonly world: VillageWorld;
  private readonly windField: WindFieldSystem;
  private readonly npcScheduler: NPC_Scheduler;
  private readonly player: RooftopController;
  private readonly courtyardGrid: CourtyardGrid;
  private readonly kitePhysics: KiteTetherPhysics;
  private readonly duskArena: DuskArenaSystem;
  private readonly nightFinale: NightFinaleSystem;

  private bonfireLit = false;
  private lanternsLaunched = 0;

  private readonly inventory: InventoryState = {
    powders: {
      white: 5,
      yellow: 1,
      red: 1,
      green: 0,
      blue: 0,
    },
    sugarcane: 0,
    marigold: 0,
  };

  private readonly buffs: BlessingBuffs;
  private readonly skyLanterns: SkyLantern[] = [];
  private activeInteractable: InteractableTarget | null = null;
  private toastTimeout: number | null = null;
  private clock = new THREE.Clock();

  // HUD Refs
  private readonly phaseTitleEl = document.getElementById('phase-title')!;
  private readonly phaseSubtitleEl = document.getElementById('phase-subtitle')!;
  private readonly spiritValueEl = document.getElementById('spirit-value')!;
  private readonly spiritFillEl = document.getElementById('spirit-bar-fill')!;
  private readonly advancePhaseBtn = document.getElementById('advance-phase-btn')!;
  private readonly interactPromptEl = document.getElementById('interact-prompt')!;
  private readonly interactTextEl = document.getElementById('interact-text')!;
  private readonly toastEl = document.getElementById('toast-banner')!;
  private readonly objectiveListEl = document.getElementById('objective-list')!;
  private readonly rightHudEl = document.getElementById('right-hud')!;
  private readonly skinListEl = document.getElementById('skin-list')!;
  private readonly loreListEl = document.getElementById('lore-list')!;
  private readonly trueEndingEl = document.getElementById('true-ending-overlay')!;
  private readonly endingStatsEl = document.getElementById('ending-stats')!;
  private readonly phasePills = Array.from(document.querySelectorAll<HTMLElement>('.phase-pill'));

  constructor() {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 320);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.48,
      0.65,
      0.82
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Core Managers
    this.saveManager = new SaveStateManager();
    this.buffs = { ...this.saveManager.state.buffs };
    this.spiritSystem = new FestivalSpiritSystem({
      onUpdate: () => this.refreshHUD(),
      onPhaseReady: (p) => {
        if (p < 3) this.showToast(`Festival Spirit full! Click "Unlock Next Phase" to advance!`);
      },
    });
    this.timeManager = new TimeOfDayManager(this.scene);

    // World & NPCs
    this.world = new VillageWorld(this.scene);
    this.windField = new WindFieldSystem(this.scene);
    this.npcScheduler = new NPC_Scheduler(this.scene);

    // Subscribe NPC scheduler & audio soundscape to TimeOfDayManager phase transitions
    this.timeManager.onPhaseChange((newPhase) => {
      this.npcScheduler.onPhaseChanged(newPhase);
      dynamicSoundscape.setPhase(newPhase);
    });

    // Player Systems
    this.player = new RooftopController(this.scene, canvas);
    this.courtyardGrid = new CourtyardGrid(this.camera, canvas, this.inventory, {
      onComplete: (pad, ev, dataUrl) => {
        this.player.group.visible = true;
        this.handleMugguComplete(pad, ev, dataUrl);
      },
      onExit: () => {
        this.player.group.visible = true;
        this.player.setLocked(false);
      },
      onToast: (msg) => this.showToast(msg),
      onInventoryChange: () => this.refreshHUD(),
    });

    this.kitePhysics = new KiteTetherPhysics(this.scene, canvas, this.windField, {
      onCutRival: (skinId, rivalName) => {
        const skin = KITE_SKINS[skinId];
        this.saveManager.state.unlockedSkins = Array.from(this.kitePhysics.unlockedSkins);
        this.saveManager.save();
        this.spiritSystem.addSpirit(25);
        this.showToast(`Kai Po Che! Sliced ${rivalName}'s kite! Collect the drifting ${skin.name} kite (+25 Spirit)!`);
      },
      onSnap: () => {
        this.player.setLocked(false);
        this.showToast('String snapped under wind tension! Use Dheel (Shift/Right Click) on gusts or boost String Strength.');
      },
      onExit: () => {
        this.player.setLocked(false);
      },
    });

    this.duskArena = new DuskArenaSystem(this.scene, {
      onPongalSuccess: () => {
        this.player.setLocked(false);
        this.spiritSystem.addSpirit(45);
        this.showToast('Pongalo Pongal! Caught the auspicious East overflow! +45 Spirit!');
      },
      onPongalExit: () => {
        this.player.setLocked(false);
      },
      onRibbonGrab: (bullName) => {
        this.world.spawnPickupBurst(this.player.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xffd166);
        this.spiritSystem.addSpirit(25);
        this.showToast(`Agile Vault! Snatched Golden Ribbon from ${bullName}! +25 Spirit!`);
      },
      onBullBump: (pushVec) => {
        this.player.velocity.x = pushVec.x;
        this.player.velocity.z = pushVec.z;
        this.player.velocity.y = 4.2;
        this.world.spawnPickupBurst(this.player.position, 0xd8a84e);
        this.showToast('Watch the glowing charge lane! Jump (Space) to vault over the bull!');
      },
      onToast: (msg) => this.showToast(msg),
    });

    this.nightFinale = new NightFinaleSystem(this.scene, {
      onBurnTokens: (burnedNow) => {
        this.bonfireLit = true;
        this.spiritSystem.addSpirit(burnedNow * 20);
        this.showToast(`Burned ${burnedNow} regret token(s)! Fireworks & lanterns fill the night sky! (+${burnedNow * 20} Spirit)`);
      },
      onRingPass: () => {
        this.spiritSystem.addSpirit(15);
        this.showToast(`Golden Ring cleared! (${this.nightFinale.ringsCleared}/${this.nightFinale.ringGoal}) +15 Spirit`);
      },
      onTrueEnding: () => {
        this.spiritSystem.unlockedEnding = true;
        this.spiritSystem.addSpirit(100);
        this.showTrueEndingModal();
      },
      onExitGlide: () => {
        this.player.setLocked(false);
      },
      onLaunchLantern: () => {
        this.lanternsLaunched++;
        this.launchSkyLantern();
      },
      onToast: (msg) => this.showToast(msg),
    });

    this.restoreFromSaveState();
    this.bindEvents();
    this.bindPhysicsTuner();
    this.refreshHUD();
    this.animate();
  }

  private restoreFromSaveState(): void {
    const saved = this.saveManager.state;
    for (const skinId of saved.unlockedSkins) {
      this.kitePhysics.unlockedSkins.add(skinId);
    }
    this.kitePhysics.setSkin(saved.equippedSkin);

    for (const pad of this.world.courtyards) {
      const entry = saved.rangoliPatterns[pad.id];
      if (entry) {
        this.courtyardGrid.restoreSavedDecal(pad, entry.dataUrl, entry.evaluation);
      }
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      dynamicSoundscape.unlock();
      if (
        e.code === 'KeyE' &&
        !this.courtyardGrid.active &&
        !this.kitePhysics.active &&
        !this.duskArena.pongalActive &&
        !this.nightFinale.glideActive
      ) {
        this.triggerInteraction();
      } else if (
        e.code === 'KeyG' &&
        !this.courtyardGrid.active &&
        !this.kitePhysics.active &&
        !this.duskArena.pongalActive &&
        !this.nightFinale.glideActive
      ) {
        const hookedTo = this.player.tryGrapple(this.world.grappleAnchors);
        if (hookedTo) {
          this.showToast(`Grappled to ${hookedTo}!`);
        } else {
          this.showToast('Move closer to a glowing rooftop grapple post (3.5m–26m) with enough stamina!');
        }
      } else if (e.code === 'Escape') {
        if (this.courtyardGrid.active) this.courtyardGrid.close(false);
        else if (this.kitePhysics.active) this.kitePhysics.stop();
        else if (this.duskArena.pongalActive) this.duskArena.closePongal();
        else if (this.nightFinale.glideActive) this.nightFinale.stopGlide();
      }
    });

    this.advancePhaseBtn.addEventListener('click', () => {
      if (this.spiritSystem.phase < 3) {
        this.switchToPhase((this.spiritSystem.phase + 1) as PhaseIndex);
      }
    });

    for (const pill of this.phasePills) {
      pill.addEventListener('click', () => {
        dynamicSoundscape.unlock();
        const target = Number(pill.dataset.phase) as PhaseIndex;
        this.switchToPhase(target);
      });
    }

    const muteBtn = document.getElementById('mute-audio-btn')!;
    muteBtn.addEventListener('click', () => {
      const muted = dynamicSoundscape.toggleMute();
      muteBtn.textContent = muted ? 'Audio: Muted' : 'Audio: On';
    });

    const startBtn = document.getElementById('start-game-btn')!;
    const jumpNoonBtn = document.getElementById('jump-noon-btn')!;
    const jumpDuskBtn = document.getElementById('jump-dusk-btn')!;
    const jumpNightBtn = document.getElementById('jump-night-btn')!;
    const welcomeOverlay = document.getElementById('welcome-overlay')!;

    startBtn.addEventListener('click', () => {
      dynamicSoundscape.unlock();
      welcomeOverlay.classList.add('hidden');
      this.showToast('Dawn breaks over the village! Gather powders & draw radial Muggu in courtyards.');
    });

    jumpNoonBtn.addEventListener('click', () => {
      dynamicSoundscape.unlock();
      welcomeOverlay.classList.add('hidden');
      this.switchToPhase(1);
      this.player.position.set(0, 3.6, -18.5);
      this.player.velocity.set(0, 0, 0);
      this.showToast('Noon Rooftop Arena! Grapple (G) across roofs & press E to fly!');
    });

    jumpDuskBtn.addEventListener('click', () => {
      dynamicSoundscape.unlock();
      welcomeOverlay.classList.add('hidden');
      this.switchToPhase(2);
      this.player.position.set(0, 0, 4.8);
      this.player.velocity.set(0, 0, 0);
      this.showToast('Dusk Hearth & Bull Run! Cook the Pongal pot (E) & vault charging bulls for golden ribbons!');
    });

    jumpNightBtn.addEventListener('click', () => {
      dynamicSoundscape.unlock();
      welcomeOverlay.classList.add('hidden');
      this.switchToPhase(3);
      this.player.position.set(0, 0, 5.2);
      this.player.velocity.set(0, 0, 0);
      this.showToast('Night Finale! Collect wooden regret tokens, burn them at the bonfire & glide on the lantern-kite!');
    });

    document.getElementById('continue-roam-btn')!.addEventListener('click', () => {
      this.trueEndingEl.classList.add('hidden');
      this.nightFinale.cinematicActive = false;
      this.player.setLocked(false);
    });
  }

  private bindPhysicsTuner(): void {
    const toggleBtn = document.getElementById('toggle-tuner-btn')!;
    const tunerEl = document.getElementById('physics-tuner')!;
    const resetBtn = document.getElementById('reset-tuner-btn')!;
    const sliders = Array.from(tunerEl.querySelectorAll<HTMLInputElement>('input[data-param]'));

    toggleBtn.addEventListener('click', () => {
      const hidden = tunerEl.classList.toggle('hidden');
      toggleBtn.textContent = hidden ? 'Show' : 'Hide';
    });

    const syncLabels = () => {
      for (const s of sliders) {
        const key = s.dataset.param as keyof KitePhysicsConfig;
        const val = this.kitePhysics.config[key];
        s.value = String(val);
        const span = document.getElementById(`val-${key}`);
        if (span) span.textContent = String(val);
      }
    };

    for (const s of sliders) {
      s.addEventListener('input', () => {
        const key = s.dataset.param as keyof KitePhysicsConfig;
        const val = Number(s.value);
        this.kitePhysics.config[key] = val;
        const span = document.getElementById(`val-${key}`);
        if (span) span.textContent = String(val);
      });
    }

    resetBtn.addEventListener('click', () => {
      Object.assign(this.kitePhysics.config, DEFAULT_KITE_PHYSICS_CONFIG);
      syncLabels();
      this.showToast('Reset Kite Physics parameters to defaults.');
    });
  }

  private showToast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimeout !== null) window.clearTimeout(this.toastTimeout);
    this.toastTimeout = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 3800);
  }

  private showTrueEndingModal(): void {
    this.endingStatsEl.innerHTML = `
      <div><strong>Courtyard Muggus Blessed:</strong> ${this.buffs.blessedCourtyards} / ${this.world.courtyards.length} (Best Symmetry ${this.buffs.bestSymmetry}%)</div>
      <div><strong>Rooftop Arena Kites Sliced:</strong> ${this.kitePhysics.cutCount} (Skins Unlocked: ${this.kitePhysics.unlockedSkins.size} / 4)</div>
      <div><strong>Dusk Pongal &amp; Bull Run:</strong> ${this.duskArena.pongalCompleted ? 'East Overflow Caught!' : 'Simmering'} &bull; ${this.duskArena.ribbonsCollected} Golden Ribbons</div>
      <div><strong>Night Finale:</strong> ${this.nightFinale.tokensBurned} Regrets Burned &bull; ${this.nightFinale.ringsCleared} Golden Sky Rings Cleared</div>
      <div><strong>Village NPC Trust:</strong> ${this.saveManager.getTotalTrust()}</div>
    `;
    this.trueEndingEl.classList.remove('hidden');
  }

  private switchToPhase(targetPhase: PhaseIndex): void {
    if (this.courtyardGrid.active) this.courtyardGrid.close(false);
    if (this.kitePhysics.active) this.kitePhysics.stop();
    if (this.duskArena.pongalActive) this.duskArena.closePongal();
    if (this.nightFinale.glideActive) this.nightFinale.stopGlide();

    this.spiritSystem.setPhase(targetPhase, 0);
    this.timeManager.setPhase(targetPhase);
    this.kitePhysics.setArenaVisible(targetPhase === 1);
    this.duskArena.setPhaseVisible(targetPhase === 2);
    this.nightFinale.setPhaseVisible(targetPhase === 3);

    this.saveManager.state.phase = targetPhase;
    this.saveManager.save();

    if (targetPhase === 0) {
      this.showToast('Phase 1: Dawn — Gather powders & draw radial Muggu in courtyards.');
    } else if (targetPhase === 1) {
      this.showToast('Phase 2: Noon — Rooftop Arena! Grapple (G) between roofs & press E to fly!');
    } else if (targetPhase === 2) {
      this.showToast('Phase 3: Dusk — Cook the Pongal Hearth & vault painted bulls for golden ribbons!');
    } else {
      this.bonfireLit = true;
      this.showToast('Phase 4: Night — Collect wooden regret tokens, burn them at the bonfire & glide!');
    }
    this.refreshHUD();
  }

  private handleMugguComplete(pad: CourtyardPad, ev: MugguEvaluation, dataUrl: string): void {
    const firstTime = !pad.completed;
    pad.completed = true;
    pad.evaluation = ev;

    let bestSpeed = 0;
    let bestJump = 0;
    let bestString = 0;
    let blessedCount = 0;
    let bestSym = 0;

    for (const c of this.world.courtyards) {
      if (c.completed && c.evaluation) {
        blessedCount++;
        bestSpeed = Math.max(bestSpeed, c.evaluation.speedBonusPct);
        bestJump = Math.max(bestJump, c.evaluation.jumpBonusPct);
        bestString = Math.max(bestString, c.evaluation.stringBonusPct);
        bestSym = Math.max(bestSym, c.evaluation.symmetryScore);
      }
    }

    const stackBonus = Math.max(0, blessedCount - 1) * 5;
    const totalSpeedPct = Math.min(45, bestSpeed + stackBonus);
    const totalJumpPct = Math.min(28, bestJump + Math.round(stackBonus * 0.6));
    const totalStringPct = Math.min(85, bestString + stackBonus * 2);

    this.buffs.moveSpeedMultiplier = 1 + totalSpeedPct / 100;
    this.buffs.jumpMultiplier = 1 + totalJumpPct / 100;
    this.buffs.kiteStringStrength = 1 + totalStringPct / 100;
    this.buffs.bestSymmetry = bestSym;
    this.buffs.blessedCourtyards = blessedCount;

    this.saveManager.state.rangoliPatterns[pad.id] = { dataUrl, evaluation: ev };
    this.saveManager.state.buffs = { ...this.buffs };
    this.saveManager.save();

    if (firstTime) {
      this.spiritSystem.addSpirit(ev.spiritReward);
      this.showToast(
        `${ev.rankLabel}! (${ev.symmetryScore}% symmetry, ${ev.colorCount} colors) — Blessing Buffs saved & +${ev.spiritReward} Spirit!`
      );
    } else {
      this.showToast(`Updated ${pad.houseName} Muggu — ${ev.rankLabel} (${ev.symmetryScore}% symmetry)!`);
    }
    this.refreshHUD();
  }

  private handlePickup(kind: CollectibleKind): void {
    const gainSpirit = this.spiritSystem.phase === 0 ? 5 : 2;
    if (kind === 'sugarcane') {
      this.inventory.sugarcane += 1;
      this.spiritSystem.addSpirit(gainSpirit);
      this.showToast(`Harvested Sugarcane! (+${gainSpirit} Spirit)`);
    } else if (kind === 'marigold') {
      this.inventory.marigold += 1;
      this.spiritSystem.addSpirit(gainSpirit);
      this.showToast(`Gathered Marigold Petals! (+${gainSpirit} Spirit)`);
    } else {
      const color = kind.replace('powder_', '') as PowderColor;
      this.inventory.powders[color] += 2;
      this.spiritSystem.addSpirit(gainSpirit);
      this.showToast(`Gathered ${color.toUpperCase()} Rice Powder (+2)! (+${gainSpirit} Spirit)`);
    }
  }

  private launchSkyLantern(): void {
    const lantern = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.24, 0.65, 10),
      new THREE.MeshStandardMaterial({
        color: 0xffaa3b,
        emissive: 0xff6a1a,
        emissiveIntensity: 1.4,
        roughness: 0.5,
      })
    );
    lantern.add(body);
    lantern.add(new THREE.PointLight(0xff9234, 1.5, 9));
    lantern.position.copy(this.world.lanternRackPosition).add(new THREE.Vector3(0, 2.2, 0));
    this.scene.add(lantern);

    this.skyLanterns.push({
      mesh: lantern,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.3, 1.9 + Math.random() * 0.7, (Math.random() - 0.5) * 1.3),
      life: 24,
    });
  }

  private findClosestInteractable(): InteractableTarget | null {
    const p = this.player.position;
    const phase = this.spiritSystem.phase;
    let best: InteractableTarget | null = null;
    let bestDist = Infinity;

    const consider = (target: InteractableTarget) => {
      const d = p.distanceTo(target.position);
      if (d <= target.radius && d < bestDist) {
        bestDist = d;
        best = target;
      }
    };

    for (const pad of this.world.courtyards) {
      consider({
        type: 'courtyard',
        id: pad.id,
        label: pad.completed ? `Edit Muggu at ${pad.houseName}` : `Draw Muggu at ${pad.houseName}`,
        position: pad.center,
        radius: 3.1,
        courtyard: pad,
      });
    }

    for (const npc of this.npcScheduler.npcs) {
      consider({
        type: 'npc',
        id: npc.id,
        label: `Speak with ${npc.name}`,
        position: npc.position,
        radius: 2.35,
      });
    }

    if (phase === 1) {
      for (const roofPad of this.world.rooftopPads) {
        consider({
          type: 'kite_launch',
          id: roofPad.id,
          label: `Launch Patang from ${roofPad.name}!`,
          position: roofPad.position,
          radius: 3.2,
        });
      }
      consider({
        type: 'kite_launch',
        id: 'kite-pandal',
        label: 'Launch Patang from Village Pandal',
        position: this.world.pandalPosition,
        radius: 3.2,
      });
    }

    if (phase === 2) {
      consider({
        type: 'pongal_hearth',
        id: 'pongal-hearth',
        label: this.duskArena.pongalCompleted ? 'Re-cook Ceremonial Pongal Pot' : 'Cook Ceremonial Pongal Pot (Catch East Overflow)',
        position: this.duskArena.hearthPosition,
        radius: 3.1,
      });
      for (const dc of this.world.diyaClusters) {
        if (!dc.lit) {
          consider({
            type: 'diya_cluster',
            id: dc.id,
            label: 'Light Clay Diyas',
            position: dc.position,
            radius: 2.8,
          });
        }
      }
    }

    if (phase === 3) {
      consider({
        type: 'bonfire',
        id: 'bonfire',
        label:
          this.nightFinale.tokensHeld > 0
            ? `Burn ${this.nightFinale.tokensHeld} Regret Token(s) in Bhogi Bonfire`
            : 'Stoke Bhogi Bonfire & Fireworks',
        position: this.world.bonfirePosition,
        radius: 3.5,
      });
      consider({
        type: 'lantern_glide',
        id: 'lantern-glide',
        label: 'Glide on Glowing Lantern-Kite through Night Sky!',
        position: this.world.lanternRackPosition,
        radius: 3.4,
      });
      for (const dc of this.world.diyaClusters) {
        if (!dc.lit) {
          consider({
            type: 'diya_cluster',
            id: dc.id,
            label: 'Light Clay Diyas',
            position: dc.position,
            radius: 2.8,
          });
        }
      }
    }

    return best;
  }

  private triggerInteraction(): void {
    const target = this.activeInteractable;
    if (!target) return;

    if (target.type === 'courtyard' && target.courtyard) {
      this.player.setLocked(true);
      this.player.group.visible = false;
      this.courtyardGrid.open(target.courtyard);
      return;
    }

    if (target.type === 'npc') {
      const npc = this.npcScheduler.npcs.find((n) => n.id === target.id);
      if (npc) {
        const trust = this.saveManager.addNpcTrust(npc.id, 10);
        this.spiritSystem.addSpirit(8);
        this.showToast(`${npc.greetings[this.spiritSystem.phase]} (Trust: ${trust})`);
        this.refreshHUD();
      }
      return;
    }

    if (target.type === 'kite_launch') {
      this.player.setLocked(true);
      this.kitePhysics.start(this.player.position);
      this.showToast('Cross rival lines: hold Dheel (Shift/Right Click) to wrap, Pull (Space/Left Click) to slice!');
      return;
    }

    if (target.type === 'pongal_hearth') {
      this.player.setLocked(true);
      this.duskArena.openPongal();
      this.showToast('Balance heat with F/C, then press Space when milk crests EAST!');
      return;
    }

    if (target.type === 'bonfire') {
      this.bonfireLit = true;
      if (!this.nightFinale.burnHeldTokens()) {
        this.nightFinale.spawnFireworkExplosion();
        this.lanternsLaunched++;
        this.launchSkyLantern();
        this.spiritSystem.addSpirit(15);
        this.showToast('Bonfire crackles with fireworks & a rising sky lantern! (+15 Spirit)');
      }
      this.refreshHUD();
      return;
    }

    if (target.type === 'lantern_glide') {
      this.player.setLocked(true);
      this.nightFinale.startLanternGlide();
      this.showToast('Glide through 6 Golden Rings while avoiding Ash Gusts!');
      return;
    }

    if (target.type === 'diya_cluster') {
      const cluster = this.world.diyaClusters.find((d) => d.id === target.id);
      if (cluster && !cluster.lit) {
        cluster.lit = true;
        for (const f of cluster.flames) f.visible = true;
        this.spiritSystem.addSpirit(18);
        this.showToast('Lit village clay diyas! +18 Spirit');
      }
    }
  }

  private refreshHUD(): void {
    const phase = this.spiritSystem.phase;
    const cfg = PHASES[phase];
    this.phaseTitleEl.textContent = cfg.title;
    this.phaseSubtitleEl.textContent = cfg.subtitle;

    this.phasePills.forEach((pill, i) => {
      pill.classList.toggle('active', i === phase);
      pill.classList.toggle('completed', i < phase);
    });

    this.spiritValueEl.textContent = `${this.spiritSystem.spirit} / ${cfg.spiritGoal}`;
    this.spiritFillEl.style.width = `${Math.min(100, (this.spiritSystem.spirit / cfg.spiritGoal) * 100)}%`;

    this.advancePhaseBtn.classList.toggle('hidden', !this.spiritSystem.canAdvance());

    this.rightHudEl.classList.toggle('hidden', phase !== 1 && this.kitePhysics.unlockedSkins.size <= 1);
    this.refreshSkinsAndLore();

    document.getElementById('inv-white')!.textContent = String(this.inventory.powders.white);
    document.getElementById('inv-yellow')!.textContent = String(this.inventory.powders.yellow);
    document.getElementById('inv-red')!.textContent = String(this.inventory.powders.red);
    document.getElementById('inv-green')!.textContent = String(this.inventory.powders.green);
    document.getElementById('inv-blue')!.textContent = String(this.inventory.powders.blue);
    document.getElementById('inv-sugarcane')!.textContent = String(this.inventory.sugarcane);
    document.getElementById('inv-marigold')!.textContent = String(this.inventory.marigold);

    document.getElementById('buff-speed')!.textContent = `+${Math.round((this.buffs.moveSpeedMultiplier - 1) * 100)}%`;
    document.getElementById('buff-jump')!.textContent = `+${Math.round((this.buffs.jumpMultiplier - 1) * 100)}%`;
    document.getElementById('buff-string')!.textContent = `+${Math.round((this.buffs.kiteStringStrength - 1) * 100)}%`;
    document.getElementById('muggu-count')!.textContent = `${this.buffs.blessedCourtyards} / ${this.world.courtyards.length}`;
    document.getElementById('npc-trust-total')!.textContent = String(this.saveManager.getTotalTrust());

    const tasks: { label: string; done: boolean }[] = [];
    if (phase === 0) {
      tasks.push(
        { label: 'Gather colored rice powders, sugarcane & marigolds', done: this.inventory.sugarcane + this.inventory.marigold >= 2 },
        { label: 'Draw radial Muggu at courtyards (E)', done: this.buffs.blessedCourtyards >= 2 },
        { label: 'Fill Festival Spirit Meter (100)', done: this.spiritSystem.spirit >= 100 }
      );
    } else if (phase === 1) {
      tasks.push(
        { label: 'Grapple (G) onto rooftops & launch kite (E)', done: this.kitePhysics.cutCount >= 1 || this.kitePhysics.active },
        { label: `Slice rival kites via Kheech/Dheel (${this.kitePhysics.cutCount}/2)`, done: this.kitePhysics.cutCount >= 2 },
        { label: `Collect cut kites on roofs (${this.kitePhysics.collectedCutKites}/2)`, done: this.kitePhysics.collectedCutKites >= 2 }
      );
    } else if (phase === 2) {
      tasks.push(
        { label: 'Cook Pongal Hearth & catch East overflow (E)', done: this.duskArena.pongalCompleted },
        { label: `Vault festival bulls for Golden Ribbons (${this.duskArena.ribbonsCollected}/2)`, done: this.duskArena.ribbonsCollected >= 2 },
        { label: 'Fill Festival Spirit Meter (100)', done: this.spiritSystem.spirit >= 100 }
      );
    } else {
      tasks.push(
        { label: `Burn regret tokens at Bhogi Bonfire (${this.nightFinale.tokensBurned}/${this.nightFinale.totalTokens})`, done: this.nightFinale.tokensBurned >= 2 },
        { label: `Lantern-Kite Glide: Golden Rings (${this.nightFinale.ringsCleared}/${this.nightFinale.ringGoal})`, done: this.nightFinale.ringsCleared >= this.nightFinale.ringGoal },
        { label: `Sky Lanterns released (${this.lanternsLaunched})`, done: this.lanternsLaunched >= 2 }
      );
    }

    this.objectiveListEl.innerHTML = tasks
      .map((t) => `<li class="${t.done ? 'done' : ''}">${t.label}</li>`)
      .join('');
  }

  private refreshSkinsAndLore(): void {
    const allIds = Object.keys(KITE_SKINS) as KiteSkinId[];
    this.skinListEl.innerHTML = '';
    for (const id of allIds) {
      const skin = KITE_SKINS[id];
      const unlocked = this.kitePhysics.unlockedSkins.has(id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `skin-btn ${this.kitePhysics.currentSkinId === id ? 'active' : ''}`;
      btn.disabled = !unlocked;
      btn.innerHTML = `<span>${skin.name}</span><span>${unlocked ? (this.kitePhysics.currentSkinId === id ? 'Equipped' : 'Equip') : 'Cut Rival'}</span>`;
      btn.addEventListener('click', () => {
        this.kitePhysics.setSkin(id);
        this.saveManager.state.equippedSkin = id;
        this.saveManager.save();
        this.refreshSkinsAndLore();
      });
      this.skinListEl.appendChild(btn);
    }

    this.loreListEl.innerHTML = allIds
      .filter((id) => this.kitePhysics.unlockedSkins.has(id))
      .map((id) => `<div class="lore-item">${KITE_SKINS[id].loreNote}</div>`)
      .join('');
  }

  private checkCollectibles(): void {
    const p = this.player.position;
    for (const c of this.world.collectibles) {
      if (c.collected) continue;
      const dx = p.x - c.position.x;
      const dz = p.z - c.position.z;
      const dy = Math.abs(p.y + 0.8 - c.position.y);
      if (dx * dx + dz * dz < 1.35 * 1.35 && dy < 1.45) {
        c.collected = true;
        c.respawnTimer = 24;
        c.mesh.visible = false;

        let colorHex = 0xf4b41a;
        if (c.kind.startsWith('powder_')) {
          const key = c.kind.replace('powder_', '') as PowderColor;
          colorHex = new THREE.Color(POWDER_HEX[key]).getHex();
        } else if (c.kind === 'sugarcane') {
          colorHex = 0x86c949;
        }
        this.world.spawnPickupBurst(c.position, colorHex);
        this.handlePickup(c.kind);
      }
    }

    for (let i = this.kitePhysics.driftingPickups.length - 1; i >= 0; i--) {
      const dk = this.kitePhysics.driftingPickups[i];
      const dx = p.x - dk.position.x;
      const dz = p.z - dk.position.z;
      const dy = Math.abs(p.y + 0.8 - dk.position.y);
      if (dx * dx + dz * dz < 2.2 * 2.2 && dy < 2.5) {
        this.scene.remove(dk.mesh);
        this.scene.remove(dk.beaconRing);
        this.kitePhysics.driftingPickups.splice(i, 1);

        this.kitePhysics.unlockedSkins.add(dk.skinId);
        this.kitePhysics.collectedCutKites++;
        this.saveManager.state.unlockedSkins = Array.from(this.kitePhysics.unlockedSkins);
        this.saveManager.save();

        const skin = KITE_SKINS[dk.skinId];
        this.world.spawnPickupBurst(dk.position, skin.primaryHex);
        this.spiritSystem.addSpirit(30);
        this.showToast(`Claimed fallen ${skin.name} kite! Unlocked skin & Lore Note (+30 Spirit)!`);
      }
    }
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    const phase = this.spiritSystem.phase;

    this.timeManager.update(dt);
    this.renderer.toneMappingExposure = this.timeManager.exposure;
    this.bloomPass.strength = this.timeManager.bloomStrength;
    this.bloomPass.radius = this.timeManager.bloomRadius;
    this.bloomPass.threshold = this.timeManager.bloomThreshold;

    dynamicSoundscape.update(dt);
    this.npcScheduler.update(dt, elapsed);
    this.world.update(dt, elapsed, this.timeManager.nightGlow, this.bonfireLit, phase === 1);
    this.kitePhysics.updateBackground(dt, elapsed, this.world.platforms, phase === 1);
    this.duskArena.update(dt, elapsed, phase === 2, this.player.position, this.camera);
    this.nightFinale.update(dt, elapsed, phase === 3, this.player.position, this.camera);

    if (this.courtyardGrid.active) {
      this.courtyardGrid.updateCamera(dt);
      this.interactPromptEl.classList.add('hidden');
    } else if (this.kitePhysics.active) {
      this.kitePhysics.update(dt, elapsed, this.buffs, this.camera);
      this.interactPromptEl.classList.add('hidden');
    } else if (this.duskArena.pongalActive || this.nightFinale.glideActive || this.nightFinale.cinematicActive) {
      this.interactPromptEl.classList.add('hidden');
    } else {
      this.player.update(dt, this.world.platforms, this.buffs);
      this.player.updateFollowCamera(this.camera, dt);
      this.checkCollectibles();

      this.activeInteractable = this.findClosestInteractable();
      if (this.activeInteractable) {
        this.interactTextEl.textContent = this.activeInteractable.label;
        this.interactPromptEl.classList.remove('hidden');
      } else {
        this.interactPromptEl.classList.add('hidden');
      }
    }

    for (let i = this.skyLanterns.length - 1; i >= 0; i--) {
      const l = this.skyLanterns[i];
      l.life -= dt;
      l.mesh.position.addScaledVector(l.vel, dt);
      l.mesh.position.x += Math.sin(elapsed + i) * 0.4 * dt;
      if (l.life <= 0) {
        this.scene.remove(l.mesh);
        this.skyLanterns.splice(i, 1);
      }
    }

    this.composer.render();
  };
}

new SankrantiGame();
