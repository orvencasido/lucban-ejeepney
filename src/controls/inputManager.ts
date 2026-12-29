import type { DrivingInput } from '../vehicle/drivingPhysics';

export interface InputActions {
  onCycleCamera: () => void;
  onToggleMap: () => void;
  onCycleTime: () => void;
  onCycleLivery: () => void;
  onTogglePahiyas: () => void;
  onFirstInteraction: () => void;
}

export class InputManager {
  private readonly keys = new Set<string>();

  // Touch / mobile state
  private touchThrottle = 0;
  private touchBrake = 0;
  private touchSteer = 0;
  private touchHandbrake = false;
  private touchHorn = false;

  private steerLeftHeld = false;
  private steerRightHeld = false;
  private steerDragValue: number | null = null;
  private steerPointerId: number | null = null;

  private readonly actions: InputActions;

  constructor(actions: InputActions) {
    this.actions = actions;
    this.bindKeyboard();
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      this.actions.onFirstInteraction();
      const code = e.code;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }

      if (!this.keys.has(code)) {
        if (code === 'KeyC') this.actions.onCycleCamera();
        if (code === 'KeyM') this.actions.onToggleMap();
        if (code === 'KeyL') this.actions.onCycleTime();
        if (code === 'KeyV') this.actions.onCycleLivery();
        if (code === 'KeyP') this.actions.onTogglePahiyas();
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.resetTouch();
    });
  }

  bindMobileControls(elements: {
    steerPad: HTMLElement;
    steerThumb: HTMLElement;
    steerLeftBtn: HTMLElement;
    steerRightBtn: HTMLElement;
    gasBtn: HTMLElement;
    brakeBtn: HTMLElement;
    driftBtn: HTMLElement;
    hornBtn: HTMLElement;
  }): void {
    const {
      steerPad,
      steerThumb,
      steerLeftBtn,
      steerRightBtn,
      gasBtn,
      brakeBtn,
      driftBtn,
      hornBtn,
    } = elements;

    const updateSteerVisual = (val: number) => {
      const clamped = Math.max(-1, Math.min(1, val));
      steerThumb.style.transform = `translateX(${clamped * 34}px)`;
      steerLeftBtn.classList.toggle('is-active', clamped < -0.15);
      steerRightBtn.classList.toggle('is-active', clamped > 0.15);
    };

    const computePadSteer = (clientX: number) => {
      const rect = steerPad.getBoundingClientRect();
      const norm = ((clientX - rect.left) / rect.width) * 2 - 1;
      return Math.max(-1, Math.min(1, norm * 1.25));
    };

    // Unified smooth drag + tap steering pad (works seamlessly in vertical portrait grip)
    steerPad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.actions.onFirstInteraction();
      steerPad.setPointerCapture(e.pointerId);
      this.steerPointerId = e.pointerId;
      this.steerDragValue = computePadSteer(e.clientX);
      this.touchSteer = this.steerDragValue;
      updateSteerVisual(this.touchSteer);
    });

    steerPad.addEventListener('pointermove', (e) => {
      if (this.steerPointerId !== e.pointerId) return;
      e.preventDefault();
      this.steerDragValue = computePadSteer(e.clientX);
      this.touchSteer = this.steerDragValue;
      updateSteerVisual(this.touchSteer);
    });

    const releaseSteer = (e: PointerEvent) => {
      if (this.steerPointerId !== e.pointerId) return;
      this.steerPointerId = null;
      this.steerDragValue = null;
      this.touchSteer = 0;
      updateSteerVisual(0);
    };
    steerPad.addEventListener('pointerup', releaseSteer);
    steerPad.addEventListener('pointercancel', releaseSteer);

    // Helper for multi-touch hold buttons (Gas, Brake/Rev, Drift, Horn)
    const bindHold = (
      el: HTMLElement,
      onChange: (pressed: boolean) => void
    ) => {
      let activeId: number | null = null;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.actions.onFirstInteraction();
        el.setPointerCapture(e.pointerId);
        activeId = e.pointerId;
        el.classList.add('is-active');
        onChange(true);
      });
      const end = (e: PointerEvent) => {
        if (activeId !== e.pointerId) return;
        activeId = null;
        el.classList.remove('is-active');
        onChange(false);
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    };

    bindHold(gasBtn, (pressed) => {
      this.touchThrottle = pressed ? 1 : 0;
    });
    bindHold(brakeBtn, (pressed) => {
      this.touchBrake = pressed ? 1 : 0;
    });
    bindHold(driftBtn, (pressed) => {
      this.touchHandbrake = pressed;
    });
    bindHold(hornBtn, (pressed) => {
      this.touchHorn = pressed;
    });
  }

  private resetTouch(): void {
    this.touchThrottle = 0;
    this.touchBrake = 0;
    this.touchSteer = 0;
    this.touchHandbrake = false;
    this.touchHorn = false;
    this.steerLeftHeld = false;
    this.steerRightHeld = false;
    this.steerDragValue = null;
    this.steerPointerId = null;
  }

  getDrivingInput(): DrivingInput & { horn: boolean } {
    const kbThrottle =
      this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const kbBrake =
      this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;

    let kbSteer = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbSteer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbSteer += 1;

    const buttonSteer = (this.steerRightHeld ? 1 : 0) - (this.steerLeftHeld ? 1 : 0);
    const activeTouchSteer = this.steerDragValue !== null ? this.steerDragValue : buttonSteer;
    const steer = kbSteer !== 0 ? kbSteer : activeTouchSteer;

    return {
      throttle: Math.max(kbThrottle, this.touchThrottle),
      brake: Math.max(kbBrake, this.touchBrake),
      steer,
      handbrake: this.keys.has('Space') || this.touchHandbrake,
      horn: this.keys.has('KeyH') || this.touchHorn,
    };
  }
}
