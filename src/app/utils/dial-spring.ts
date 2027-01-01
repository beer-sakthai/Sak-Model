export interface SpringRotorConfig {
  /** Spring stiffness constant (higher = snappier acceleration toward target stage). */
  stiffness: number;
  /** Viscous damping coefficient (underdamped ~21 yields a refined 3-4% horological overshoot). */
  damping: number;
  /** Rotor rotational inertia mass. */
  mass: number;
  /** Angular position tolerance in degrees to consider the rotor settled. */
  restPositionEpsilon: number;
  /** Angular velocity tolerance in deg/s to consider the rotor settled. */
  restVelocityEpsilon: number;
  /** Degree spacing between audible mechanical bezel detent ticks. */
  detentSpacingDeg: number;
}

export interface SpringRotorState {
  angle: number;
  velocity: number;
  target: number;
  settled: boolean;
  lastDetentIndex: number;
}

export interface SpringRotorStepResult {
  state: SpringRotorState;
  crossedDetents: number[];
}

export const DEFAULT_SPRING_ROTOR_CONFIG: SpringRotorConfig = {
  stiffness: 220,
  damping: 21.5,
  mass: 1.0,
  restPositionEpsilon: 0.05,
  restVelocityEpsilon: 0.12,
  detentSpacingDeg: 30,
};

export function createSpringRotorState(
  initialAngle = 0,
  detentSpacingDeg = DEFAULT_SPRING_ROTOR_CONFIG.detentSpacingDeg
): SpringRotorState {
  const safeAngle = Number.isFinite(initialAngle) ? initialAngle : 0;
  return {
    angle: safeAngle,
    velocity: 0,
    target: safeAngle,
    settled: true,
    lastDetentIndex: Math.round(safeAngle / detentSpacingDeg),
  };
}

/**
 * Sets a new target angle while preserving the rotor's live angular velocity,
 * so rapid stage switching blends smoothly without abrupt velocity resets.
 */
export function retargetSpringRotor(
  state: SpringRotorState,
  newTargetAngle: number,
  impulseVelocity = 0
): SpringRotorState {
  const safeTarget = Number.isFinite(newTargetAngle) ? newTargetAngle : state.target;
  const isAlreadyAtRest =
    Math.abs(safeTarget - state.angle) < DEFAULT_SPRING_ROTOR_CONFIG.restPositionEpsilon &&
    Math.abs(state.velocity + impulseVelocity) < DEFAULT_SPRING_ROTOR_CONFIG.restVelocityEpsilon;

  return {
    ...state,
    target: safeTarget,
    velocity: state.velocity + impulseVelocity,
    settled: isAlreadyAtRest,
  };
}

/**
 * Advances the damped harmonic oscillator by `dtSec` using fixed-size sub-steps
 * for numerical stability across variable monitor refresh rates (60Hz / 120Hz / tab resume).
 */
export function stepSpringRotor(
  state: SpringRotorState,
  dtSec: number,
  config: SpringRotorConfig = DEFAULT_SPRING_ROTOR_CONFIG
): SpringRotorStepResult {
  if (state.settled) {
    return { state, crossedDetents: [] };
  }

  const clampedDt = Math.min(0.05, Math.max(0, Number.isFinite(dtSec) ? dtSec : 0));
  if (clampedDt === 0) {
    return { state, crossedDetents: [] };
  }

  const maxSubStep = 0.008;
  const subSteps = Math.max(1, Math.ceil(clampedDt / maxSubStep));
  const h = clampedDt / subSteps;

  let angle = state.angle;
  let velocity = state.velocity;
  let lastDetentIndex = state.lastDetentIndex;
  const crossedDetents: number[] = [];

  for (let i = 0; i < subSteps; i += 1) {
    const displacement = angle - state.target;
    const springForce = -config.stiffness * displacement;
    const dampingForce = -config.damping * velocity;
    const acceleration = (springForce + dampingForce) / config.mass;

    velocity += acceleration * h;
    angle += velocity * h;

    const currentDetentIndex = Math.round(angle / config.detentSpacingDeg);
    if (currentDetentIndex !== lastDetentIndex) {
      crossedDetents.push(currentDetentIndex);
      lastDetentIndex = currentDetentIndex;
    }
  }

  const isSettled =
    Math.abs(angle - state.target) <= config.restPositionEpsilon &&
    Math.abs(velocity) <= config.restVelocityEpsilon;

  if (isSettled) {
    angle = state.target;
    velocity = 0;
  }

  return {
    state: {
      angle: Number(angle.toFixed(3)),
      velocity: Number(velocity.toFixed(3)),
      target: state.target,
      settled: isSettled,
      lastDetentIndex,
    },
    crossedDetents,
  };
}

/**
 * Builds a subtle SVG arc path trailing behind the rotating dial needle,
 * scaled proportionally to angular velocity for tactile kinetic presence.
 */
export function computeRotorTrailArcPath(
  cx: number,
  cy: number,
  radius: number,
  currentAngleDeg: number,
  velocityDegPerSec: number
): { path: string; opacity: number } {
  const speed = Math.abs(velocityDegPerSec);
  if (speed < 18) {
    return { path: "", opacity: 0 };
  }

  const sweepDeg = Math.min(46, Math.max(4, speed * 0.065));
  const direction = velocityDegPerSec >= 0 ? 1 : -1;
  // Convert clock-angle (0 deg = 12 o'clock) into standard Cartesian radians
  const tipRad = ((currentAngleDeg - 90) * Math.PI) / 180;
  const tailRad = ((currentAngleDeg - direction * sweepDeg - 90) * Math.PI) / 180;

  const x1 = Number((cx + radius * Math.cos(tailRad)).toFixed(1));
  const y1 = Number((cy + radius * Math.sin(tailRad)).toFixed(1));
  const x2 = Number((cx + radius * Math.cos(tipRad)).toFixed(1));
  const y2 = Number((cy + radius * Math.sin(tipRad)).toFixed(1));

  const sweepFlag = direction > 0 ? 1 : 0;
  const opacity = Number(Math.min(0.62, (speed / 520) * 0.62).toFixed(2));

  return {
    path: `M ${x1} ${y1} A ${radius} ${radius} 0 0 ${sweepFlag} ${x2} ${y2}`,
    opacity,
  };
}
