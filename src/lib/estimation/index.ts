// Neither landmarker reports placement or viewpoint. Only FaceLandmarker supplies a head pose matrix.
import { landmarkBasisHeadPose } from './head-pose'
import { faceAnchorPlacement } from './placement'
import { noViewpoint } from './viewpoint'

export const estimators = {
  headPose: landmarkBasisHeadPose,
  placement: faceAnchorPlacement,
  viewpoint: noViewpoint,
}
