import { BTN } from '../../../shared/constants';

/** A jump that was pressed a moment too early, while still in the air, is made as soon as the feet are down. */
export class Leap {
  private left = 0;
  /** The buttons of this tick, with the jump that is still owed. */
  add(b: number) { if (b & BTN.jump) this.left = 6; else if (this.left > 0 && --this.left) b |= BTN.jump; return b; }
  /** After the tick. Only leaving the ground settles it: in the air it has to wait. */
  done(wasUp: boolean, up: boolean, b: number) { if (!wasUp && up && b & BTN.jump) this.left = 0; }
}
