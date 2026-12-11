import { landmarkBasisHeadPose } from './head-pose'
import { faceAnchorPlacement } from './placement'
import { shoulderCues } from './viewpoint'

export const estimators = {
  headPose: landmarkBasisHeadPose,
  placement: faceAnchorPlacement,
  viewpoint: shoulderCues,
}
