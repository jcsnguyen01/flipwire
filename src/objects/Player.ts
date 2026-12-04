import Phaser from 'phaser';
import { PLAYER } from '../config';

// The runner. It is a physics sprite: Phaser moves it with gravity and
// stops it when it hits a platform.
//
// It sends out 'flip' and 'land' events, so the scene can add dust and
// sounds. (Events let objects announce things without needing to
// know who is listening.)
export class Player extends Phaser.Physics.Arcade.Sprite {
  // 1 = gravity pulls down (on the floor), -1 = pulls up (on the ceiling)
  private gravityDir: 1 | -1 = 1;
  // Time of the last tap that couldn't flip yet (used for input buffering)
  private pendingFlipAt = -Infinity;
  private wasGrounded = false;
  private baseScale = 1; // normal size, so the squash animation knows what to return to
  // True while the runner is in a no-flip zone (the scene sets it every frame).
  flipLocked = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'player');
    // The texture is drawn big for sharpness; shrink it to exactly PLAYER.size.
    this.setDisplaySize(PLAYER.size, PLAYER.size);
    this.baseScale = this.scaleX;
    scene.add.existing(this); // show it
    scene.physics.add.existing(this); // give it a physics body
    this.arcadeBody.setGravityY(PLAYER.gravity * this.gravityDir);
  }

  private get arcadeBody(): Phaser.Physics.Arcade.Body {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  // Which way gravity pulls: 1 = down, -1 = up.
  get direction(): 1 | -1 {
    return this.gravityDir;
  }

  // True when standing on whatever surface gravity is pulling us toward.
  get isGrounded(): boolean {
    const b = this.arcadeBody;
    return this.gravityDir === 1
      ? b.blocked.down || b.touching.down
      : b.blocked.up || b.touching.up;
  }

  // Called when the player taps. You can only flip while standing on
  // something; that rule is what makes the game a skill test.
  requestFlip(): void {
    if (this.flipLocked) {
      this.emit('locked'); // in a no-flip zone: the tap does nothing (the scene shows why)
      return;
    }
    if (this.isGrounded) {
      this.flip();
    } else {
      // Remember the tap; if we land very soon, flip then.
      this.pendingFlipAt = this.scene.time.now;
    }
  }

  // Move forward at the world's speed. If something knocked us back
  // (we hit the side of a platform), add a little extra speed to catch up
  // to our normal spot, `homeX`. If a wall is still in the way, the physics
  // engine stops us, the screen keeps scrolling, and we drift toward the
  // left edge (where it's game over).
  run(speed: number, homeX: number): void {
    const catchUp = Phaser.Math.Clamp((homeX - this.x) * 4, -speed * 0.5, speed * 0.6);
    this.arcadeBody.setVelocityX(speed + catchUp);
  }

  // Run every frame by the scene.
  update(): void {
    const grounded = this.isGrounded;
    if (grounded && !this.wasGrounded) this.emit('land');
    this.wasGrounded = grounded;

    const buffered = this.scene.time.now - this.pendingFlipAt <= PLAYER.flipBufferMs;
    if (buffered && grounded && !this.flipLocked) this.flip();
    if (this.flipLocked) this.pendingFlipAt = -Infinity; // a tap saved from before the zone doesn't count inside it
  }

  private flip(): void {
    this.pendingFlipAt = -Infinity;
    this.gravityDir = this.gravityDir === 1 ? -1 : 1;
    this.arcadeBody.setGravityY(PLAYER.gravity * this.gravityDir);
    this.setFlipY(this.gravityDir === -1); // draw it upside down on the ceiling
    this.emit('flip', this.gravityDir === -1); // true = heading up to the ceiling

    // A quick squash-and-stretch so the flip feels punchy.
    this.scene.tweens.add({
      targets: this,
      scaleX: this.baseScale * 0.75,
      scaleY: this.baseScale * 1.25,
      duration: 70,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }
}
