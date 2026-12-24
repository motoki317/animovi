// Both panes share a mid-shoulder origin and a shoulder width of 1, so that a
// scale or origin offset cannot look like a rotation error.

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface SkeletonPoint {
  /** Mid-shoulder origin, in shoulder widths. */
  position: Vec3
  /** False when the MediaPipe visibility is below the threshold in skeleton-builder.ts. */
  visible: boolean
}

export interface SkeletonAxes {
  /** Key into Skeleton.points. */
  point: string
  /** Radians, ZYX order, in the bone's local frame. */
  rotation: Vec3
}

export interface Skeleton {
  points: Record<string, SkeletonPoint>
  /** Empty on the raw side. */
  axes: SkeletonAxes[]
}

export const HAND_SIDES = ['left', 'right'] as const

export const HAND_WRIST_INDEX = 0
export const HAND_MIDDLE_MCP_INDEX = 9

// Each row pairs a MediaPipe landmark index with its VRM bone suffix.
// VRM has no fingertip bones, so tips use the corresponding distal bones.
const FINGER_CHAINS = [
  [
    ['ThumbCMC', 1, 'ThumbMetacarpal'],
    ['ThumbMCP', 2, 'ThumbProximal'],
    ['ThumbIP', 3, 'ThumbDistal'],
    ['ThumbTip', 4, 'ThumbDistal'],
  ],
  [
    ['IndexMCP', 5, 'IndexProximal'],
    ['IndexPIP', 6, 'IndexIntermediate'],
    ['IndexDIP', 7, 'IndexDistal'],
    ['IndexTip', 8, 'IndexDistal'],
  ],
  [
    ['MiddleMCP', HAND_MIDDLE_MCP_INDEX, 'MiddleProximal'],
    ['MiddlePIP', 10, 'MiddleIntermediate'],
    ['MiddleDIP', 11, 'MiddleDistal'],
    ['MiddleTip', 12, 'MiddleDistal'],
  ],
  [
    ['RingMCP', 13, 'RingProximal'],
    ['RingPIP', 14, 'RingIntermediate'],
    ['RingDIP', 15, 'RingDistal'],
    ['RingTip', 16, 'RingDistal'],
  ],
  [
    ['PinkyMCP', 17, 'LittleProximal'],
    ['PinkyPIP', 18, 'LittleIntermediate'],
    ['PinkyDIP', 19, 'LittleDistal'],
    ['PinkyTip', 20, 'LittleDistal'],
  ],
] as const

export const HAND_JOINTS = FINGER_CHAINS.flat()

export const BONE_CONNECTIONS: ReadonlyArray<readonly [string, string]> = [
  ['leftShoulder', 'rightShoulder'],
  ['leftShoulder', 'leftHip'],
  ['rightShoulder', 'rightHip'],
  ['leftHip', 'rightHip'],

  ['leftShoulder', 'leftElbow'],
  ['leftElbow', 'leftWrist'],
  ['rightShoulder', 'rightElbow'],
  ['rightElbow', 'rightWrist'],

  // There is no neck point, so the nose connects to both shoulders.
  ['leftShoulder', 'nose'],
  ['rightShoulder', 'nose'],

  ...HAND_SIDES.flatMap((side) =>
    FINGER_CHAINS.flatMap((chain) =>
      chain.map(([joint], index) => [
        `${side}${chain[index - 1]?.[0] ?? 'Wrist'}`,
        `${side}${joint}`,
      ] as const),
    ),
  ),
]

export const AXIS_JOINTS = [
  'spine',
  'head',
  'leftShoulder',
  'leftElbow',
  'rightShoulder',
  'rightElbow',
] as const

/** MediaPipe Pose landmark indices. */
export const POSE_INDICES = {
  nose: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
} as const
