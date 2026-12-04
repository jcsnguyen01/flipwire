import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, PLAYER, SOUND, SPEED, THEMES } from '../config';
import { scoreAt, speedAt } from '../level/difficulty';
import { motionOffset, type Motion } from '../level/LevelGenerator';
import { Random } from '../level/Random';
import { Player } from '../objects/Player';
import { PlatformSpawner } from '../objects/Platforms';
import { IMAGE_SCALE, setupCamera, textStyle } from '../utils/display';
import { music } from '../utils/music';
import { sfx } from '../utils/sfx';
import { loadHighScore, saveHighScore } from '../utils/storage';
import { themeAtX, themeIndexAtScore } from '../utils/theme';
import { makeTextures } from '../utils/textures';
import type { GameOverData } from './GameOverScene';

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;

// A "scene" is one screen of the game. This one is the gameplay.
//
// HOW THE SCROLLING WORKS
// The runner really does move right through a long world, and the camera
// slides right at a steady speed to follow. Platforms never move; they
// just sit there in the world. (Still objects are the most reliable kind
// for the physics engine.)
export class GameScene extends Phaser.Scene {
  private player!: Player;
  private platforms!: Phaser.Physics.Arcade.StaticGroup;
  private hazards!: Phaser.Physics.Arcade.StaticGroup; // spikes and gates
  private spawner!: PlatformSpawner;
  private background!: Phaser.GameObjects.TileSprite;
  private scoreText!: Phaser.GameObjects.Text;
  private bestText!: Phaser.GameObjects.Text;
  private trail!: Emitter;
  private dustUp!: Emitter; // dust kicked up off a floor
  private dustDown!: Emitter; // dust kicked down off a ceiling
  private crashBurst!: Emitter;
  private pauseHit!: Phaser.GameObjects.Zone; // the pause button's tap area
  private speed = SPEED.start;
  private seed = 0; // the number this run's level is built from
  private score = 0;
  private bestScore = 0;
  private passedBest = false; // already celebrated beating the best this run?
  private isDead = false;
  private world = 0; // which theme (THEMES) the runner is in
  private runTime = 0; // seconds of play this run (stops while paused), for crumble timers

  constructor() {
    super('Game');
  }

  create(): void {
    makeTextures(this);
    setupCamera(this).setScroll(0, 0);

    // Reset everything (this runs again on every restart).
    this.speed = SPEED.start;
    this.seed = Random.newSeed(); // a new level every run (a Daily Challenge would pick a fixed one)
    this.score = 0;
    this.bestScore = loadHighScore();
    this.passedBest = false;
    this.isDead = false;
    this.runTime = 0;
    this.physics.resume();

    // Dotted background. setScrollFactor(0) pins it to the screen; we slide
    // its pattern ourselves in update() at a slower rate (a "parallax"
    // effect that makes it look far away).
    this.background = this.add
      .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'bgdot')
      .setTileScale(IMAGE_SCALE)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(-3); // the very back

    // Start in the first world's colors.
    this.world = 0;
    this.setSky(THEMES[0].background, THEMES[0].backgroundDot);

    // "Static" bodies never move; perfect for platforms.
    this.platforms = this.physics.add.staticGroup();
    this.hazards = this.physics.add.staticGroup();
    this.spawner = new PlatformSpawner(this, this.platforms, this.hazards, this.seed);
    this.spawner.fillUpTo(GAME_WIDTH);

    // Start the runner standing on the first floor.
    this.player = new Player(this, PLAYER.x, this.spawner.startSurfaceY - PLAYER.size / 2);
    this.physics.add.collider(this.player, this.platforms); // solid: you stand on them
    this.physics.add.overlap(this.player, this.hazards, () => this.die()); // deadly: touching = game over

    this.createEffects();

