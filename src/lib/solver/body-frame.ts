import { solverAxes, type Observation } from '../estimation/observation'
import { headingLeanToQuat, rotationFromTwoPairs } from '../math/quaternion'
import { sub, type Vector3 as Point } from '../math/vector'
import { solveHand, type HandSide } from './hand-solver'

function arm(pose: Observation['pose'], handWrist: Point | undefined, side: HandSide, width: number) {
  const i = side === 'left' ? 11 : 12
  const shoulder = pose[i], elbow = pose[i + 2], wrist = pose[i + 4]
  if (!width || !elbow || !wrist || !handWrist) return null
  // Hand depth is relative to the wrist, not to the body.
  return {
    elbow: solverAxes(sub(elbow, shoulder)),
    hand: solverAxes(sub({ ...handWrist, z: wrist.z }, shoulder)),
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

function body({ pose, poseWorld, leftHand, rightHand }: Observation) {
  const left = pose[11],
    right = pose[12]
  if ((left?.visibility ?? 0) < 0.5 || (right?.visibility ?? 0) < 0.5) return null
  const dx = left.x - right.x, dy = right.y - left.y
  const { rotation, cosHeading } = torso(dx, dy, poseWorld)
  // Near profile, unprojecting the shoulder line amplifies even tiny landmark errors.
  const width = Math.hypot(dx, dy) / Math.max(0.5, cosHeading)
  return {
    torso: rotation,
    leftArm: arm(pose, leftHand[0], 'left', width),
    rightArm: arm(pose, rightHand[0], 'right', width),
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
