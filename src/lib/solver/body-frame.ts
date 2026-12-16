import { solverAxes, type Observation } from '../estimation/observation'
import { headingLeanToQuat, rotationFromTwoPairs } from '../math/quaternion'
import { sub, type Vector3 as Point } from '../math/vector'
import { solveHand, type HandSide } from './hand-solver'

function arm({ pose, source, leftHand, rightHand }: Observation, side: HandSide, width: number) {
  const i = side === 'left' ? 11 : 12
  const shoulder = pose[i], elbow = pose[i + 2], wrist = pose[i + 4]
  // Close-up recordings put visible wrists as low as 0.17 and cropped elbows at 0.43.
  if (!width || (elbow?.visibility ?? 0) < 0.4 || (wrist?.visibility ?? 0) < 0.15) return null
  const halfWidth = source.width / source.height / 2
  const inFrame = (p: Point) => Math.abs(p.x) <= halfWidth && Math.abs(p.y) <= 0.5
  if (!inFrame(wrist)) return null
  if (Math.abs(elbow.x) > halfWidth || elbow.y > 0.5) return null
  // A raised hand can leave the elbow below a chest-up crop, but still within upper-arm reach.
  if (elbow.y < -0.5 && Math.hypot(elbow.x - shoulder.x, elbow.y - shoulder.y) > width) return null
  const handWrist = (side === 'left' ? leftHand : rightHand)[0]
  // Hand depth is relative to the wrist, not to the body.
  return {
    elbow: solverAxes(sub(elbow, shoulder)),
    hand: solverAxes(sub(handWrist && inFrame(handWrist) ? { ...handWrist, z: wrist.z } : wrist, shoulder)),
    width,
    visibility: shoulder.visibility!,
  }
}

export type ArmMeasurement = NonNullable<ReturnType<typeof arm>>

function trackedTorso(heading: number, lean: number) {
  return Math.abs(lean) > 0.5 || Math.abs(heading) >= Math.PI / 2 ? null : headingLeanToQuat(heading, lean)
}

function torso(dx: number, dy: number, poseWorld: Observation['poseWorld']) {
  const left = poseWorld[11], right = poseWorld[12]
  if (!left || !right) return { rotation: trackedTorso(0, Math.atan2(dy, Math.abs(dx))), cosHeading: 1 }

  const line = sub(left, right)
  const heading = Math.atan2(line.z, line.x)
  const worldLean = Math.atan2(line.y, Math.hypot(line.x, line.z))
  const cosHeading = Math.cos(heading)
  const imageLean = Math.atan2(dy * Math.abs(cosHeading), Math.abs(dx))
  const span = Math.hypot(dx, dy)
  // Near profile or when the cues disagree on shoulder order, the image slope is unreliable.
  const weight = span ? Math.max(0, cosHeading * dx / span) ** 2 : 0
  return { rotation: trackedTorso(heading, weight * imageLean + (1 - weight) * worldLean), cosHeading }
}

function body(obs: Observation) {
  const { pose, poseWorld } = obs
  const left = pose[11],
    right = pose[12]
  if ((left?.visibility ?? 0) < 0.5 || (right?.visibility ?? 0) < 0.5) return null
  const dx = left.x - right.x, dy = right.y - left.y
  const { rotation, cosHeading } = torso(dx, dy, poseWorld)
  // Near profile, unprojecting the shoulder line amplifies even tiny landmark errors.
  const width = Math.hypot(dx, dy) / Math.max(0.5, cosHeading)
  return {
    torso: rotation,
    leftArm: arm(obs, 'left', width),
    rightArm: arm(obs, 'right', width),
  }
}

function hand(points: Observation['leftHand'], side: HandSide) {
  if (points.length < 21) return null
  const { wristFrame, ...fingers } = solveHand(points, side)!
  const wrist =
    wristFrame &&
    rotationFromTwoPairs(
      { x: side === 'left' ? -1 : 1, y: 0, z: 0 },
      { x: 0, y: -1, z: 0 },
      wristFrame.handAxis,
      wristFrame.palmNormal,
    )
  return { fingers, wrist }
}

export function solveBodyFrame(obs: Observation) {
  return {
    body: body(obs),
    leftHand: hand(obs.leftHand, 'left'),
    rightHand: hand(obs.rightHand, 'right'),
  }
}

export type BodyFrame = ReturnType<typeof solveBodyFrame>