    // Controls: tap anywhere (phone) or Space (laptop). A tap on the pause
    // button pauses instead of flipping.
    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!over.includes(this.pauseHit)) this.handleTap();
    });
    this.input.keyboard?.on('keydown-SPACE', () => this.handleTap());
    this.input.keyboard?.on('keydown-M', () => sfx.toggleMute()); // mute shortcut on a laptop
    this.input.keyboard?.on('keydown-P', () => this.pause());
    this.input.keyboard?.on('keydown-ESC', () => this.pause());

    // AUTO-PAUSE: if you switch apps, lock the phone, change tabs or click
    // into another window, pause, so you never come back to a crash.
    // ("hidden" and "blur" are Phaser's names for those browser events.)
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.pause, this);
    this.game.events.on(Phaser.Core.Events.BLUR, this.pause, this);
    // Stop listening when this run ends, or every restart would add more listeners.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, this.pause, this);
      this.game.events.off(Phaser.Core.Events.BLUR, this.pause, this);
      this.events.off(Phaser.Scenes.Events.RESUME, music.resume, music);
    });

    // MUSIC: starts with the run, and carries on after a pause (after the
    // pause screen's 3-2-1 countdown, which is when this scene "resumes").
    music.start();
    this.events.on(Phaser.Scenes.Events.RESUME, music.resume, music);

    // Score (top left) and best score (top right). setScrollFactor(0)
    // pins them to the screen so they don't scroll away with the world.
    this.scoreText = this.add
      .text(24, 16, '0', textStyle(28, COLORS.text, true))
      .setScrollFactor(0)
      .setDepth(10);
    this.bestText = this.add
      .text(GAME_WIDTH - 72, 22, `BEST ${this.bestScore}`, textStyle(18, COLORS.textDim, true))
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(10);

    this.makePauseButton(GAME_WIDTH - 34, 33);
  }

  // Two bars in the top-right corner. The tap area is a bit bigger than
  // the icon, so it's easy to hit, but small enough not to steal flips.
  private makePauseButton(x: number, y: number): void {
    const icon = this.add.graphics({ x, y }).setScrollFactor(0).setDepth(10);
    icon.fillStyle(0xe8ecff, 0.85);
    icon.fillRoundedRect(-9, -11, 6, 22, 2);
    icon.fillRoundedRect(3, -11, 6, 22, 2);
    this.pauseHit = this.add.zone(x, y, 60, 54).setScrollFactor(0).setInteractive({ useHandCursor: true });
    this.pauseHit.on('pointerdown', () => this.pause());
  }

  // Freeze this scene exactly as it is and show the pause screen on top.
  private pause(): void {
    // Not while crashed, and not twice (a paused scene isn't "active").
    if (this.isDead || !this.scene.isActive()) return;
    this.scene.pause();
    music.pause();
    this.scene.launch('Pause');
  }

  // PARTICLES: lots of tiny short-lived images that fly out and fade.
  // An "emitter" is the thing that spits them out. We make them once here
  // and trigger them when something happens.
  private createEffects(): void {
    // Trail: a faint stream of yellow squares left behind the runner.
    // They stay where they were dropped while the runner moves on, so
    // they stretch out behind it like a comet tail.
    this.trail = this.add.particles(0, 0, 'spark', {
      lifespan: 260,
      frequency: 24, // one every 24 milliseconds
      scale: { start: IMAGE_SCALE * 1.8, end: 0 },
      alpha: { start: 0.55, end: 0 },
      tint: COLORS.player,
    });
    this.trail.startFollow(this.player).setDepth(-1); // depth -1 = drawn behind the runner

    // Landing dust: a small cyan puff. Phaser angles: 270 = straight up, 90 = straight down.
    const dust = {
      emitting: false, // only when we call explode()
      lifespan: 320,
      speed: { min: 40, max: 160 },
      scale: { start: IMAGE_SCALE * 0.8, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: COLORS.platformEdge,
    };
    this.dustUp = this.add.particles(0, 0, 'spark', { ...dust, angle: { min: 200, max: 340 } });
    this.dustDown = this.add.particles(0, 0, 'spark', { ...dust, angle: { min: 20, max: 160 } });

    this.player.on('flip', (goingUp: boolean) => sfx.flip(goingUp));

    // Tapped inside a no-flip zone: a dull "bonk", and the zone flickers.
    this.player.on('locked', () => {
      sfx.locked();
      const zone = this.spawner.noFlipZoneAt(this.player.x);
      if (zone) this.tweens.add({ targets: zone.look, alpha: 0.35, duration: 70, yoyo: true });
    });

    this.player.on('land', () => {
      sfx.land();
      const dir = this.player.direction; // 1 = on a floor, -1 = on a ceiling
      const feetY = this.player.y + (dir * PLAYER.size) / 2;
      const dustColor = themeAtX(this.player.x).platformEdge; // dust matches the world's platforms
      this.dustUp.particleTint = this.dustDown.particleTint = dustColor;
      (dir === 1 ? this.dustUp : this.dustDown).explode(6, this.player.x, feetY);
    });

    // Crash: a burst of yellow and pink in every direction.
    this.crashBurst = this.add.particles(0, 0, 'spark', {
      emitting: false,
      lifespan: 600,
      speed: { min: 80, max: 340 },
      scale: { start: IMAGE_SCALE * 1.4, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [COLORS.player, COLORS.danger],
    });
    this.crashBurst.setDepth(5);
  }

  // Phaser calls this about 60 times a second. `delta` is the time
  // since the last call in milliseconds; we use it so the speed is the
  // same on slow and fast phones.
  update(_time: number, delta: number): void {
    if (this.isDead) return;
    const seconds = delta / 1000;
    this.runTime += seconds;

    // Speed depends on how far we've scrolled (see level/difficulty.ts).
    const cam = this.cameras.main;
    this.speed = speedAt(cam.scrollX);
    cam.scrollX += this.speed * seconds;

    // Score = distance travelled. Only redraw the text when the number changes.
    const newScore = scoreAt(cam.scrollX);
    if (newScore !== this.score) {
      // Crossed into a new hundred? Little "ding".
      if (Math.floor(newScore / SOUND.milestoneEvery) > Math.floor(this.score / SOUND.milestoneEvery)) {
        sfx.milestone();
      }
      // Just beat your best? Celebrate once, right when it happens.
      if (!this.passedBest && this.bestScore > 0 && newScore > this.bestScore) {
        this.passedBest = true;
        sfx.newBest();
        this.bestText.setText('NEW BEST!').setColor(COLORS.textAccent);
      }
      this.score = newScore;
      this.scoreText.setText(String(this.score));

      // Crossed into the next world?
      const world = themeIndexAtScore(newScore);
      if (world !== this.world) this.enterWorld(world);
    }
    this.background.tilePositionX = cam.scrollX * 0.3;
    music.setSpeed(this.speed); // the music's tempo follows the runner
    this.moveMovingPlatforms(cam.scrollX);
    this.updateCrumbling();

    this.player.run(this.speed, cam.scrollX + PLAYER.x);
    this.player.flipLocked = !!this.spawner.noFlipZoneAt(this.player.x); // in a no-flip zone?
    this.player.update();

    this.spawner.fillUpTo(cam.scrollX + GAME_WIDTH);
    this.spawner.removeBehind(cam.scrollX);

    // Game over checks: fell off the top or bottom, or got pushed off the left.
    const margin = PLAYER.size;
    const fellOff = this.player.y > GAME_HEIGHT + margin || this.player.y < -margin;
    const pushedOff = this.player.x < cam.scrollX - margin / 2;
    if (fellOff || pushedOff) this.die();
  }

  // Slide each lift and gate to its height for this scroll position.
  // If the runner is standing on a lift, it moves with it (like standing in
  // a lift), instead of floating off when it goes down.
  private moveMovingPlatforms(cameraX: number): void {
    const p = this.player;
    for (const obj of this.spawner.moving) {
      const motion = obj.getData('motion') as Motion;
      const newY = (obj.getData('baseY') as number) + motionOffset(motion, cameraX) + obj.height / 2; // positioned by their center
      const dy = newY - obj.y;
      if (dy === 0) continue;

      const isLift = obj.getData('kind') === 'platform';
      const standingOnIt = isLift && this.isStandingOn(obj);

      obj.y = newY;
      (obj.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject(); // move its physics box too
      const skin = obj.getData('skin') as Phaser.GameObjects.Graphics | undefined;
      if (skin) skin.y = newY; // a gate's drawing follows its deadly zone
      if (standingOnIt) p.y += dy;
    }
  }

  // Is the runner standing on this right now (touching its surface, between its ends)?
  private isStandingOn(obj: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Zone): boolean {
    const p = this.player;
    const body = p.body as Phaser.Physics.Arcade.Body; // measure the physics box, not the drawing
    const left = obj.x - obj.width / 2;
    const top = obj.y - obj.height / 2;
    const bottom = obj.y + obj.height / 2;
    const surfaceGap = p.direction === 1 ? Math.abs(body.bottom - top) : Math.abs(body.top - bottom);
    return body.right > left && body.left < left + obj.width && surfaceGap < 3;
  }

  // CRUMBLING PLATFORMS: the first time the runner lands on one, its timer
  // starts. It shakes (harder and harder), then stops being solid and
  // falls away. (The test robot uses the same timer: see simulate.ts.)
  private updateCrumbling(): void {
    for (const rect of this.spawner.crumbling) {
      if (rect.getData('fallen')) continue;
      const crumbleSec = rect.getData('crumbleSec') as number;
      let touchedAt = rect.getData('touchedAt') as number | undefined;
      if (touchedAt === undefined) {
        if (!this.player.isGrounded || !this.isStandingOn(rect)) continue;
        touchedAt = this.runTime;
        rect.setData('touchedAt', touchedAt);
        sfx.crack();
      }
      const cracks = rect.getData('decor') as Phaser.GameObjects.Graphics;
      const homeX = rect.getData('homeX') as number;
      const left = touchedAt + crumbleSec - this.runTime; // seconds until it falls

      if (left > 0) {
        // Shake, harder as time runs out. Only the drawing moves: its solid
        // box stays put (static bodies only move when told to).
        const jitter = Math.sin(this.runTime * 70) * (1 + 3 * (1 - left / crumbleSec));
        rect.x = homeX + jitter;
        cracks.x = homeX - rect.width / 2 + jitter;
        continue;
      }

      // Time's up: no longer solid, and it drops away from the runner's side.
      rect.setData('fallen', true);
      this.physics.world.disable(rect);
      sfx.crumble();
      const away = rect.getData('lane') === 'bottom' ? 1 : -1; // floors fall down, ceilings fall up
      this.tweens.add({ targets: [rect, cracks], y: `+=${away * 180}`, alpha: 0, duration: 500, ease: 'Quad.easeIn' });
    }
  }

  // Fade the background into the new world's colors and flash its name.
  // (The platforms ahead were already built in the new colors, so you saw
  // the new world coming.)
  private enterWorld(index: number): void {
    const from = THEMES[this.world];
    const to = THEMES[index];
    this.world = index;
    music.setWorld(index); // each world has its own chords

    // A "counter" tween just counts 0 to 100 smoothly; each step we mix
    // the old and new colors by that much.
    const mix = (a: number, b: number, t: number) => {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.ValueToColor(a),
        Phaser.Display.Color.ValueToColor(b),
        100,
        t,
      );
      return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
    };
    this.tweens.addCounter({
      from: 0,
      to: 100,
      duration: 1200,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 100;
        this.setSky(mix(from.background, to.background, t), mix(from.backgroundDot, to.backgroundDot, t));
      },
    });

    // The world's name, big and faint in the middle of the sky. It sits
    // BEHIND the platforms and spikes (depth -1.5), so it never hides them.
    const banner = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2, to.name, textStyle(56, COLORS.text, true))
      .setOrigin(0.5)
      .setLetterSpacing(18)
      .setScrollFactor(0)
      .setDepth(-1.5)
      .setAlpha(0);
    this.tweens.chain({
      targets: banner,
      tweens: [
        { alpha: 0.35, duration: 400 },
        { alpha: 0.35, duration: 1000 }, // hold
        { alpha: 0, duration: 700, onComplete: () => banner.destroy() },
      ],
    });
  }

  // The sky: the game's background color, its scrolling dots, and the
  // page around the game (the bars at the sides of wide phone screens).
  private setSky(color: number, dots: number): void {
    this.cameras.main.setBackgroundColor(color);
    this.background.setTint(dots);
    const css = '#' + color.toString(16).padStart(6, '0');
    document.documentElement.style.background = css;
    document.body.style.background = css;
  }

  private handleTap(): void {
    if (this.isDead) return;
    this.player.requestFlip();
  }

  private die(): void {
    if (this.isDead) return; // already crashed (spikes can report a touch more than once)
    this.isDead = true;
    music.stop();
    this.physics.pause(); // freeze everything
    this.trail.stop();
    this.player.setTint(COLORS.danger);
    this.cameras.main.shake(200, 0.01);
    this.cameras.main.flash(150, 255, 92, 122);
    sfx.crash();
    navigator.vibrate?.(60); // a short buzz (Android phones only; iPhone browsers ignore it)

    // Burst from where you crashed. If you fell off the top or bottom,
    // burst from the edge of the screen so you can see it.
    const cam = this.cameras.main;
    const burstX = Math.max(this.player.x, cam.scrollX + 8);
    const burstY = Phaser.Math.Clamp(this.player.y, 8, GAME_HEIGHT - 8);
    this.crashBurst.explode(18, burstX, burstY);

    // New high score? Save it right away (so it's safe even if the app closes).
    const isNewBest = this.score > this.bestScore;
    if (isNewBest) {
      this.bestScore = this.score;
      saveHighScore(this.score);
    }

    // After a short beat (so you see the crash), show the game over screen
    // on top of this one. `launch` runs it alongside this scene.
    const data: GameOverData = { score: this.score, best: this.bestScore, isNewBest };
    this.time.delayedCall(450, () => this.scene.launch('GameOver', data));
  }
}
