import { DepthTexture, HalfFloatType, PerspectiveCamera, Scene, Vector2, WebGLRenderTarget, WebGLRenderer } from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

export function createAmbientOcclusion(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
  const size = renderer.getSize(new Vector2())
  const composer = new EffectComposer(renderer, new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType, samples: 4 }))
  // Use the avatar's own depth writes so discarded hair and lashes don't cast occlusion.
  const depthTexture = new DepthTexture(size.x, size.y)
  composer.readBuffer.depthTexture = depthTexture
  const ao = new GTAOPass(scene, camera, size.x, size.y, { depthTexture })
  // 0.025 shades under the chin and between bangs and forehead; 0.05 adds a wide band and 0.012 barely shows.
  ao.updateGtaoMaterial({ radius: 0.025, thickness: 0.05 })
  const output = new OutputPass()
  // MSAA resolves covered samples against transparent black. Convert straight RGB
  // to sRGB, then premultiply again for the browser's canvas compositor.
  output.material.fragmentShader = output.material.fragmentShader.replace(
    'sRGBTransferOETF( gl_FragColor )',
    'vec4(sRGBTransferOETF(vec4(gl_FragColor.rgb / max(gl_FragColor.a, 0.00001), 1.0)).rgb * gl_FragColor.a, gl_FragColor.a)',
  )
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(ao)
  composer.addPass(output)
  composer.setSize(size.x, size.y)
  renderer.info.autoReset = false
  return {
    render(strength: number, dt: number) {
      ao.blendIntensity = strength
      renderer.info.reset()
      composer.render(dt)
    },
    resize(width: number, height: number) { composer.setSize(width, height) },
    dispose() {
      renderer.info.autoReset = true
      ao.dispose()
      // GTAOPass.dispose() in r187 omits these two materials.
      ao.gtaoMaterial.dispose()
      ao.blendMaterial.dispose()
      output.dispose()
      composer.dispose()
    },
  }
}
